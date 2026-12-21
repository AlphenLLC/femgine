import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

const PREFS_KEY = 'medab_ui_prefs_v1'
const PALETTE_SCHEMA_VERSION = 2

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export const useUiStore = defineStore('ui', () => {
  const saved = loadPrefs()

  // v2 ile varsayılan tema Metro Kırmızı ('crimson'); kullanıcı yeni seçim yaparsa korunur
  const palette = ref(
    saved.paletteVersion === PALETTE_SCHEMA_VERSION && saved.palette
      ? saved.palette
      : 'crimson'
  )
  const locale = ref(saved.locale === 'en' ? 'en' : 'tr')
  const showWatermark = ref(saved.showWatermark ?? true)
  const enableGlow = ref(saved.enableGlow ?? true)
  // Animasyonlar varsayılan olarak açık gelir; kullanıcı ayarlardan tek seçimle kapatabilir
  const enableAnimations = ref(saved.enableAnimations ?? true)
  const glowX = ref('24%')
  const glowY = ref('12%')

  const isLocked = ref(false)
  const isMediaDrawerOpen = ref(false)
  const isTutorialOpen = ref(false)
  const activePivot = ref('yaka-karti')
  const toasts = ref([])

  let toastSeq = 0

  function applyPalette(value) {
    if (typeof document === 'undefined') return
    if (!value || value === 'crimson') {
      document.documentElement.removeAttribute('data-palette')
    } else {
      document.documentElement.setAttribute('data-palette', value)
    }
  }

  function applyGlowVars() {
    if (typeof document === 'undefined') return
    document.documentElement.style.setProperty('--glow-x', glowX.value)
    document.documentElement.style.setProperty('--glow-y', glowY.value)
  }

  function applyMotionPref(enabled) {
    if (typeof document === 'undefined') return
    if (enabled) {
      document.documentElement.removeAttribute('data-reduced-motion')
    } else {
      document.documentElement.setAttribute('data-reduced-motion', 'true')
    }
  }

  function applyLocale(lang) {
    if (typeof document === 'undefined') return
    document.documentElement.lang = lang === 'en' ? 'en' : 'tr'
  }

  function persistPrefs() {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          palette: palette.value,
          paletteVersion: PALETTE_SCHEMA_VERSION,
          locale: locale.value,
          showWatermark: showWatermark.value,
          enableGlow: enableGlow.value,
          enableAnimations: enableAnimations.value
        })
      )
    } catch {
      // ignore storage errors
    }
  }

  function setPalette(next) {
    palette.value = next
    applyPalette(next)
    persistPrefs()
  }

  function setLocale(next) {
    locale.value = next === 'en' ? 'en' : 'tr'
    applyLocale(locale.value)
    persistPrefs()
  }

  function toggleWatermark(val) {
    showWatermark.value = typeof val === 'boolean' ? val : !showWatermark.value
    persistPrefs()
  }

  function toggleGlow(val) {
    enableGlow.value = typeof val === 'boolean' ? val : !enableGlow.value
    persistPrefs()
  }

  function toggleAnimations(val) {
    enableAnimations.value = typeof val === 'boolean' ? val : !enableAnimations.value
    applyMotionPref(enableAnimations.value)
    persistPrefs()
  }

  function moveGlowFromEvent(event) {
    if (!enableGlow.value || !event) return
    const clientX = event.clientX ?? event.touches?.[0]?.clientX
    const clientY = event.clientY ?? event.touches?.[0]?.clientY
    if (typeof clientX !== 'number' || typeof clientY !== 'number') return
    const xPct = Math.max(4, Math.min(96, (clientX / window.innerWidth) * 100))
    const yPct = Math.max(4, Math.min(90, (clientY / window.innerHeight) * 100))
    glowX.value = `${xPct.toFixed(1)}%`
    glowY.value = `${yPct.toFixed(1)}%`
    applyGlowVars()
  }

  function setActivePivot(key) {
    activePivot.value = key
  }

  function openLockScreen() {
    isMediaDrawerOpen.value = false
    isLocked.value = true
  }

  function unlockScreen() {
    isLocked.value = false
  }

  function toggleMediaDrawer(force) {
    isMediaDrawerOpen.value = typeof force === 'boolean' ? force : !isMediaDrawerOpen.value
  }

  function openTutorial() {
    isMediaDrawerOpen.value = false
    isTutorialOpen.value = true
  }

  function closeTutorial() {
    isTutorialOpen.value = false
  }

  function showToast(message, type = 'info', duration = 3600) {
    const id = ++toastSeq
    toasts.value.push({ id, message, type })
    if (duration > 0) {
      setTimeout(() => dismissToast(id), duration)
    }
    return id
  }

  function dismissToast(id) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  // Başlangıç uygulama
  applyPalette(palette.value)
  applyLocale(locale.value)
  applyGlowVars()
  applyMotionPref(enableAnimations.value)

  watch([palette, locale, showWatermark, enableGlow, enableAnimations], persistPrefs)

  return {
    palette,
    locale,
    showWatermark,
    enableGlow,
    enableAnimations,
    glowX,
    glowY,
    isLocked,
    isMediaDrawerOpen,
    isTutorialOpen,
    activePivot,
    toasts,
    setPalette,
    setLocale,
    toggleWatermark,
    toggleGlow,
    toggleAnimations,
    moveGlowFromEvent,
    setActivePivot,
    openLockScreen,
    unlockScreen,
    toggleMediaDrawer,
    openTutorial,
    closeTutorial,
    showToast,
    dismissToast
  }
})
