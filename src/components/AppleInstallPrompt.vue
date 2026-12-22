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
  <section
    v-if="visible"
    class="a2hs"
    :class="mode === 'banner' ? 'a2hs--banner' : 'a2hs--inline'"
    :aria-label="t('a2hs.title')"
  >
    <div class="a2hs__head">
      <div class="a2hs__copy">
        <strong class="a2hs__title">{{ t('a2hs.title') }}</strong>
        <p class="a2hs__desc">
          {{ staffHint ? t('a2hs.staffDesc') : t('a2hs.desc') }}
        </p>
      </div>

      <button
        v-if="mode === 'banner'"
        type="button"
        class="a2hs__close"
        :aria-label="t('common.close')"
        :title="t('common.close')"
        @click="dismissBanner"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6 6l12 12M18 6L6 18"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="square"
          />
        </svg>
      </button>
    </div>

    <!-- Android / Chrome Doğrudan Yükleme -->
    <div v-if="canNativeInstall" class="a2hs__android">
      <button
        type="button"
        class="zune-btn zune-btn--primary zune-btn--sm"
        :disabled="installing"
        @click="handleAndroidInstall"
      >
        {{ installing ? '...' : t('a2hs.installBtn') }}
      </button>
    </div>

    <!-- iOS Safari Adımları -->
    <template v-else-if="isIos">
      <p v-if="isNonSafariIos" class="a2hs__warn">
        {{ t('a2hs.openInSafari') }}
      </p>

      <ol class="a2hs__steps">
        <li>
          <span class="a2hs__icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <path d="M12 3v12M12 3l-4 4M12 3l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
              <path d="M5 12v8h14v-8" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
            </svg>
          </span>
          <span>{{ t('a2hs.step1') }}</span>
        </li>
        <li>
          <span class="a2hs__icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="18" height="18" stroke="currentColor" stroke-width="2" />
              <path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
            </svg>
          </span>
          <span>{{ t('a2hs.step2') }}</span>
        </li>
      </ol>
    </template>
  </section>
</template>

<style scoped lang="scss">
.a2hs--banner {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
  background: #000000;
  border-top: 2px solid var(--accent-bright);
  padding: 0.9rem 1.15rem calc(0.95rem + env(safe-area-inset-bottom, 0px));
}

.a2hs--inline {
  padding: 0.2rem 0 0.2rem 0.85rem;
  border-left: 2px solid var(--accent-bright);
}

.a2hs__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.85rem;
  margin-bottom: 0.6rem;
}

.a2hs__copy {
  flex: 1 1 auto;
}

.a2hs__title {
  display: block;
  font-size: 1.02rem;
  font-weight: 400;
  text-transform: lowercase;
  color: var(--text-primary);
}

.a2hs__desc {
  margin: 0.15rem 0 0;
  font-size: 0.82rem;
  color: var(--text-secondary);
  line-height: 1.4;
}

.a2hs__close {
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  margin: -0.25rem -0.35rem 0 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  transition: color 0.14s ease, background-color 0.14s ease;

  &:hover {
    color: var(--text-primary);
    background: var(--surface-1);
  }
}

.a2hs__android {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.a2hs__warn {
  margin: 0 0 0.55rem;
  font-size: 0.82rem;
  color: #f59e0b;
}

.a2hs__steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;

  li {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    font-size: 0.84rem;
    color: var(--text-body);
  }
}

.a2hs__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  color: var(--accent-bright);
  flex-shrink: 0;
}
</style>
