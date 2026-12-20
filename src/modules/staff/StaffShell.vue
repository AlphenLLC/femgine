<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useSessionStore } from '@/stores/sessionStore'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'
import {
  connectStaffComms,
  updateStaffStation,
  updateStaffVisibility,
  sendStaffPing,
  sendStaffAck,
  disconnectStaffComms,
  loadPingHistory,
  savePingHistory,
  clearPingHistory,
  playZunePingTone,
  unlockPingAudio,
  getStaffPushState,
  subscribeStaffPush,
  unsubscribeStaffPush,
  dispatchStaffBackgroundPush,
  showLocalStaffNotification
} from '@/services/staffPingService'
import StatusBar from '@/components/StatusBar.vue'
import ZuneWatermark from '@/components/ZuneWatermark.vue'
import StaffLogin from './StaffLogin.vue'
import StaffProgramManager from './StaffProgramManager.vue'
import StaffMenuManager from './StaffMenuManager.vue'
import StaffScanner from './StaffScanner.vue'
import StaffPingPanel from './StaffPingPanel.vue'
import StaffAttendees from './StaffAttendees.vue'
import StaffModeration from './StaffModeration.vue'
import StaffTelemetry from './StaffTelemetry.vue'

// Tarayıcı 2. sırada, telsiz 3. sırada + her sekmeden tek dokunuşla açılan hızlı QR katmanı
const MODULES = [
  { key: 'program', labelKey: 'staff.tabProgram', component: StaffProgramManager },
  { key: 'scanner', labelKey: 'staff.tabScanner', component: StaffScanner },
  { key: 'ping', labelKey: 'staff.tabPing', component: StaffPingPanel },
  { key: 'attendees', labelKey: 'staff.tabAttendees', component: StaffAttendees },
  { key: 'moderation', labelKey: 'staff.tabModeration', component: StaffModeration },
  { key: 'menus', labelKey: 'staff.tabMenus', component: StaffMenuManager },
  { key: 'telemetry', labelKey: 'staff.tabTelemetry', component: StaffTelemetry }
]

const STATION_KEY = 'medab_staff_station_v1'
const SOUND_KEY = 'medab_staff_ping_sound_v1'

const session = useSessionStore()
const program = useProgramStore()
const ui = useUiStore()
const { t, locale, setLocale } = useI18n()

const activeTab = ref('program')
const pivotSlideName = ref('zune-pivot-next')
const quickScannerOpen = ref(false)

// Görevli telsiz / ping durumu (0 DB sorgusu, izole kanal)
const onlineStaff = ref([])
const pings = ref(loadPingHistory())
const sendingPing = ref(false)
const unreadPingCount = ref(0)
const incomingBanner = ref(null)
const myStation = ref(
  (typeof localStorage !== 'undefined' && localStorage.getItem(STATION_KEY)) || 'genel'
)
const soundEnabled = ref(
  typeof localStorage === 'undefined' ? true : localStorage.getItem(SOUND_KEY) !== 'false'
)
const pushSupported = ref(false)
const pushPermission = ref('default')
const pushSubscribed = ref(false)
const pushBusy = ref(false)

const sentPingIds = new Set()
let bannerTimer = null

const myUserId = computed(
  () => session.staffUser?.id || session.staffUser?.email || 'staff-local'
)
const myDisplayName = computed(
  () =>
    session.staffProfile?.full_name ||
    session.staffUser?.email?.split('@')[0] ||
    'Staff'
)

const activeIndex = computed(() =>
  Math.max(
    0,
    MODULES.findIndex((m) => m.key === activeTab.value)
  )
)

function selectStaffTab(key, event) {
  const prev = activeIndex.value
  const next = MODULES.findIndex((m) => m.key === key)
  if (next !== -1 && next !== prev) {
    pivotSlideName.value = next > prev ? 'zune-pivot-next' : 'zune-pivot-prev'
  }
  activeTab.value = key
  if (key === 'scanner') {
    quickScannerOpen.value = false
  }
  if (key === 'ping') {
    unreadPingCount.value = 0
  }
  if (event) ui.moveGlowFromEvent(event)
}

const currentModule = computed(() => MODULES[activeIndex.value])

const accentBarStyle = computed(() => {
  const count = MODULES.length
  const slotWidthPct = 100 / count
  return {
    width: `${slotWidthPct}%`,
    transform: `translate3d(${activeIndex.value * 100}%, 0, 0)`
  }
})

function stationLabel(code) {
  const key = `ping.station.${code}`
  const val = t(key)
  return val === key ? code : val
}

function presetLabel(code) {
  const key = `ping.preset.${code}`
  const val = t(key)
  return val === key ? t('ping.preset.custom') : val
}

function dismissBanner() {
  if (bannerTimer) {
    clearTimeout(bannerTimer)
    bannerTimer = null
  }
  incomingBanner.value = null
}

function showIncomingBanner(packet) {
  dismissBanner()
  incomingBanner.value = packet
  const ttl = packet.urgency === 'urgent' ? 18000 : 10000
  bannerTimer = setTimeout(() => {
    incomingBanner.value = null
    bannerTimer = null
  }, ttl)
}

function prependPing(packet) {
  if (!packet?.id) return false
  if (pings.value.some((p) => p.id === packet.id)) return false
  const next = [{ ...packet, acks: Array.isArray(packet.acks) ? packet.acks : [] }, ...pings.value].slice(0, 30)
  pings.value = next
  savePingHistory(next)
  return true
}

function applyAck(ack) {
  if (!ack?.pingId) return
  let targetPing = null
  const next = pings.value.map((p) => {
    if (p.id !== ack.pingId) return p
    targetPing = p
    const existing = Array.isArray(p.acks) ? p.acks : []
    if (existing.some((a) => a.byId === ack.byId)) return p
    return {
      ...p,
      acks: [...existing, ack]
    }
  })
  pings.value = next
  savePingHistory(next)

  if (targetPing && (sentPingIds.has(targetPing.id) || targetPing.fromId === myUserId.value)) {
    ui.showToast(t('ping.toastAcked', { name: ack.byName }), 'info')
  }
}

function formatPingNotification(packet) {
  const prefix =
    packet.urgency === 'urgent' ? t('ping.bannerUrgent') : t('ping.bannerIncoming')
  const station = stationLabel(packet.fromStation)
  const title = `${prefix} · ${packet.fromName} (${station})`
  const presetText = presetLabel(packet.preset)
  const body = packet.note ? `${presetText} — ${packet.note}` : presetText
  return { title, body }
}

async function refreshPushState() {
  const st = await getStaffPushState()
  pushSupported.value = st.supported
  pushPermission.value = st.permission
  pushSubscribed.value = st.subscribed
}

async function handleTogglePush() {
  if (pushBusy.value) return
  unlockPingAudio()
  pushBusy.value = true
  try {
    if (pushSubscribed.value) {
      await unsubscribeStaffPush()
      await refreshPushState()
      ui.showToast(t('ping.toastPushDisabled'), 'info')
    } else {
      const res = await subscribeStaffPush({
        userId: myUserId.value,
        station: myStation.value
      })
      await refreshPushState()
      if (res.mode === 'local-only') {
        ui.showToast(t('ping.pushLocalOnly'), 'info')
      } else {
        ui.showToast(t('ping.toastPushEnabled'), 'info')
      }
    }
  } catch (err) {
    await refreshPushState()
    if (err?.message === 'PERMISSION_DENIED') {
      ui.showToast(t('ping.toastPushDenied'), 'error')
    } else {
      ui.showToast(err?.message || t('ping.toastPushErr'), 'error')
    }
  } finally {
    pushBusy.value = false
  }
}

function handleTestSound() {
  unlockPingAudio()
  playZunePingTone(false)
}

function handleIncomingPing(packet) {
  if (!packet?.id || sentPingIds.has(packet.id)) return
  const added = prependPing(packet)
  if (!added) return

  const isForMe = packet.targetId === 'all' || packet.targetId === myUserId.value
  if (!isForMe) return

  if (activeTab.value !== 'ping') {
    unreadPingCount.value += 1
  }
  showIncomingBanner(packet)
  if (soundEnabled.value) {
    playZunePingTone(packet.urgency === 'urgent')
  }
  // Sekme arka plandaysa OS bildirimi düşür (Web Push ile aynı tag sayesinde çift bildirim olmaz)
  showLocalStaffNotification(packet, formatPingNotification(packet))
}

async function handleSendPing({ targetId, targetName, preset, urgency, note }) {
  unlockPingAudio()
  sendingPing.value = true
  try {
    const packet = await sendStaffPing({
      fromId: myUserId.value,
      fromName: myDisplayName.value,
      fromStation: myStation.value,
      targetId,
      targetName,
      preset,
      urgency,
      note
    })
    sentPingIds.add(packet.id)
    prependPing(packet)
    ui.showToast(t('ping.toastSent'), 'info')

    // Akıllı arka plan Web Push (yalnızca çevrimdışı / ekranı kapalı görevlilere gider)
    const notif = formatPingNotification(packet)
    dispatchStaffBackgroundPush({
      packet,
      title: notif.title,
      body: notif.body,
      onlineStaff: onlineStaff.value
    }).catch(() => {})
  } catch (err) {
    ui.showToast(err?.message || t('ping.toastSendErr'), 'error')
  } finally {
    sendingPing.value = false
  }
}

async function handleAckPing(ping) {
  if (!ping?.id) return
  try {
    const ack = await sendStaffAck({
      pingId: ping.id,
      byId: myUserId.value,
      byName: myDisplayName.value,
      byStation: myStation.value
    })
    applyAck(ack)
    if (incomingBanner.value?.id === ping.id) {
      dismissBanner()
    }
  } catch (err) {
    ui.showToast(err?.message || t('ping.toastSendErr'), 'error')
  }
}

async function handleChangeStation(nextStation) {
  myStation.value = nextStation
  try {
    localStorage.setItem(STATION_KEY, nextStation)
  } catch {
    // ignore
  }
  try {
    await updateStaffStation(nextStation)
  } catch {
    // ignore
  }
}

function handleToggleSound() {
  soundEnabled.value = !soundEnabled.value
  try {
    localStorage.setItem(SOUND_KEY, String(soundEnabled.value))
  } catch {
    // ignore
  }
}

function handleClearPingHistory() {
  pings.value = []
  unreadPingCount.value = 0
  clearPingHistory()
}

// Yalnızca yetkili staff oturumunda izole telsiz kanalına bağlan
watch(
  () => [session.isStaff, session.isPasswordRecovery, program.event?.id],
  ([isStaff, isRecovery, eventId]) => {
    if (isStaff && !isRecovery) {
      connectStaffComms(
        eventId || 'default',
        {
          user_id: myUserId.value,
          name: myDisplayName.value,
          station: myStation.value
        },
        {
          onPing: handleIncomingPing,
          onAck: applyAck,
          onPresence: (list) => {
            onlineStaff.value = list
          }
        }
      )
      refreshPushState().catch(() => {})
    } else {
      disconnectStaffComms()
      onlineStaff.value = []
      unreadPingCount.value = 0
      dismissBanner()
    }
  },
  { immediate: true }
)

async function handleSignOut() {
  quickScannerOpen.value = false
  dismissBanner()
  disconnectStaffComms()
  try {
    await session.logoutStaff()
    ui.showToast('görevli oturumu kapatıldı', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'oturum kapatılırken hata oluştu', 'error')
  }
}

function handleKeyShortcut(e) {
  if (!session.isStaff || session.isPasswordRecovery) return
  if (e.key === 'Escape') {
    if (quickScannerOpen.value) {
      quickScannerOpen.value = false
      return
    }
    if (incomingBanner.value) {
      dismissBanner()
      return
    }
  }
  const tag = e.target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if ((e.key === 'q' || e.key === 'Q') && activeTab.value !== 'scanner') {
    quickScannerOpen.value = !quickScannerOpen.value
  }
}

function handleVisibilityChange() {
  if (!session.isStaff || session.isPasswordRecovery) return
  updateStaffVisibility(!document.hidden).catch(() => {})
}

function handleSwMessage(event) {
  if (event.data?.type === 'STAFF_PING_NOTIFICATION_CLICK') {
    selectStaffTab('ping')
  }
}

function handleFirstPointer() {
  unlockPingAudio()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyShortcut)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('pointerdown', handleFirstPointer, { passive: true, once: true })
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage)
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyShortcut)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('pointerdown', handleFirstPointer)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.removeEventListener('message', handleSwMessage)
  }
  dismissBanner()
  disconnectStaffComms()
})
</script>

<template>
  <div class="staff-shell" @click="ui.moveGlowFromEvent">
    <StatusBar
      :show-lock-action="false"
      :show-live-drawer="false"
      title-override="staff"
    />

    <!-- Katı izolasyon: role !== 'staff' veya şifre sıfırlama modundaysa yalnızca Auth ekranı render edilir -->
    <StaffLogin v-if="!session.isStaff || session.isPasswordRecovery" />

    <template v-else>
      <!-- Zune HD tam genişlik düz gelen ekip ping bildirimi -->
      <transition :name="ui.enableAnimations ? 'ping-banner' : ''">
        <div
          v-if="incomingBanner"
          class="staff-ping-banner"
          :class="{ 'staff-ping-banner--urgent': incomingBanner.urgency === 'urgent' }"
          role="alert"
        >
          <div class="staff-ping-banner__inner">
            <div class="staff-ping-banner__copy">
              <span class="staff-ping-banner__kicker">
                {{
                  incomingBanner.urgency === 'urgent'
                    ? t('ping.bannerUrgent')
                    : t('ping.bannerIncoming')
                }}
                · {{ incomingBanner.fromName }} ({{ stationLabel(incomingBanner.fromStation) }})
              </span>
              <span class="staff-ping-banner__msg">
                <strong>{{ presetLabel(incomingBanner.preset) }}</strong>
                <template v-if="incomingBanner.note"> — {{ incomingBanner.note }}</template>
              </span>
            </div>

            <div class="staff-ping-banner__actions">
              <button
                type="button"
                class="banner-btn"
                @click.stop="handleAckPing(incomingBanner)"
              >
                {{ t('ping.ackBtn') }}
              </button>
              <button
                type="button"
                class="banner-close"
                @click.stop="dismissBanner"
              >
                {{ t('common.close') }}
              </button>
            </div>
          </div>
        </div>
      </transition>

      <div class="staff-frame">
        <div class="panorama-band">
          <ZuneWatermark
            label="staff"
            :offset-index="activeIndex"
            :total-steps="MODULES.length"
          />
          <div class="staff-operator-bar">
            <span class="staff-operator-name">
              {{ session.staffProfile?.full_name || session.staffUser?.email }}
            </span>
            <button
              type="button"
              class="zune-action zune-action--muted"
              @click="setLocale(locale === 'tr' ? 'en' : 'tr')"
            >
              {{ locale === 'tr' ? 'en' : 'tr' }}
            </button>
            <button type="button" class="zune-action zune-action--muted" @click="handleSignOut">
              {{ t('common.signOut') }}
            </button>
          </div>
        </div>

        <header class="staff-header">
          <nav class="staff-nav" aria-label="Staff modules">
            <button
              v-for="mod in MODULES"
              :key="mod.key"
              type="button"
              class="staff-nav__item"
              :class="{ 'is-active': mod.key === activeTab }"
              @click.stop="selectStaffTab(mod.key, $event)"
            >
              {{ t(mod.labelKey) }}
              <span
                v-if="mod.key === 'ping' && unreadPingCount > 0 && activeTab !== 'ping'"
                class="nav-ping-count"
              >
                <span class="zune-live-sq" />{{ unreadPingCount }}
              </span>
            </button>
          </nav>

          <div class="zune-accent-track" aria-hidden="true">
            <div class="zune-accent-bar" :style="accentBarStyle" />
          </div>
        </header>

        <main class="staff-stage">
          <transition :name="ui.enableAnimations ? pivotSlideName : ''" mode="out-in">
            <StaffPingPanel
              v-if="activeTab === 'ping'"
              key="ping"
              :online-staff="onlineStaff"
              :pings="pings"
              :my-user-id="myUserId"
              :my-station="myStation"
              :sound-enabled="soundEnabled"
              :sending="sendingPing"
              :push-supported="pushSupported"
              :push-permission="pushPermission"
              :push-subscribed="pushSubscribed"
              :push-busy="pushBusy"
              @change-station="handleChangeStation"
              @toggle-sound="handleToggleSound"
              @test-sound="handleTestSound"
              @toggle-push="handleTogglePush"
              @send-ping="handleSendPing"
              @ack-ping="handleAckPing"
              @clear-history="handleClearPingHistory"
            />
            <component v-else :is="currentModule.component" :key="currentModule.key" />
          </transition>
        </main>
      </div>

      <!-- Her görevli sekmesinden tek dokunuşla açılabilen Zune Hızlı QR Tarayıcı butonu -->
      <button
        v-if="activeTab !== 'scanner' && !quickScannerOpen"
        type="button"
        class="quick-qr-fab"
        title="Hızlı QR Tarayıcı (Kısayol: Q)"
        aria-label="Hızlı QR Tarayıcıyı aç"
        @click.stop="quickScannerOpen = true"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Z" stroke="currentColor" stroke-width="2" />
          <path d="M14 14h2v2h-2v-2Zm4 0h2v2h-2v-2Zm-4 4h2v2h-2v-2Zm4 0h2v2h-2v-2Z" fill="currentColor" />
        </svg>
      </button>

      <!-- Hızlı QR Tarayıcı Katmanı (mevcut sekmedeki işi bozmadan açılır) -->
      <transition :name="ui.enableAnimations ? 'quick-qr-sheet' : ''">
        <div
          v-if="quickScannerOpen"
          class="quick-qr-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Hızlı QR Tarayıcı"
          @click.self="quickScannerOpen = false"
        >
          <div class="quick-qr-sheet">
            <div class="quick-qr-sheet__head">
              <div>
                <h2 class="quick-qr-sheet__title">{{ t('staff.quickQrTitle') }}</h2>
                <span class="zune-label">{{ t('staff.quickQrDesc') }}</span>
              </div>
              <button
                type="button"
                class="zune-action"
                @click="quickScannerOpen = false"
              >
                {{ t('common.close') }}
              </button>
            </div>
            <div class="quick-qr-sheet__body">
              <StaffScanner />
            </div>
          </div>
        </div>
      </transition>
    </template>
  </div>
</template>

<style scoped lang="scss">
.staff-shell {
  min-height: 100dvh;
  padding-top: calc(var(--status-bar-height) + 4px);
  position: relative;
  z-index: 1;
}

// Zune HD tam genişlik gelen ekip çağrısı şeridi
.staff-ping-banner {
  position: fixed;
  top: var(--status-bar-height);
  left: 0;
  right: 0;
  z-index: 65;
  background: var(--accent);
  color: #ffffff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.22);

  &--urgent {
    background: #b91c1c;
  }
}

.staff-ping-banner__inner {
  max-width: var(--staff-max-width);
  margin: 0 auto;
  padding: 0.65rem 1.15rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.staff-ping-banner__copy {
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
  min-width: 0;
  flex: 1 1 220px;
}

.staff-ping-banner__kicker {
  font-size: 0.74rem;
  text-transform: lowercase;
  color: rgba(255, 255, 255, 0.85);
}

.staff-ping-banner__msg {
  font-size: 0.94rem;
  color: #ffffff;
  line-height: 1.3;

  strong {
    font-weight: 600;
    text-transform: lowercase;
  }
}

.staff-ping-banner__actions {
  display: inline-flex;
  align-items: center;
  gap: 0.85rem;
  flex-shrink: 0;
}

.banner-btn {
  padding: 0.3rem 0.78rem;
  border: 1.5px solid #ffffff;
  border-radius: 0;
  color: #ffffff;
  font-size: 0.84rem;
  text-transform: lowercase;
  transition: background-color 0.14s ease, color 0.14s ease;

  &:hover {
    background: #ffffff;
    color: #000000;
  }
}

.banner-close {
  color: rgba(255, 255, 255, 0.85);
  font-size: 0.84rem;
  text-transform: lowercase;

  &:hover {
    color: #ffffff;
  }
}

.ping-banner-enter-active,
.ping-banner-leave-active {
  transition: transform 0.22s var(--ease-zune), opacity 0.18s ease;
}

.ping-banner-enter-from,
.ping-banner-leave-to {
  opacity: 0;
  transform: translateY(-100%);
}

.staff-frame {
  position: relative;
  z-index: 2;
  max-width: var(--staff-max-width);
  margin: 0 auto;
  padding-bottom: 5rem;
}

.panorama-band {
  position: relative;
  width: 100%;
  min-height: 2.25rem;
  overflow: hidden;
  padding-top: 0.25rem;
}

.staff-operator-bar {
  position: absolute;
  top: 0.45rem;
  right: 1.15rem;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 0.9rem;
}

.staff-operator-name {
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.staff-header {
  margin-bottom: 1.5rem;
}

.staff-nav {
  display: flex;
  align-items: baseline;
  gap: 1.45rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 0.15rem 2.5rem 0.6rem 1.15rem;

  &::-webkit-scrollbar {
    display: none;
  }
}

.staff-nav__item {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: baseline;
  gap: 0.4rem;
  font-family: 'Segoe UI', 'Selawik', 'Open Sans', sans-serif;
  font-size: clamp(1.32rem, 3.6vw, 1.65rem);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: -0.015em;
  color: var(--text-dim);
  white-space: nowrap;
  transition: color 0.16s ease;

  &:hover {
    color: rgba(255, 255, 255, 0.65);
  }

  &.is-active {
    color: var(--text-primary);
  }
}

.nav-ping-count {
  display: inline-flex;
  align-items: center;
  gap: 0.24rem;
  font-size: 0.82rem;
  font-weight: 400;
  color: var(--accent-bright);
  vertical-align: middle;
}

.zune-accent-track {
  position: relative;
  margin: 0 1.15rem;
  height: 3px;
  background: var(--hairline-soft);
  overflow: hidden;
}

.zune-accent-bar {
  height: 100%;
  background: var(--accent-gradient);
  transition: transform 0.42s var(--ease-zune), width 0.32s var(--ease-zune);
  will-change: transform;
}

.staff-stage {
  padding: 0 1.15rem;
  overflow-x: hidden;
}

// Zune HD dairesel hızlı QR erişim düğmesi
.quick-qr-fab {
  position: fixed;
  right: 1.25rem;
  bottom: 1.35rem;
  z-index: 45;
  width: 54px;
  height: 54px;
  border-radius: 9999px;
  background: var(--accent);
  border: 2px solid #ffffff;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.16s var(--ease-zune), background-color 0.14s ease, border-color 0.14s ease;

  &:hover {
    background: var(--accent-bright);
    border-color: var(--accent-bright);
    color: #000000;
    transform: scale(1.05);
  }

  &:active {
    transform: scale(0.94);
  }
}

// Hızlı QR Tarayıcı katmanı
.quick-qr-overlay {
  position: fixed;
  inset: var(--status-bar-height) 0 0 0;
  z-index: 70;
  background: rgba(0, 0, 0, 0.84);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.quick-qr-sheet {
  width: min(100%, 720px);
  max-height: calc(100dvh - var(--status-bar-height) - 1rem);
  overflow-y: auto;
  background: #000000;
  border-top: 2px solid var(--accent-bright);
  padding: 1.15rem 1.15rem 2rem;
}

.quick-qr-sheet__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.15rem;
}

.quick-qr-sheet__title {
  margin: 0 0 0.15rem;
  font-size: 1.25rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--text-primary);
}

.quick-qr-sheet-enter-active,
.quick-qr-sheet-leave-active {
  transition: opacity 0.2s ease, transform 0.26s var(--ease-zune);
}

.quick-qr-sheet-enter-from,
.quick-qr-sheet-leave-to {
  opacity: 0;
  transform: translateY(28px);
}

.zune-pivot-next-enter-active,
.zune-pivot-prev-enter-active {
  transition: transform 0.28s cubic-bezier(0.1, 0.9, 0.2, 1), opacity 0.22s ease;
}

.zune-pivot-next-leave-active,
.zune-pivot-prev-leave-active {
  transition: transform 0.16s cubic-bezier(0.4, 0, 1, 1), opacity 0.14s ease;
}

.zune-pivot-next-enter-from {
  opacity: 0;
  transform: translate3d(52px, 0, 0);
}

.zune-pivot-next-leave-to {
  opacity: 0;
  transform: translate3d(-28px, 0, 0);
}

.zune-pivot-prev-enter-from {
  opacity: 0;
  transform: translate3d(-52px, 0, 0);
}

.zune-pivot-prev-leave-to {
  opacity: 0;
  transform: translate3d(28px, 0, 0);
}
</style>
