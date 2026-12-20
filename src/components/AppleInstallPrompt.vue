<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from '@/i18n'

const props = defineProps({
  // 'banner' -> iOS Safari'de alt kenardan açılan tek seferlik Zune şeridi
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

const DISMISS_KEY = 'medab_ios_a2hs_dismissed_v1'
const { t } = useI18n()

const isIos = ref(false)
const isStandalone = ref(false)
const isNonSafariIos = ref(false)
const dismissed = ref(false)

function detectPlatform() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return
  const ua = navigator.userAgent || ''
  const iosDevice =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone =
    window.navigator.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true

  // Chrome (CriOS), Firefox (FxiOS), Edge (EdgiOS) üzerinde iOS'ta Ana Ekrana Ekle menüsü sınırlıdır
  const nonSafari = iosDevice && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)

  isIos.value = iosDevice
  isStandalone.value = standalone
  isNonSafariIos.value = nonSafari

  try {
    dismissed.value = localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    dismissed.value = false
  }
}

const visible = computed(() => {
  if (!isIos.value || isStandalone.value) return false
  if (props.mode === 'banner' && dismissed.value) return false
  return true
})

function dismiss() {
  dismissed.value = true
  try {
    localStorage.setItem(DISMISS_KEY, '1')
  } catch {
    // ignore
  }
}

onMounted(detectPlatform)
</script>

<template>
  <section
    v-if="visible"
    class="ios-a2hs"
    :class="mode === 'banner' ? 'ios-a2hs--banner' : 'ios-a2hs--inline'"
    :aria-label="t('a2hs.title')"
  >
    <div class="ios-a2hs__head">
      <div>
        <strong class="ios-a2hs__title">{{ t('a2hs.title') }}</strong>
        <p class="ios-a2hs__desc">
          {{ staffHint ? t('a2hs.staffDesc') : t('a2hs.desc') }}
        </p>
      </div>
      <button
        v-if="mode === 'banner'"
        type="button"
        class="zune-action zune-action--muted"
        @click="dismiss"
      >
        {{ t('common.close') }}
      </button>
    </div>

    <p v-if="isNonSafariIos" class="ios-a2hs__warn">
      {{ t('a2hs.openInSafari') }}
    </p>

    <ol class="ios-a2hs__steps">
      <li>
        <span class="ios-a2hs__icon" aria-hidden="true">
          <!-- iOS Paylaş simgesi -->
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path d="M12 3v12M12 3l-4 4M12 3l4 4" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
            <path d="M5 12v8h14v-8" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
          </svg>
        </span>
        <span>{{ t('a2hs.step1') }}</span>
      </li>
      <li>
        <span class="ios-a2hs__icon" aria-hidden="true">
          <!-- Ana Ekrana Ekle (+) simgesi -->
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="18" height="18" stroke="currentColor" stroke-width="2" />
            <path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="square" />
          </svg>
        </span>
        <span>{{ t('a2hs.step2') }}</span>
      </li>
    </ol>
  </section>
</template>

<style scoped lang="scss">
.ios-a2hs--banner {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
  background: #000000;
  border-top: 2px solid var(--accent-bright);
  padding: 0.9rem 1.15rem calc(0.95rem + env(safe-area-inset-bottom, 0px));
}

.ios-a2hs--inline {
  padding: 0.2rem 0 0.2rem 0.85rem;
  border-left: 2px solid var(--accent-bright);
}

.ios-a2hs__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.85rem;
  margin-bottom: 0.55rem;
}

.ios-a2hs__title {
  display: block;
  font-size: 1.02rem;
  font-weight: 400;
  text-transform: lowercase;
  color: var(--text-primary);
}

.ios-a2hs__desc {
  margin: 0.15rem 0 0;
  font-size: 0.82rem;
  color: var(--text-secondary);
  line-height: 1.4;
}

.ios-a2hs__warn {
  margin: 0 0 0.55rem;
  font-size: 0.82rem;
  color: #f59e0b;
}

.ios-a2hs__steps {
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

.ios-a2hs__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  color: var(--accent-bright);
  flex-shrink: 0;
}
</style>
