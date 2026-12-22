<script setup>
import { computed, ref } from 'vue'
import { useInstallPrompt } from '@/composables/useInstallPrompt'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const props = defineProps({
  // 'banner' -> Android ve iOS'ta alt kenardan açılan, çarpı ile kapatılabilen Metro şeridi
  // 'inline' -> Ayarlar veya Telsiz içinde sabit rehber satırı
  mode: {
    type: String,
    default: 'banner'
  },
  // Staff telsizde bildirim gereksinimini vurgulamak için
  staffHint: {
    type: Boolean,
    default: false
  }
})

const ui = useUiStore()
const { t } = useI18n()
const {
  isIos,
  isNonSafariIos,
  isStandalone,
  canNativeInstall,
  bannerDismissed,
  dismissBanner,
  triggerNativeInstall
} = useInstallPrompt()

const installing = ref(false)

const visible = computed(() => {
  if (isStandalone.value) return false
  if (props.mode === 'banner') {
    if (bannerDismissed.value || ui.isTutorialOpen) return false
    return isIos.value || canNativeInstall.value
  }
  return isIos.value || canNativeInstall.value
})

async function handleAndroidInstall() {
  installing.value = true
  try {
    const outcome = await triggerNativeInstall()
    if (outcome === 'accepted') {
      ui.showToast(t('a2hs.toastInstalled'), 'success')
    }
  } finally {
    installing.value = false
  }
}
</script>

<template>
  <transition :name="mode === 'banner' && ui.enableAnimations ? 'metro-edge-bar' : ''">
    <section
      v-if="visible"
      class="a2hs"
      :class="mode === 'banner' ? 'a2hs--banner' : 'a2hs--inline'"
      :role="mode === 'banner' ? 'region' : undefined"
      :aria-label="t('a2hs.title')"
    >
      <!-- Banner Modu: Saf Windows 8 / IE10 alt bildirim çubuğu (tek kompakt şerit) -->
      <div v-if="mode === 'banner'" class="a2hs__bar">
        <div class="a2hs__bar-main">
          <p class="a2hs__prompt">
            <template v-if="canNativeInstall">
              {{ staffHint ? t('a2hs.ieStaffPrompt') : t('a2hs.iePrompt') }}
            </template>
            <template v-else-if="isNonSafariIos">
              {{ t('a2hs.openInSafari') }}
            </template>
            <template v-else>
              {{ staffHint ? t('a2hs.ieStaffIosPrompt') : t('a2hs.ieIosPrompt') }}
            </template>
          </p>

          <button
            type="button"
            class="a2hs__close"
            :aria-label="t('common.close')"
            :title="t('common.close')"
            @click="dismissBanner"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2.5 2.5L13.5 13.5M13.5 2.5L2.5 13.5"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="square"
              />
            </svg>
          </button>
        </div>

        <div class="a2hs__actions">
          <button
            v-if="canNativeInstall"
            type="button"
            class="a2hs__btn a2hs__btn--primary"
            :disabled="installing"
            @click="handleAndroidInstall"
          >
            {{ installing ? '...' : t('a2hs.installBtn') }}
          </button>

          <button
            type="button"
            class="a2hs__btn a2hs__btn--secondary"
            @click="dismissBanner"
          >
            {{ t('a2hs.notNow') }}
          </button>
        </div>
      </div>

      <!-- Inline Modu: Ayarlar & Telsiz içi kompakt Metro rehber bloğu -->
      <div v-else class="a2hs__inline-inner">
        <h2 class="a2hs__inline-title">{{ t('a2hs.title') }}</h2>
        <p class="a2hs__inline-desc">
          {{ staffHint ? t('a2hs.ieStaffPrompt') : t('a2hs.iePrompt') }}
        </p>

        <div v-if="canNativeInstall" class="a2hs__actions">
          <button
            type="button"
            class="a2hs__btn a2hs__btn--primary"
            :disabled="installing"
            @click="handleAndroidInstall"
          >
            {{ installing ? '...' : t('a2hs.installBtn') }}
          </button>
        </div>

        <template v-else-if="isIos">
          <p v-if="isNonSafariIos" class="a2hs__warn">
            {{ t('a2hs.openInSafari') }}
          </p>
          <ol class="a2hs__steps">
            <li><span class="a2hs__step-num zune-num">1.</span><span>{{ t('a2hs.step1') }}</span></li>
            <li><span class="a2hs__step-num zune-num">2.</span><span>{{ t('a2hs.step2') }}</span></li>
          </ol>
        </template>
      </div>
    </section>
  </transition>
</template>

<style scoped lang="scss">
// Windows 8 / IE10 alt bildirim çubuğu — saf OLED siyah üzerinde kompakt koyu krom + tema vurgusu
.a2hs--banner {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 65;
  background: #141414;
  border-top: 2px solid var(--accent);
  padding: 0.78rem 1.1rem calc(0.82rem + env(safe-area-inset-bottom, 0px));
}

.a2hs__bar {
  max-width: var(--content-max-width);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 0.68rem;
}

.a2hs__bar-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.85rem;
}

.a2hs__prompt {
  margin: 0;
  flex: 1 1 auto;
  font-size: 0.92rem;
  font-weight: 400;
  line-height: 1.44;
  color: #ffffff;
}

.a2hs__close {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  margin: -0.2rem -0.35rem 0 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.65);
  transition: color 0.12s var(--ease-metro-in), background-color 0.12s var(--ease-metro-in);

  &:hover {
    color: #ffffff;
    background: rgba(255, 255, 255, 0.12);
  }

  &:active {
    background: var(--accent);
    color: var(--accent-fg, #ffffff);
  }
}

.a2hs__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.55rem;
}

// Windows 8 / IE10 düz dikdörtgen Metro komut düğmeleri (küçük harf, 0px köşe)
.a2hs__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 0.3rem 0.98rem;
  border-radius: 0;
  font-size: 0.86rem;
  font-weight: 400;
  text-transform: lowercase;
  line-height: 1.2;
  transition:
    background-color 0.12s var(--ease-metro-in),
    border-color 0.12s var(--ease-metro-in),
    color 0.12s ease,
    transform 0.1s var(--ease-metro-in);

  &:active:not(:disabled) {
    transform: scale(0.975);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &--primary {
    background: var(--accent);
    border: 1.5px solid var(--accent);
    color: var(--accent-fg, #ffffff);

    &:hover:not(:disabled) {
      background: var(--accent-bright);
      border-color: var(--accent-bright);
      color: #000000;
    }
  }

  &--secondary {
    background: transparent;
    border: 1.5px solid rgba(255, 255, 255, 0.78);
    color: #ffffff;

    &:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.14);
      border-color: #ffffff;
    }

    &:active:not(:disabled) {
      background: #ffffff;
      border-color: #ffffff;
      color: #000000;
    }
  }
}

// Geniş ekranlarda gerçek IE10 gibi tek yatay satır
@media (min-width: 600px) {
  .a2hs__bar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .a2hs__bar-main {
    flex: 1 1 auto;
    align-items: center;
  }

  .a2hs__actions {
    flex-shrink: 0;
    flex-wrap: nowrap;
  }

  .a2hs__bar-main .a2hs__close {
    display: none;
  }
}

// Inline modu (Ayarlar / Telsiz içi)
.a2hs--inline {
  padding: 0.25rem 0 0.25rem 0.95rem;
  border-left: 3px solid var(--accent);
}

.a2hs__inline-inner {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.a2hs__inline-title {
  margin: 0;
  font-size: 1.08rem;
  font-weight: 300;
  line-height: 1.2;
  text-transform: lowercase;
  color: var(--text-primary);
}

.a2hs__inline-desc {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.45;
  color: var(--text-body);
}

.a2hs__warn {
  margin: 0;
  padding-left: 0.65rem;
  border-left: 2px solid var(--signal-warn);
  font-size: 0.84rem;
  line-height: 1.42;
  color: #fbbf24;
}

.a2hs__steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;

  li {
    display: flex;
    align-items: baseline;
    gap: 0.45rem;
    font-size: 0.86rem;
    line-height: 1.44;
    color: var(--text-body);
  }
}

.a2hs__step-num {
  flex-shrink: 0;
  font-weight: 600;
  color: var(--accent-bright);
}

// Windows 8 Edge UI yukarı kayma animasyonu
.metro-edge-bar-enter-active {
  transition: transform 0.24s var(--ease-metro-in), opacity 0.18s var(--ease-metro-in);
}

.metro-edge-bar-leave-active {
  transition: transform 0.14s var(--ease-metro-out), opacity 0.12s var(--ease-metro-out);
}

.metro-edge-bar-enter-from,
.metro-edge-bar-leave-to {
  opacity: 0;
  transform: translate3d(0, 100%, 0);
}
</style>
