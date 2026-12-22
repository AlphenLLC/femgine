<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useUiStore } from '@/stores/uiStore'
import { useProgramStore } from '@/stores/programStore'
import { useInstallPrompt } from '@/composables/useInstallPrompt'
import { useI18n } from '@/i18n'

const SEEN_KEY = 'medab_attendee_tutorial_seen_v1'

function hasSeenTutorial() {
  try {
    if (localStorage.getItem(SEEN_KEY) === '1') return true
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    return document.cookie.split(';').some((p) => p.trim() === `${SEEN_KEY}=1`)
  }
  return false
}

function persistSeenTutorial() {
  try {
    localStorage.setItem(SEEN_KEY, '1')
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    try {
      const secure = typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure' : ''
      document.cookie = `${SEEN_KEY}=1; Max-Age=2592000; Path=/; SameSite=Lax${secure}`
    } catch {
      // ignore
    }
  }
}

const ui = useUiStore()
const program = useProgramStore()
const { t } = useI18n()
const {
  isIos,
  isNonSafariIos,
  isStandalone,
  canNativeInstall,
  triggerNativeInstall
} = useInstallPrompt()

const mealEnabled = computed(() => program.isModuleEnabled('yemek'))
const certEnabled = computed(() => Boolean(program.pulseConfig?.certificate_enabled))
const showManualInstallSteps = ref(false)
const installingApp = ref(false)

async function handleTutorialInstall() {
  if (canNativeInstall.value) {
    installingApp.value = true
    try {
      const outcome = await triggerNativeInstall()
      if (outcome === 'accepted') {
        ui.showToast(t('a2hs.toastInstalled'), 'success')
      }
    } finally {
      installingApp.value = false
    }
    return
  }
  showManualInstallSteps.value = !showManualInstallSteps.value
}

function stepTitle(key) {
  if (key === 'badge' && !mealEnabled.value) return t('tutorial.badge.titleNoMeal')
  return t(`tutorial.${key}.title`)
}

function stepBody(key) {
  if (key === 'badge' && !mealEnabled.value) return t('tutorial.badge.bodyNoMeal')
  if (key === 'menu' && !certEnabled.value) return t('tutorial.menu.bodyNoCert')
  return t(`tutorial.${key}.body`)
}

function stepTip(key) {
  if (key === 'badge' && !mealEnabled.value) return t('tutorial.badge.tipNoMeal')
  return t(`tutorial.${key}.tip`)
}

const stepIndex = ref(0)
const slideName = ref('help-pivot-next')
let touchStartX = 0
let touchStartY = 0

const STEPS = [
  { key: 'welcome', num: '01' },
  { key: 'badge', num: '02' },
  { key: 'live', num: '03' },
  { key: 'menu', num: '04' },
  { key: 'install', num: '05' }
]

const currentStep = computed(() => STEPS[stepIndex.value] || STEPS[0])
const isFirst = computed(() => stepIndex.value === 0)
const isLast = computed(() => stepIndex.value === STEPS.length - 1)

function markSeenAndClose() {
  persistSeenTutorial()
  ui.closeTutorial()
  stepIndex.value = 0
}

function goToStep(idx) {
  if (idx === stepIndex.value || idx < 0 || idx >= STEPS.length) return
  slideName.value = idx > stepIndex.value ? 'help-pivot-next' : 'help-pivot-prev'
  stepIndex.value = idx
}

function nextStep() {
  if (isLast.value) {
    markSeenAndClose()
    return
  }
  slideName.value = 'help-pivot-next'
  stepIndex.value += 1
}

function prevStep() {
  if (isFirst.value) return
  slideName.value = 'help-pivot-prev'
  stepIndex.value -= 1
}

function onTouchStart(e) {
  touchStartX = e.touches?.[0]?.clientX || 0
  touchStartY = e.touches?.[0]?.clientY || 0
}

function onTouchEnd(e) {
  const dx = (e.changedTouches?.[0]?.clientX || 0) - touchStartX
  const dy = (e.changedTouches?.[0]?.clientY || 0) - touchStartY
  if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.3) {
    if (dx < 0) nextStep()
    else prevStep()
  }
}

function handleKey(e) {
  if (!ui.isTutorialOpen) return
  if (e.key === 'Escape') markSeenAndClose()
  else if (e.key === 'ArrowRight' || e.key === 'Enter') nextStep()
  else if (e.key === 'ArrowLeft') prevStep()
}

onMounted(() => {
  window.addEventListener('keydown', handleKey)
  if (!hasSeenTutorial()) {
    stepIndex.value = 0
    ui.openTutorial()
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKey)
})
</script>

<template>
  <transition :name="ui.enableAnimations ? 'help-turnstile' : ''">
    <div
      v-if="ui.isTutorialOpen"
      class="metro-help"
      role="dialog"
      aria-modal="true"
      :aria-label="t('tutorial.ariaTitle')"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <div class="metro-help__body">
        <!-- Windows Phone 8 üst başlık ve adım göstergesi -->
        <header class="metro-help__head">
          <div class="metro-help__kicker-row">
            <span class="metro-help__kicker">{{ t('tutorial.kicker') }}</span>
            <button type="button" class="metro-help__skip" @click="markSeenAndClose">
              {{ t('tutorial.skip') }}
            </button>
          </div>

          <div class="metro-help__segments" role="tablist" :aria-label="t('tutorial.ariaTitle')">
            <button
              v-for="(s, idx) in STEPS"
              :key="s.key"
              type="button"
              class="metro-help__seg"
              :class="{ 'is-done': idx <= stepIndex, 'is-active': idx === stepIndex }"
              :aria-selected="idx === stepIndex"
              @click="goToStep(idx)"
            />
          </div>
        </header>

        <!-- Saf tipografik Windows Yardım içeriği — çakışmasız Metro kademeli kayma -->
        <main class="metro-help__stage">
          <transition :name="ui.enableAnimations ? slideName : ''" mode="out-in">
            <article :key="currentStep.key" class="metro-help__slide">
              <span class="metro-help__index zune-num">
                {{ currentStep.num }} / 0{{ STEPS.length }}
              </span>

              <h1 class="metro-help__title">
                {{ stepTitle(currentStep.key) }}
              </h1>

              <p class="metro-help__desc">
                {{ stepBody(currentStep.key) }}
              </p>

              <!-- Son adımda isteğe bağlı Ana Ekrana Ekle düğmesi -->
              <div v-if="currentStep.key === 'install'" class="metro-help__install">
                <span v-if="isStandalone" class="zune-tag zune-tag--ok">
                  {{ t('a2hs.alreadyInstalled') }}
                </span>

                <template v-else>
                  <div>
                    <button
                      type="button"
                      class="zune-btn zune-btn--primary"
                      :disabled="installingApp"
                      @click="handleTutorialInstall"
                    >
                      {{ installingApp ? '...' : t('a2hs.installBtn') }}
                    </button>
                  </div>

                  <div v-if="showManualInstallSteps" class="metro-help__install-steps">
                    <template v-if="isIos">
                      <p v-if="isNonSafariIos" class="metro-help__install-warn">
                        {{ t('a2hs.openInSafari') }}
                      </p>
                      <p>1. {{ t('a2hs.step1') }}</p>
                      <p>2. {{ t('a2hs.step2') }}</p>
                    </template>
                    <p v-else>{{ t('a2hs.manualBrowserHint') }}</p>
                  </div>
                </template>
              </div>

              <aside class="metro-help__tip">
                <span class="metro-help__tip-label">{{ t('tutorial.tipLabel') }}</span>
                <p>{{ stepTip(currentStep.key) }}</p>
              </aside>

              <aside v-if="currentStep.key === 'welcome'" class="metro-help__cookie">
                <span class="metro-help__cookie-label">{{ t('common.cookieLabel') }}</span>
                <p>{{ t('common.cookieNotice') }}</p>
              </aside>
            </article>
          </transition>
        </main>
      </div>

      <!-- Windows Phone 8 Application Bar -->
      <footer class="wp-appbar">
        <div class="wp-appbar__inner">
          <button
            type="button"
            class="wp-appbar__btn"
            :disabled="isFirst"
            :aria-label="t('tutorial.prev')"
            @click="prevStep"
          >
            <span class="wp-appbar__circle">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M19 12H5M5 12l6-6M5 12l6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" />
              </svg>
            </span>
            <span class="wp-appbar__label">{{ t('tutorial.prev') }}</span>
          </button>

          <button
            type="button"
            class="wp-appbar__btn wp-appbar__btn--primary"
            :aria-label="isLast ? t('tutorial.done') : t('tutorial.next')"
            @click="nextStep"
          >
            <span class="wp-appbar__circle">
              <svg v-if="isLast" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 13l4 4L19 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" />
              </svg>
              <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 12h14M19 12l-6-6M19 12l-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" />
              </svg>
            </span>
            <span class="wp-appbar__label">{{ isLast ? t('tutorial.done') : t('tutorial.next') }}</span>
          </button>
        </div>
      </footer>
    </div>
  </transition>
</template>

<style scoped lang="scss">
.metro-help {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: #000000;
  padding-top: env(safe-area-inset-top, 0px);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}

.metro-help__body {
  width: 100%;
  max-width: var(--content-max-width);
  margin: 0 auto;
  flex: 1 1 auto;
  padding: 1.35rem 1.35rem 1.25rem;
  display: flex;
  flex-direction: column;
}

.metro-help__head {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.metro-help__kicker-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.metro-help__kicker {
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-primary);
}

.metro-help__skip {
  font-size: 0.86rem;
  text-transform: lowercase;
  color: var(--text-secondary);
  transition: color 0.14s var(--ease-metro-in);

  &:hover {
    color: var(--text-primary);
  }
}

.metro-help__segments {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.35rem;
}

.metro-help__seg {
  height: 3px;
  background: var(--hairline-soft);
  transition: background-color 0.24s var(--ease-metro-in);

  &.is-done {
    background: var(--accent);
  }

  &.is-active {
    background: var(--accent-bright);
  }
}

.metro-help__stage {
  flex: 1 1 auto;
  display: flex;
  align-items: flex-start;
  padding-top: clamp(2rem, 8vh, 4rem);
  overflow: hidden;
}

.metro-help__slide {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 1.05rem;
}

.metro-help__index {
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--accent-bright);
}

.metro-help__title {
  margin: 0;
  font-size: clamp(2.35rem, 9.2vw, 3.4rem);
  font-weight: 300;
  line-height: 1.04;
  letter-spacing: -0.025em;
  text-transform: lowercase;
  color: var(--text-primary);
}

.metro-help__desc {
  margin: 0.2rem 0 0;
  max-width: 44ch;
  font-size: 1.02rem;
  font-weight: 400;
  line-height: 1.55;
  color: var(--text-body);
}

.metro-help__tip {
  margin-top: 0.9rem;
  padding: 0.15rem 0 0.15rem 0.95rem;
  border-left: 3px solid var(--accent);
  max-width: 44ch;

  p {
    margin: 0.2rem 0 0;
    font-size: 0.9rem;
    line-height: 1.48;
    color: var(--text-secondary);
  }
}

.metro-help__install {
  margin-top: 0.35rem;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.65rem;
}

.metro-help__install-steps {
  padding-left: 0.85rem;
  border-left: 2px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  max-width: 44ch;

  p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.45;
    color: var(--text-body);
  }
}

.metro-help__install-warn {
  color: #f59e0b !important;
}

.metro-help__tip-label {
  display: block;
  font-size: 0.78rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--accent-light);
}

.metro-help__cookie {
  margin-top: 0.35rem;
  padding: 0.15rem 0 0.15rem 0.95rem;
  border-left: 2px solid var(--hairline);
  max-width: 44ch;

  p {
    margin: 0.16rem 0 0;
    font-size: 0.82rem;
    line-height: 1.45;
    color: var(--text-secondary);
  }
}

.metro-help__cookie-label {
  display: block;
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-body);
}

// Windows Phone 8 alt Application Bar
.wp-appbar {
  width: 100%;
  background: #101010;
  border-top: 1px solid var(--hairline-soft);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

.wp-appbar__inner {
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding: 0.65rem 1.25rem 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2.75rem;
}

.wp-appbar__btn {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 0.32rem;
  color: var(--text-primary);
  transition: opacity 0.14s var(--ease-metro-in), transform 0.12s var(--ease-metro-in);

  &:active:not(:disabled) {
    transform: scale(0.92);
  }

  &:disabled {
    opacity: 0.25;
    cursor: not-allowed;
  }

  &:hover:not(:disabled) .wp-appbar__circle {
    border-color: var(--accent-bright);
    color: var(--accent-bright);
  }

  &--primary .wp-appbar__circle {
    border-color: var(--accent-bright);
    background: var(--accent);
    color: #ffffff;
  }

  &--primary:hover:not(:disabled) .wp-appbar__circle {
    background: var(--accent-bright);
    border-color: var(--accent-bright);
    color: #000000;
  }
}

.wp-appbar__circle {
  width: 42px;
  height: 42px;
  border-radius: 9999px;
  border: 2px solid #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    background-color 0.14s var(--ease-metro-in),
    border-color 0.14s var(--ease-metro-in),
    color 0.14s ease;
}

.wp-appbar__label {
  font-size: 0.74rem;
  font-weight: 400;
  text-transform: lowercase;
  color: var(--text-body);
}

// 1. Yardım penceresinin açılış/kapanış Metro Turnstile geçişi (kırpılma yok, akıcı)
.help-turnstile-enter-active {
  transition: opacity 0.26s var(--ease-metro-in);

  .metro-help__body {
    transform-origin: left center;
    transition: transform 0.32s var(--ease-metro-turnstile), opacity 0.24s var(--ease-metro-in);
  }

  .wp-appbar {
    transition: transform 0.26s var(--ease-metro-in), opacity 0.22s var(--ease-metro-in);
  }
}

.help-turnstile-leave-active {
  transition: opacity 0.14s var(--ease-metro-out);

  .metro-help__body {
    transform-origin: left center;
    transition: transform 0.14s var(--ease-metro-out), opacity 0.13s var(--ease-metro-out);
  }

  .wp-appbar {
    transition: transform 0.13s var(--ease-metro-out), opacity 0.12s var(--ease-metro-out);
  }
}

.help-turnstile-enter-from {
  opacity: 0;

  .metro-help__body {
    opacity: 0;
    transform: perspective(1100px) rotateY(32deg) translate3d(20px, 0, 0);
  }

  .wp-appbar {
    opacity: 0;
    transform: translate3d(0, 100%, 0);
  }
}

.help-turnstile-leave-to {
  opacity: 0;

  .metro-help__body {
    opacity: 0;
    transform: perspective(1100px) rotateY(-36deg) translate3d(-16px, 0, 0);
  }

  .wp-appbar {
    opacity: 0;
    transform: translate3d(0, 100%, 0);
  }
}

// 2. Adımlar arası çakışmasız Metro UI kademeli yatay kayma (çift sıçrama yok)
.help-pivot-next-enter-active,
.help-pivot-prev-enter-active {
  // Kök süre en uzun çocuk gecikme + süresini kapsar (84 + 260 = 344ms)
  transition: opacity 0.34s linear;

  .metro-help__index,
  .metro-help__title,
  .metro-help__desc,
  .metro-help__install,
  .metro-help__tip {
    transition:
      transform 0.26s var(--ease-metro-in),
      opacity 0.2s var(--ease-metro-in);
    will-change: transform, opacity;
  }

  .metro-help__index { transition-delay: 0ms; }
  .metro-help__title { transition-delay: 24ms; }
  .metro-help__desc { transition-delay: 52ms; }
  .metro-help__install { transition-delay: 68ms; }
  .metro-help__tip { transition-delay: 82ms; }
}

.help-pivot-next-leave-active,
.help-pivot-prev-leave-active {
  transition:
    transform 0.12s var(--ease-metro-out),
    opacity 0.11s var(--ease-metro-out);
  will-change: transform, opacity;
}

.help-pivot-next-enter-from {
  opacity: 0.99;

  .metro-help__index,
  .metro-help__title,
  .metro-help__desc,
  .metro-help__install,
  .metro-help__tip {
    opacity: 0;
    transform: translate3d(42px, 0, 0);
  }
}

.help-pivot-next-leave-to {
  opacity: 0;
  transform: translate3d(-24px, 0, 0);
}

.help-pivot-prev-enter-from {
  opacity: 0.99;

  .metro-help__index,
  .metro-help__title,
  .metro-help__desc,
  .metro-help__install,
  .metro-help__tip {
    opacity: 0;
    transform: translate3d(-42px, 0, 0);
  }
}

.help-pivot-prev-leave-to {
  opacity: 0;
  transform: translate3d(24px, 0, 0);
}
</style>
