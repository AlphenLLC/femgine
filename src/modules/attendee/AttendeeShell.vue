<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useUiStore } from '@/stores/uiStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useProgramStore } from '@/stores/programStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useI18n } from '@/i18n'
import StatusBar from '@/components/StatusBar.vue'
import ZuneWatermark from '@/components/ZuneWatermark.vue'
import MetroPivotBar from '@/components/MetroPivotBar.vue'
import MediaDrawer from '@/components/MediaDrawer.vue'
import LockScreen from '@/components/LockScreen.vue'
import AppleInstallPrompt from '@/components/AppleInstallPrompt.vue'
import MetroTutorial from '@/components/MetroTutorial.vue'
import BadgePivot from './BadgePivot.vue'
import MealPivot from './MealPivot.vue'
import ProgramPivot from './ProgramPivot.vue'
import PollPivot from './PollPivot.vue'
import QaPivot from './QaPivot.vue'
import SupportPivot from './SupportPivot.vue'
import PulsePivot from './PulsePivot.vue'
import SettingsPivot from './SettingsPivot.vue'

const PRIMARY_PIVOTS = [
  { key: 'yaka-karti', labelKey: 'pivot.yaka-karti', component: BadgePivot },
  { key: 'program', labelKey: 'pivot.program', component: ProgramPivot },
  { key: 'anket', labelKey: 'pivot.anket', component: PollPivot },
  { key: 'soru-cevap', labelKey: 'pivot.soru-cevap', component: QaPivot },
  { key: 'yemek', labelKey: 'pivot.yemek', component: MealPivot }
]

const SECONDARY_VIEWS = [
  { key: 'destek', labelKey: 'pivot.destek', descKey: 'pivot.destekDesc', component: SupportPivot },
  { key: 'nabiz', labelKey: 'pivot.nabiz', descKey: 'pivot.nabizDesc', component: PulsePivot },
  { key: 'ayarlar', labelKey: 'pivot.ayarlar', descKey: 'pivot.ayarlarDesc', component: SettingsPivot }
]

const route = useRoute()
const ui = useUiStore()
const session = useSessionStore()
const program = useProgramStore()
const queue = useOfflineQueueStore()
const { t } = useI18n()

function secondaryLabel(view) {
  if (view.key === 'nabiz' && program.pulseConfig.certificate_enabled) {
    return t('pivot.nabizWithCert')
  }
  return t(view.labelKey)
}

function secondaryDesc(view) {
  if (view.key === 'nabiz' && program.pulseConfig.certificate_enabled) {
    return t('pivot.nabizDescWithCert')
  }
  return t(view.descKey)
}

const isMenuOpen = ref(false)
const launchingKey = ref('')
const pivotSlideName = ref('metro-pivot-next')
const turnstileName = ref('wp-turnstile-forward')
let swipeStartX = 0
let swipeStartY = 0

// Ekran açıkken 1 dakika boyunca etkileşim olmazsa kilit ekranını otomatik aç
const IDLE_LOCK_MS = 60_000
let idleLockTimer = null

function clearIdleLockTimer() {
  if (idleLockTimer) {
    clearTimeout(idleLockTimer)
    idleLockTimer = null
  }
}

function scheduleIdleLock() {
  clearIdleLockTimer()
  if (typeof document === 'undefined' || document.visibilityState !== 'visible') return
  if (ui.isLocked || ui.isTutorialOpen) return

  idleLockTimer = setTimeout(() => {
    if (document.visibilityState !== 'visible') return
    if (ui.isLocked || ui.isTutorialOpen) return
    // Parlak QR okutma katmanı açıkken ekranı kilitleme
    if (document.querySelector('.bright-overlay')) {
      scheduleIdleLock()
      return
    }
    ui.openLockScreen()
  }, IDLE_LOCK_MS)
}

function handleIdleActivity() {
  if (ui.isLocked || ui.isTutorialOpen) return
  scheduleIdleLock()
}

function handleIdleVisibility() {
  if (document.visibilityState === 'visible') {
    scheduleIdleLock()
  } else {
    clearIdleLockTimer()
  }
}

const visiblePrimaryPivots = computed(() =>
  PRIMARY_PIVOTS.filter((p) => program.isModuleEnabled(p.key))
)

const primaryPivotItems = computed(() =>
  visiblePrimaryPivots.value.map((p) => ({
    key: p.key,
    label: t(p.labelKey)
  }))
)

const visibleSecondaryViews = computed(() =>
  SECONDARY_VIEWS.filter((v) => program.isModuleEnabled(v.key))
)

const activeSecondaryView = computed(
  () => visibleSecondaryViews.value.find((v) => v.key === ui.activePivot) || null
)

const activePrimaryIndex = computed(() => {
  const idx = visiblePrimaryPivots.value.findIndex((p) => p.key === ui.activePivot)
  return idx >= 0 ? idx : 0
})

const currentPrimaryPivot = computed(
  () => visiblePrimaryPivots.value[activePrimaryIndex.value] || null
)

const panoramaLabel = computed(() => {
  if (isMenuOpen.value) return t('panorama.menu')
  if (activeSecondaryView.value) return secondaryLabel(activeSecondaryView.value)
  return t('panorama.main')
})

// Ayrı ekran modu anahtarı (WP8/8.1 Turnstile yalnızca menü ve ayrı sayfalarda tetiklenir)
const screenLayerKey = computed(() => {
  if (isMenuOpen.value) return 'screen-menu'
  if (activeSecondaryView.value) return `screen-sub-${activeSecondaryView.value.key}`
  return 'screen-primary'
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

function selectView(key, event) {
  if (event) ui.moveGlowFromEvent(event)

  // Ana pivot sekmeleri arasındaki yönü belirle (Metro yatay kayma yönü)
  const prevIdx = visiblePrimaryPivots.value.findIndex((p) => p.key === ui.activePivot)
  const nextIdx = visiblePrimaryPivots.value.findIndex((p) => p.key === key)
  if (prevIdx !== -1 && nextIdx !== -1 && nextIdx !== prevIdx) {
    pivotSlideName.value = nextIdx > prevIdx ? 'metro-pivot-next' : 'metro-pivot-prev'
  }

  const goingToSecondary = visibleSecondaryViews.value.some((v) => v.key === key)
  // Menüden bir öğe seçildiyse her zaman ileri Turnstile + Continuum ile açılır
  turnstileName.value = isMenuOpen.value || goingToSecondary
    ? 'wp-turnstile-forward'
    : 'wp-turnstile-backward'

  launchingKey.value = isMenuOpen.value ? key : ''
  if (isMenuOpen.value && event?.currentTarget) {
    event.currentTarget.classList.add('is-launching')
  }
  isMenuOpen.value = false
  ui.setActivePivot(key)
}

async function handleQueueTap() {
  if (!queue.isOnline) {
    ui.showToast(t('toast.offlineWait'), 'warn')
    return
  }
  const res = await queue.syncQueue()
  if (res.synced > 0 && res.failed === 0) {
    ui.showToast(t('toast.synced', { n: res.synced }), 'success')
  } else if (res.failed > 0) {
    ui.showToast(t('settings.queuePending'), 'warn')
  } else {
    ui.showToast(t('settings.queueEmptyTitle'), 'info')
  }
}

function returnToPrimary() {
  turnstileName.value = 'wp-turnstile-backward'
  const first = visiblePrimaryPivots.value[0]?.key || 'ayarlar'
  ui.setActivePivot(first)
}

function onTouchStart(e) {
  if (activeSecondaryView.value || isMenuOpen.value) return
  swipeStartX = e.touches?.[0]?.clientX || 0
  swipeStartY = e.touches?.[0]?.clientY || 0
}

function onTouchEnd(e) {
  if (activeSecondaryView.value || isMenuOpen.value) return
  const endX = e.changedTouches?.[0]?.clientX || 0
  const endY = e.changedTouches?.[0]?.clientY || 0
  const dx = endX - swipeStartX
  const dy = endY - swipeStartY

  if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
    const list = visiblePrimaryPivots.value
    if (dx < 0 && activePrimaryIndex.value < list.length - 1) {
      selectView(list[activePrimaryIndex.value + 1].key)
    } else if (dx > 0 && activePrimaryIndex.value > 0) {
      selectView(list[activePrimaryIndex.value - 1].key)
    }
  }
}

watch(
  () => program.enabledModules,
  () => {
    const current = ui.activePivot
    if (!program.isModuleEnabled(current)) {
      const fallback = visiblePrimaryPivots.value[0]?.key || 'ayarlar'
      ui.setActivePivot(fallback)
    }
  },
  { deep: true }
)

watch(
  [() => ui.isLocked, () => ui.isTutorialOpen],
  ([locked, tutorialOpen]) => {
    if (locked || tutorialOpen) {
      clearIdleLockTimer()
    } else {
      scheduleIdleLock()
    }
  }
)

onMounted(async () => {
  if (!program.isModuleEnabled(ui.activePivot)) {
    ui.setActivePivot(visiblePrimaryPivots.value[0]?.key || 'ayarlar')
  }

  const idleEvents = ['pointerdown', 'touchstart', 'keydown', 'scroll', 'wheel', 'input']
  for (const evt of idleEvents) {
    window.addEventListener(evt, handleIdleActivity, { passive: true })
  }
  document.addEventListener('visibilitychange', handleIdleVisibility)
  scheduleIdleLock()

  const tokenFromUrl = route.query?.token
  if (typeof tokenFromUrl === 'string' && tokenFromUrl.trim()) {
    try {
      await session.bindAttendeeToken(tokenFromUrl)
      ui.showToast('yaka kartınız bağlantınız üzerinden yüklendi', 'success')
    } catch (err) {
      ui.showToast(err?.message || 'bağlantıdaki kod doğrulanamadı', 'error')
    }
  } else if (session.attendeeToken) {
    await session.refreshRegistration()
  }
})

onUnmounted(() => {
  clearIdleLockTimer()
  const idleEvents = ['pointerdown', 'touchstart', 'keydown', 'scroll', 'wheel', 'input']
  for (const evt of idleEvents) {
    window.removeEventListener(evt, handleIdleActivity)
  }
  document.removeEventListener('visibilitychange', handleIdleVisibility)
})
</script>

<template>
  <div class="attendee-shell" @click="ui.moveGlowFromEvent">
    <StatusBar @open-queue="handleQueueTap" />
    <MediaDrawer @go-program="selectView(program.isModuleEnabled('program') ? 'program' : visiblePrimaryPivots[0]?.key || 'ayarlar')" />
    <LockScreen />
    <MetroTutorial />

    <div class="attendee-frame">
      <!-- Dışa taşan Zune HD üst panorama başlığı -->
      <div class="panorama-band" :class="{ 'panorama-band--subpage': Boolean(activeSecondaryView && !isMenuOpen) }">
        <!-- Zune HD sol-üst köşeden hafifçe taşan orantılı geri dairesi -->
        <button
          v-if="activeSecondaryView && !isMenuOpen"
          type="button"
          class="zune-corner-back"
          title="Ana görünüme dön"
          aria-label="Geri dön"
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
          :offset-index="isMenuOpen || activeSecondaryView ? 0 : activePrimaryIndex"
          :total-steps="isMenuOpen || activeSecondaryView ? 1 : visiblePrimaryPivots.length"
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
          <!-- 1) Ayrı Zune HD Dikey Menüsü -->
          <nav
            v-if="isMenuOpen"
            :key="screenLayerKey"
            class="zune-vertical-menu"
            aria-label="Zune ana menü"
          >
            <div class="zune-menu-group metro-menu-feather">
              <button
                v-for="item in visiblePrimaryPivots"
                :key="item.key"
                type="button"
                class="zune-menu-link zune-pivot-title"
                :class="{
                  'is-active': ui.activePivot === item.key,
                  'is-launching': launchingKey === item.key
                }"
                @click.stop="selectView(item.key, $event)"
              >
                {{ t(item.labelKey) }}
              </button>
            </div>

            <div class="zune-rule" />

            <div class="zune-menu-group metro-menu-feather metro-menu-feather--delayed">
              <button
                v-for="sec in visibleSecondaryViews"
                :key="sec.key"
                type="button"
                class="zune-menu-sublink"
                :class="{
                  'is-active': ui.activePivot === sec.key,
                  'is-launching': launchingKey === sec.key
                }"
                @click.stop="selectView(sec.key, $event)"
              >
                <strong class="zune-pivot-title">{{ secondaryLabel(sec) }}</strong>
                <span>{{ secondaryDesc(sec) }}</span>
              </button>
            </div>

            <div class="zune-rule" />

            <div class="zune-menu-group metro-menu-feather metro-menu-feather--delayed">
              <button
                type="button"
                class="zune-action zune-action--muted"
                @click.stop="turnstileName = 'wp-turnstile-backward'; isMenuOpen = false; ui.openTutorial()"
              >
                {{ t('settings.openTutorial') }}
              </button>
            </div>
          </nav>

          <!-- 2) Ayrı İkincil Ekran (destek / geri bildirim / ayarlar) — Zune panorama başlığı tek başlık olarak kalır -->
          <div v-else-if="activeSecondaryView" :key="screenLayerKey" class="subpage-wrap">
            <header v-if="!ui.showWatermark" class="subpage-header">
              <h1 class="subpage-header__title">{{ secondaryLabel(activeSecondaryView) }}</h1>
            </header>

            <main class="pivot-stage pivot-stage--subpage metro-subpage-feather">
              <component :is="activeSecondaryView.component" />
            </main>
          </div>

          <!-- 3) Ana Ekran Yatay Metro Pivotu -->
          <div v-else :key="screenLayerKey" class="primary-wrap">
            <MetroPivotBar
              :items="primaryPivotItems"
              :active-key="currentPrimaryPivot?.key || ''"
              aria-label="Aktif etkinlik modülleri"
              @select="selectView"
            />

            <main
              class="pivot-stage pivot-stage--clip"
              @touchstart.passive="onTouchStart"
              @touchend.passive="onTouchEnd"
            >
              <transition :name="ui.enableAnimations ? pivotSlideName : ''" mode="out-in">
                <component
                  :is="currentPrimaryPivot.component"
                  v-if="currentPrimaryPivot"
                  :key="currentPrimaryPivot.key"
                />
                <div v-else key="empty" class="zune-empty">
                  <strong>{{ t('pivot.noActiveTitle') }}</strong>
                  {{ t('pivot.noActiveDesc') }}
                </div>
              </transition>
            </main>
          </div>
        </transition>
      </div>
    </div>

    <AppleInstallPrompt mode="banner" />
  </div>
</template>

<style scoped lang="scss">
.attendee-shell {
  position: relative;
  min-height: 100dvh;
  padding-top: calc(var(--status-bar-height) + 4px);
  z-index: 1;
}

.attendee-frame {
  position: relative;
  z-index: 2;
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding-bottom: 3.5rem;
}

.panorama-band {
  position: relative;
  width: 100%;
  min-height: 2.25rem;
  overflow: hidden;
  padding-top: 0.25rem;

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
  top: 0.45rem;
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
}

.zune-menu-link {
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

.pivot-stage {
  padding: 0 1.15rem;
  min-height: 58dvh;

  &--subpage {
    padding-top: 1rem;
  }

  &--clip {
    overflow-x: hidden;
  }
}
</style>
