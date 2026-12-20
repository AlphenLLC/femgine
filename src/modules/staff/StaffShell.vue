<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useSessionStore } from '@/stores/sessionStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'
import StatusBar from '@/components/StatusBar.vue'
import ZuneWatermark from '@/components/ZuneWatermark.vue'
import StaffLogin from './StaffLogin.vue'
import StaffProgramManager from './StaffProgramManager.vue'
import StaffMenuManager from './StaffMenuManager.vue'
import StaffScanner from './StaffScanner.vue'
import StaffAttendees from './StaffAttendees.vue'
import StaffModeration from './StaffModeration.vue'
import StaffTelemetry from './StaffTelemetry.vue'

// Tarayıcı 2. sırada + herhangi bir sekmeden tek dokunuşla açılan hızlı QR katmanı
const MODULES = [
  { key: 'program', labelKey: 'staff.tabProgram', component: StaffProgramManager },
  { key: 'scanner', labelKey: 'staff.tabScanner', component: StaffScanner },
  { key: 'attendees', labelKey: 'staff.tabAttendees', component: StaffAttendees },
  { key: 'moderation', labelKey: 'staff.tabModeration', component: StaffModeration },
  { key: 'menus', labelKey: 'staff.tabMenus', component: StaffMenuManager },
  { key: 'telemetry', labelKey: 'staff.tabTelemetry', component: StaffTelemetry }
]

const session = useSessionStore()
const ui = useUiStore()
const { t, locale, setLocale } = useI18n()
const activeTab = ref('program')
const pivotSlideName = ref('zune-pivot-next')
const quickScannerOpen = ref(false)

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

async function handleSignOut() {
  quickScannerOpen.value = false
  try {
    await session.logoutStaff()
    ui.showToast('görevli oturumu kapatıldı', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'oturum kapatılırken hata oluştu', 'error')
  }
}

function handleKeyShortcut(e) {
  if (!session.isStaff || session.isPasswordRecovery) return
  if (e.key === 'Escape' && quickScannerOpen.value) {
    quickScannerOpen.value = false
    return
  }
  const tag = e.target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if ((e.key === 'q' || e.key === 'Q') && activeTab.value !== 'scanner') {
    quickScannerOpen.value = !quickScannerOpen.value
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyShortcut)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyShortcut)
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
            </button>
          </nav>

          <div class="zune-accent-track" aria-hidden="true">
            <div class="zune-accent-bar" :style="accentBarStyle" />
          </div>
        </header>

        <main class="staff-stage">
          <transition :name="ui.enableAnimations ? pivotSlideName : ''" mode="out-in">
            <component :is="currentModule.component" :key="currentModule.key" />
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
