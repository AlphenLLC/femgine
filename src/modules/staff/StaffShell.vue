<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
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
import ZuneWatermark from '@/components/ZuneWatermark.vue'
import AppleInstallPrompt from '@/components/AppleInstallPrompt.vue'
import StaffLogin from './StaffLogin.vue'
import StaffProgramManager from './StaffProgramManager.vue'
import StaffMenuManager from './StaffMenuManager.vue'
import StaffScanner from './StaffScanner.vue'
import StaffPingPanel from './StaffPingPanel.vue'
import StaffAttendees from './StaffAttendees.vue'
import StaffModeration from './StaffModeration.vue'
import StaffTelemetry from './StaffTelemetry.vue'
import StaffSettings from './StaffSettings.vue'
import StaffTutorial from './StaffTutorial.vue'

// Temel ana ekran sekmeleri: 1. QR OKUT, 2. TELSİZ (her hesap menüden istediklerini yanına sabitleyebilir)
const CORE_PRIMARY_MODULES = [
  { key: 'scanner', labelKey: 'staff.tabScanner', component: StaffScanner },
  { key: 'ping', labelKey: 'staff.tabPing', component: StaffPingPanel }
]

// Menüden açılan ve hesaba özel ana ekrana eklenebilen yönetim modülleri
const PINNABLE_MODULES = [
  { key: 'program', labelKey: 'staff.tabProgram', descKey: 'staff.descProgram', component: StaffProgramManager },
  { key: 'attendees', labelKey: 'staff.tabAttendees', descKey: 'staff.descAttendees', component: StaffAttendees },
  { key: 'moderation', labelKey: 'staff.tabModeration', descKey: 'staff.descModeration', component: StaffModeration },
  { key: 'menus', labelKey: 'staff.tabMenus', descKey: 'staff.descMenus', component: StaffMenuManager },
  { key: 'telemetry', labelKey: 'staff.tabTelemetry', descKey: 'staff.descTelemetry', component: StaffTelemetry },
  { key: 'settings', labelKey: 'staff.tabSettings', descKey: 'staff.descSettings', component: StaffSettings }
]

const STATION_KEY = 'medab_staff_station_v1'
const SOUND_KEY = 'medab_staff_ping_sound_v1'
const PINNED_KEY_PREFIX = 'medab_staff_pinned_v1:'
const STAFF_TUTORIAL_SEEN_KEY = 'medab_staff_tutorial_seen_v1'

const session = useSessionStore()
const program = useProgramStore()
const ui = useUiStore()
const { t, locale, setLocale } = useI18n()

const navRef = ref(null)
const activeTab = ref('scanner')
const isMenuOpen = ref(false)
const launchingKey = ref('')
const pivotSlideName = ref('metro-pivot-next')
const turnstileName = ref('wp-turnstile-forward')
const quickScannerOpen = ref(false)
const staffTutorialOpen = ref(false)
const pinnedKeys = ref([])
let swipeStartX = 0
let swipeStartY = 0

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

function loadPinnedForUser(userId) {
  if (!userId || typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(`${PINNED_KEY_PREFIX}${userId}`)
    const parsed = raw ? JSON.parse(raw) : []
    const validKeys = new Set(PINNABLE_MODULES.map((m) => m.key))
    return Array.isArray(parsed) ? parsed.filter((k) => validKeys.has(k)) : []
  } catch {
    return []
  }
}

function savePinnedForUser(userId, list) {
  if (!userId || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(`${PINNED_KEY_PREFIX}${userId}`, JSON.stringify(list))
  } catch {
    // ignore
  }
}

function isPinned(key) {
  return pinnedKeys.value.includes(key)
}

function togglePinModule(mod) {
  const key = mod.key
  const exists = pinnedKeys.value.includes(key)
  const next = exists
    ? pinnedKeys.value.filter((k) => k !== key)
    : [...pinnedKeys.value, key]
  pinnedKeys.value = next
  savePinnedForUser(myUserId.value, next)
  ui.showToast(
    t(exists ? 'staff.toastUnpinned' : 'staff.toastPinned', { name: t(mod.labelKey) }),
    'info',
    2200
  )
}

watch(
  myUserId,
  (uid) => {
    pinnedKeys.value = loadPinnedForUser(uid)
  },
  { immediate: true }
)

// Hesabın ana ekran pivotu: QR OKUT + TELSİZ + kendi sabitlediği modüller
const primaryModules = computed(() => {
  const pinnedList = pinnedKeys.value
    .map((k) => PINNABLE_MODULES.find((m) => m.key === k))
    .filter(Boolean)
  return [...CORE_PRIMARY_MODULES, ...pinnedList]
})

// Sabitlenmemiş modüller ayrı alt ekran olarak açılır
const unpinnedSecondaryModules = computed(() =>
  PINNABLE_MODULES.filter((m) => !pinnedKeys.value.includes(m.key))
)

const activeSecondaryModule = computed(
  () => unpinnedSecondaryModules.value.find((m) => m.key === activeTab.value) || null
)

const activePrimaryIndex = computed(() => {
  const idx = primaryModules.value.findIndex((m) => m.key === activeTab.value)
  return idx >= 0 ? idx : 0
})

const currentPrimaryModule = computed(() => primaryModules.value[activePrimaryIndex.value])

const panoramaLabel = computed(() => {
  if (isMenuOpen.value) return t('panorama.menu')
  if (activeSecondaryModule.value) return t(activeSecondaryModule.value.labelKey)
  return 'staff'
})

// WP8/8.1 Turnstile yalnızca menü ve ikincil ekranlar için
const screenLayerKey = computed(() => {
  if (isMenuOpen.value) return 'staff-menu'
  if (activeSecondaryModule.value) return `staff-sub-${activeSecondaryModule.value.key}`
  return 'staff-primary'
})

const accentBarStyle = computed(() => {
  if (activeSecondaryModule.value) {
    return { width: '72px', transform: 'translate3d(0, 0, 0)' }
  }
  const count = Math.max(1, primaryModules.value.length)
  const slotWidthPct = 100 / count
  return {
    width: `${slotWidthPct}%`,
    transform: `translate3d(${activePrimaryIndex.value * 100}%, 0, 0)`
  }
})

function toggleMenu() {
  launchingKey.value = ''
  if (isMenuOpen.value) {
    turnstileName.value = 'wp-turnstile-backward'
    isMenuOpen.value = false
  } else {
    turnstileName.value = 'wp-turnstile-forward'
    isMenuOpen.value = true
  }
}

function selectStaffView(key, event) {
  if (event) ui.moveGlowFromEvent(event)

  const prev = primaryModules.value.findIndex((m) => m.key === activeTab.value)
  const next = primaryModules.value.findIndex((m) => m.key === key)
  if (prev !== -1 && next !== -1 && next !== prev) {
    pivotSlideName.value = next > prev ? 'metro-pivot-next' : 'metro-pivot-prev'
  }

  const goingToSecondary = unpinnedSecondaryModules.value.some((m) => m.key === key)
  turnstileName.value = isMenuOpen.value || goingToSecondary
    ? 'wp-turnstile-forward'
    : 'wp-turnstile-backward'

  launchingKey.value = isMenuOpen.value ? key : ''
  if (isMenuOpen.value && event?.currentTarget) {
    const targetRow = event.currentTarget.closest?.('.staff-menu-item-row') || event.currentTarget
    targetRow.classList.add('is-launching')
  }
  isMenuOpen.value = false
  activeTab.value = key

  if (key === 'scanner') {
    quickScannerOpen.value = false
  }
  if (key === 'ping') {
    unreadPingCount.value = 0
  }

  nextTick(() => {
    const activeBtn = navRef.value?.querySelector(`[data-staff-tab="${key}"]`)
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
  })
}

function returnToPrimary() {
  turnstileName.value = 'wp-turnstile-backward'
  isMenuOpen.value = false
  activeTab.value = 'scanner'
}

function onTouchStart(e) {
  if (activeSecondaryModule.value || isMenuOpen.value) return
  swipeStartX = e.touches?.[0]?.clientX || 0
  swipeStartY = e.touches?.[0]?.clientY || 0
}

function onTouchEnd(e) {
  if (activeSecondaryModule.value || isMenuOpen.value) return
  const endX = e.changedTouches?.[0]?.clientX || 0
  const endY = e.changedTouches?.[0]?.clientY || 0
  const dx = endX - swipeStartX
  const dy = endY - swipeStartY

  if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    const list = primaryModules.value
    if (dx < 0 && activePrimaryIndex.value < list.length - 1) {
      selectStaffView(list[activePrimaryIndex.value + 1].key)
    } else if (dx > 0 && activePrimaryIndex.value > 0) {
      selectStaffView(list[activePrimaryIndex.value - 1].key)
    }
  }
}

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
  const next = [
    { ...packet, acks: Array.isArray(packet.acks) ? packet.acks : [] },
    ...pings.value
  ].slice(0, 30)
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

  if (activeTab.value !== 'ping' || isMenuOpen.value) {
    unreadPingCount.value += 1
  }
  showIncomingBanner(packet)
  if (soundEnabled.value) {
    playZunePingTone(packet.urgency === 'urgent')
  }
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
      try {
        if (localStorage.getItem(STAFF_TUTORIAL_SEEN_KEY) !== '1') {
          staffTutorialOpen.value = true
        }
      } catch {
        // ignore
      }
    } else {
      disconnectStaffComms()
      onlineStaff.value = []
      unreadPingCount.value = 0
      staffTutorialOpen.value = false
      dismissBanner()
    }
  },
  { immediate: true }
)

async function handleSignOut() {
  quickScannerOpen.value = false
  isMenuOpen.value = false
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
    if (isMenuOpen.value) {
      isMenuOpen.value = false
      return
    }
  }
  const tag = e.target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if ((e.key === 'q' || e.key === 'Q') && (activeTab.value !== 'scanner' || isMenuOpen.value)) {
    quickScannerOpen.value = !quickScannerOpen.value
  }
}

function handleVisibilityChange() {
  if (!session.isStaff || session.isPasswordRecovery) return
  updateStaffVisibility(!document.hidden).catch(() => {})
}

function handleSwMessage(event) {
  if (event.data?.type === 'STAFF_PING_NOTIFICATION_CLICK') {
    selectStaffView('ping')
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
        <!-- Dışa taşan Zune HD üst panorama başlığı (üst durum çubuğu olmadan, ferah görünüm) -->
        <div
          class="panorama-band"
          :class="{ 'panorama-band--subpage': Boolean(activeSecondaryModule && !isMenuOpen) }"
        >
          <!-- Zune HD sol-üst köşeden hafifçe taşan geri dairesi -->
          <button
            v-if="activeSecondaryModule && !isMenuOpen"
            type="button"
            class="zune-corner-back"
            :title="t('common.back')"
            :aria-label="t('common.back')"
            @click.stop="returnToPrimary"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M19.5 12H5.5M5.5 12L11.5 6M5.5 12L11.5 18"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="square"
                stroke-linejoin="miter"
              />
            </svg>
          </button>

          <ZuneWatermark
            :label="panoramaLabel"
            :offset-index="isMenuOpen || activeSecondaryModule ? 0 : activePrimaryIndex"
            :total-steps="isMenuOpen || activeSecondaryModule ? 1 : primaryModules.length"
          />

          <button
            type="button"
            class="menu-trigger"
            :aria-expanded="isMenuOpen"
            @click.stop="toggleMenu"
          >
            {{ isMenuOpen ? t('common.close') : t('common.menu') }}
          </button>
        </div>

        <!-- Windows Phone 8 / 8.1 yönlü Turnstile 3D geçişi + aşamalı Feather -->
        <div class="wp-turnstile-stage">
          <transition :name="ui.enableAnimations ? turnstileName : ''" mode="out-in">
            <!-- 1) Ayrı Zune HD Görevli Menüsü -->
            <nav
              v-if="isMenuOpen"
              :key="screenLayerKey"
              class="zune-vertical-menu"
              aria-label="Staff menu"
            >
              <div class="zune-menu-group metro-menu-feather">
                <button
                  v-for="item in CORE_PRIMARY_MODULES"
                  :key="item.key"
                  type="button"
                  class="zune-menu-link zune-pivot-title"
                  :class="{
                    'is-active': activeTab === item.key,
                    'is-launching': launchingKey === item.key
                  }"
                  @click.stop="selectStaffView(item.key, $event)"
                >
                  {{ t(item.labelKey) }}
                  <span
                    v-if="item.key === 'ping' && unreadPingCount > 0"
                    class="menu-ping-count"
                  >
                    <span class="zune-live-sq" />{{ unreadPingCount }}
                  </span>
                </button>
              </div>

              <div class="zune-rule" />

              <div class="zune-menu-group zune-menu-group--full metro-menu-feather metro-menu-feather--delayed">
                <div
                  v-for="sec in PINNABLE_MODULES"
                  :key="sec.key"
                  class="staff-menu-item-row"
                  :class="{ 'is-launching': launchingKey === sec.key }"
                >
                  <button
                    type="button"
                    class="zune-menu-sublink"
                    :class="{ 'is-active': activeTab === sec.key }"
                    @click.stop="selectStaffView(sec.key, $event)"
                  >
                    <strong class="zune-pivot-title">{{ t(sec.labelKey) }}</strong>
                    <span>{{ t(sec.descKey) }}</span>
                  </button>

                  <button
                    type="button"
                    class="staff-pin-btn"
                    :class="{ 'is-pinned': isPinned(sec.key) }"
                    :title="isPinned(sec.key) ? t('staff.unpinFromHome') : t('staff.pinToHome')"
                    :aria-pressed="isPinned(sec.key)"
                    @click.stop="togglePinModule(sec)"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        v-if="isPinned(sec.key)"
                        d="M5 13l4 4L19 7"
                        stroke="currentColor"
                        stroke-width="2.4"
                        stroke-linecap="square"
                      />
                      <path
                        v-else
                        d="M12 5v14M5 12h14"
                        stroke="currentColor"
                        stroke-width="2.4"
                        stroke-linecap="square"
                      />
                    </svg>
                    <span>{{ isPinned(sec.key) ? t('staff.pinnedOnHome') : t('staff.pinToHome') }}</span>
                  </button>
                </div>
              </div>

              <div class="zune-rule" />

              <div class="staff-menu-footer">
                <div class="staff-menu-identity">
                  <span class="zune-label">{{ t('staff.menuAccount') }}</span>
                  <strong>{{ session.staffProfile?.full_name || session.staffUser?.email }}</strong>
                </div>
                <div class="staff-menu-actions">
                  <button
                    type="button"
                    class="zune-action"
                    @click.stop="setLocale(locale === 'tr' ? 'en' : 'tr')"
                  >
                    {{ locale === 'tr' ? 'english' : 'türkçe' }}
                  </button>
                  <button
                    type="button"
                    class="zune-action zune-action--muted"
                    @click.stop="handleSignOut"
                  >
                    {{ t('common.signOut') }}
                  </button>
                </div>
              </div>
            </nav>

            <!-- 2) Ayrı İkincil Yönetim Ekranı — Zune panorama başlığı tek başlık olarak kalır -->
            <div v-else-if="activeSecondaryModule" :key="screenLayerKey" class="subpage-wrap">
              <header v-if="!ui.showWatermark" class="subpage-header">
                <h1 class="subpage-header__title">{{ t(activeSecondaryModule.labelKey) }}</h1>
              </header>

              <main class="staff-stage staff-stage--subpage metro-subpage-feather">
                <StaffSettings
                  v-if="activeSecondaryModule.key === 'settings'"
                  @open-tutorial="staffTutorialOpen = true"
                />
                <component v-else :is="activeSecondaryModule.component" />
              </main>
            </div>

            <!-- 3) Ana Ekran Yatay Pivotu: QR OKUT, TELSİZ ve hesabın sabitlediği modüller -->
            <div v-else :key="screenLayerKey" class="primary-wrap">
              <header class="staff-header">
                <nav ref="navRef" class="staff-nav" aria-label="Staff primary tools">
                  <button
                    v-for="mod in primaryModules"
                    :key="mod.key"
                    type="button"
                    class="staff-nav__item"
                    :class="{ 'is-active': mod.key === currentPrimaryModule.key }"
                    :data-staff-tab="mod.key"
                    @click.stop="selectStaffView(mod.key, $event)"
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

              <main
                class="staff-stage staff-stage--clip"
                @touchstart.passive="onTouchStart"
                @touchend.passive="onTouchEnd"
              >
                <transition :name="ui.enableAnimations ? pivotSlideName : ''" mode="out-in">
                  <StaffPingPanel
                    v-if="currentPrimaryModule.key === 'ping'"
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
                  <StaffSettings
                    v-else-if="currentPrimaryModule.key === 'settings'"
                    key="settings"
                    @open-tutorial="staffTutorialOpen = true"
                  />
                  <component
                    v-else
                    :is="currentPrimaryModule.component"
                    :key="currentPrimaryModule.key"
                  />
                </transition>
              </main>
            </div>
          </transition>
        </div>
      </div>

      <!-- İkincil ekranlardan veya telsizden tek dokunuşla açılabilen Zune Hızlı QR Tarayıcı butonu -->
      <button
        v-if="!isMenuOpen && activeTab !== 'scanner' && !quickScannerOpen"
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

      <!-- Hızlı QR Tarayıcı Katmanı -->
      <transition :name="ui.enableAnimations ? 'metro-sheet-bottom' : ''">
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

      <AppleInstallPrompt mode="banner" staff-hint />
      <StaffTutorial :open="staffTutorialOpen" @close="staffTutorialOpen = false" />
    </template>
  </div>
</template>

<style scoped lang="scss">
.staff-shell {
  min-height: 100dvh;
  padding-top: env(safe-area-inset-top, 0px);
  position: relative;
  z-index: 1;
}

// Zune HD tam genişlik gelen ekip çağrısı şeridi
.staff-ping-banner {
  position: fixed;
  top: env(safe-area-inset-top, 0px);
  left: 0;
  right: 0;
  z-index: 65;
  background: var(--accent);
  color: #ffffff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.22);

  &--urgent {
    background: #990c00;
    border-bottom: 2px solid #ffffff;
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
  padding-top: 0.35rem;

  &--subpage {
    min-height: 3.25rem;
    padding-top: 2.85rem;
  }
}

// Orantılı Zune HD sol-üst köşeden hafif taşan geri butonu
.zune-corner-back {
  position: absolute;
  top: -9px;
  left: -9px;
  z-index: 5;
  width: 50px;
  height: 50px;
  border-radius: 9999px;
  border: 2.4px solid #ffffff;
  background: rgba(0, 0, 0, 0.52);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding-top: 5px;
  padding-left: 5px;
  transition: transform 0.16s var(--ease-zune), border-color 0.16s ease, color 0.16s ease;

  &:hover {
    border-color: var(--accent-bright);
    color: var(--accent-bright);
    transform: translate(2px, 2px);
  }

  &:active {
    transform: scale(0.94);
  }
}

.menu-trigger {
  position: absolute;
  top: 0.55rem;
  right: 1.15rem;
  z-index: 4;
  font-size: 0.88rem;
  font-weight: 400;
  text-transform: lowercase;
  color: var(--text-body);
  padding: 0.2rem 0;
  transition: color 0.14s ease;

  &:hover {
    color: var(--accent-bright);
  }
}

.staff-header {
  margin-bottom: 1.45rem;
}

.subpage-header {
  margin-bottom: 1rem;
}

.subpage-header__title {
  margin: 0;
  padding: 0 1.15rem;
  font-family: 'Segoe UI', 'Selawik', 'Open Sans', sans-serif;
  font-size: clamp(2.4rem, 10.5vw, 3.3rem);
  font-weight: 300;
  line-height: 0.96;
  letter-spacing: -0.03em;
  text-transform: lowercase;
  color: var(--text-primary);
}

.staff-nav {
  display: flex;
  align-items: baseline;
  gap: 1.5rem;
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
  font-size: clamp(1.38rem, 5.2vw, 1.75rem);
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

.nav-ping-count,
.menu-ping-count {
  display: inline-flex;
  align-items: center;
  gap: 0.24rem;
  font-size: 0.86rem;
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

.zune-vertical-menu {
  padding: 0.75rem 1.15rem 2rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.zune-menu-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;

  &--full {
    width: 100%;
    align-items: stretch;
  }
}

.staff-menu-item-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;

  .zune-menu-sublink {
    flex: 1 1 auto;
    min-width: 0;
  }
}

.staff-pin-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.35rem 0.6rem;
  border: 1px solid var(--hairline);
  border-radius: 0;
  color: var(--text-secondary);
  font-size: 0.78rem;
  text-transform: lowercase;
  white-space: nowrap;
  transition: border-color 0.14s ease, color 0.14s ease, background-color 0.14s ease;

  &:hover {
    border-color: var(--accent-light);
    color: var(--text-primary);
  }

  &.is-pinned {
    background: var(--accent);
    border-color: var(--accent);
    color: #ffffff;
  }
}

.zune-menu-link {
  display: inline-flex;
  align-items: baseline;
  gap: 0.55rem;
  font-size: clamp(2.1rem, 8.8vw, 3rem);
  color: var(--text-body);
  padding: 0.1rem 0;
  transition: color 0.14s ease, transform 0.18s var(--ease-zune);

  &:hover {
    color: var(--text-primary);
    transform: translateX(4px);
  }

  &.is-active {
    color: var(--accent-bright);
  }
}

.zune-menu-sublink {
  text-align: left;
  padding: 0.4rem 0;
  display: flex;
  flex-direction: column;
  gap: 0.12rem;

  strong {
    font-size: 1.55rem;
    color: var(--text-body);
    transition: color 0.14s ease;
  }

  span {
    font-size: 0.84rem;
    color: var(--text-secondary);
  }

  &:hover strong,
  &.is-active strong {
    color: var(--accent-bright);
  }
}

.staff-menu-footer {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  padding-top: 0.25rem;
}

.staff-menu-identity {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;

  strong {
    font-size: 0.96rem;
    font-weight: 400;
    color: var(--text-primary);
  }
}

.staff-menu-actions {
  display: inline-flex;
  align-items: center;
  gap: 1.15rem;
}

.staff-stage {
  padding: 0 1.15rem;
  min-height: 58dvh;

  &--subpage {
    padding-top: 1rem;
  }

  &--clip {
    overflow-x: hidden;
  }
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
  inset: 0;
  z-index: 70;
  background: rgba(0, 0, 0, 0.84);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.quick-qr-sheet {
  width: min(100%, 720px);
  max-height: calc(100dvh - 1.5rem);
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
</style>
