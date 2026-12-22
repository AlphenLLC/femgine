import { ref, computed } from 'vue'

const DISMISS_KEY = 'medab_a2hs_dismissed_v2'

const deferredPrompt = ref(null)
const isIos = ref(false)
const isNonSafariIos = ref(false)
const isAndroid = ref(false)
const isStandalone = ref(false)
const bannerDismissed = ref(false)

let initialized = false

function detectPlatform() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return
  const ua = navigator.userAgent || ''
  const iosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const androidDevice = /Android/i.test(ua)
  const standalone =
    window.navigator.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true

  const nonSafari = iosDevice && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)

  isIos.value = iosDevice
  isAndroid.value = androidDevice
  isStandalone.value = standalone
  isNonSafariIos.value = nonSafari

  try {
    bannerDismissed.value = localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    bannerDismissed.value = false
  }
}

export function initInstallPromptListeners() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  detectPlatform()

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt.value = e
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt.value = null
    isStandalone.value = true
  })

  const mq = window.matchMedia?.('(display-mode: standalone)')
  if (mq?.addEventListener) {
    mq.addEventListener('change', (ev) => {
      if (ev.matches) {
        isStandalone.value = true
        deferredPrompt.value = null
      }
    })
  }
}

export function useInstallPrompt() {
  initInstallPromptListeners()

  const canNativeInstall = computed(() => Boolean(deferredPrompt.value))

  function dismissBanner() {
    bannerDismissed.value = true
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // ignore
    }
  }

  async function triggerNativeInstall() {
    const promptEvent = deferredPrompt.value
    if (!promptEvent) return 'unavailable'

    try {
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice
      deferredPrompt.value = null
      if (choice?.outcome === 'accepted') {
        dismissBanner()
        return 'accepted'
      }
      return 'dismissed'
    } catch {
      return 'unavailable'
    }
  }

  return {
    isIos,
    isNonSafariIos,
    isAndroid,
    isStandalone,
    canNativeInstall,
    bannerDismissed,
    dismissBanner,
    triggerNativeInstall
  }
}
