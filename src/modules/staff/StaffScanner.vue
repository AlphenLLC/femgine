<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'
import { fetchRegistrationByToken, verifyQrCheckin, claimMealCoupon } from '@/services/qrService'
import { useProgramStore } from '@/stores/programStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const AUTO_APPROVE_KEY = 'medab_staff_qr_auto_approve_v1'

const program = useProgramStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()
const { t } = useI18n()

const mealEnabled = computed(() => program.isModuleEnabled('yemek'))
const scanMode = ref('checkin') // 'checkin' | 'meal'

watch(mealEnabled, (enabled) => {
  if (!enabled && scanMode.value === 'meal') {
    scanMode.value = 'checkin'
  }
})
const autoApprove = ref(
  typeof localStorage !== 'undefined' && localStorage.getItem(AUTO_APPROVE_KEY) === 'true'
)
const manualCode = ref('')
const processing = ref(false)
const lastResult = ref(null)
const pendingConfirm = ref(null) // { token, mode, registration }

const cameraActive = ref(false)
const cameraMessage = ref('')
const videoRef = ref(null)
let mediaStream = null
let scanRaf = null
let lastDetectedCode = ''
let lastDetectedAt = 0

watch(autoApprove, (val) => {
  try {
    localStorage.setItem(AUTO_APPROVE_KEY, String(val))
  } catch {
    // ignore
  }
})

function formatShortTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}

async function executeApproval(token, mode) {
  processing.value = true
  lastResult.value = null

  if (!queue.isOnline) {
    const type = mode === 'checkin' ? 'qr_checkin' : 'meal_claim'
    queue.enqueue(type, `${mode === 'checkin' ? 'Giriş' : 'Yemek'}: ${token}`, { token })
    lastResult.value = {
      ok: true,
      status: 'queued',
      message: 'çevrimdışı mod: kod kuyruğa alındı, bağlantı gelince işlenecek',
      token
    }
    pendingConfirm.value = null
    manualCode.value = ''
    processing.value = false
    ui.showToast('çevrimdışı tarama kuyruğa eklendi', 'warn')
    return
  }

  try {
    const res =
      mode === 'checkin'
        ? await verifyQrCheckin(token)
        : await claimMealCoupon(token)

    lastResult.value = { ...res, token }
    pendingConfirm.value = null
    manualCode.value = ''
    ui.showToast(res?.message || 'işlem tamamlandı', res?.ok ? 'success' : 'warn')
  } catch (err) {
    lastResult.value = {
      ok: false,
      status: 'error',
      message: err?.message || 'qr doğrulanırken sunucu hatası oluştu',
      token
    }
    pendingConfirm.value = null
    ui.showToast(lastResult.value.message, 'error')
  } finally {
    processing.value = false
  }
}

async function processCode(rawCode) {
  const token = String(rawCode || '').trim()
  if (!token || processing.value || pendingConfirm.value) return

  // Otomatik onay açıksa veya çevrimdışıysa doğrudan onayla
  if (autoApprove.value || !queue.isOnline) {
    await executeApproval(token, scanMode.value)
    return
  }

  // Onay ekranı modu: önce katılımcıyı salt-okunur sorgula ve Zune doğrulama ekranını aç
  processing.value = true
  lastResult.value = null

  try {
    const reg = await fetchRegistrationByToken(token)
    if (!reg) {
      lastResult.value = {
        ok: false,
        status: 'not_found',
        message: scanMode.value === 'checkin' ? 'yaka kartı kaydı bulunamadı' : 'yemek kuponu bulunamadı',
        token
      }
      ui.showToast(lastResult.value.message, 'error')
      return
    }

    // Yanlış modda okutulan kod kontrolü
    if (scanMode.value === 'checkin' && reg.checkin_token !== token) {
      lastResult.value = {
        ok: false,
        status: 'wrong_mode',
        message: 'bu bir yemek kuponu kodu — yemek moduna geçin',
        token,
        registration: reg
      }
      ui.showToast(lastResult.value.message, 'warn')
      return
    }
    if (scanMode.value === 'meal' && reg.meal_token !== token) {
      lastResult.value = {
        ok: false,
        status: 'wrong_mode',
        message: 'bu bir kapı yaka kartı kodu — kapı yoklama moduna geçin',
        token,
        registration: reg
      }
      ui.showToast(lastResult.value.message, 'warn')
      return
    }

    // Daha önce kullanılmış mı kontrolü
    if (scanMode.value === 'checkin' && reg.checked_in_at) {
      lastResult.value = {
        ok: false,
        status: 'already_used',
        message: `bu yaka kartı ile daha önce giriş yapılmış (${formatShortTime(reg.checked_in_at)})`,
        token,
        registration: reg
      }
      ui.showToast(lastResult.value.message, 'warn')
      return
    }
    if (scanMode.value === 'meal' && reg.meal_claimed_at) {
      lastResult.value = {
        ok: false,
        status: 'already_used',
        message: `bu yemek kuponu daha önce kullanılmış (${formatShortTime(reg.meal_claimed_at)})`,
        token,
        registration: reg
      }
      ui.showToast(lastResult.value.message, 'warn')
      return
    }

    // Zune kişi doğrulama ekranını aç
    pendingConfirm.value = {
      token,
      mode: scanMode.value,
      registration: reg
    }
    manualCode.value = ''
  } catch (err) {
    lastResult.value = {
      ok: false,
      status: 'error',
      message: err?.message || 'katılımcı bilgisi alınamadı',
      token
    }
    ui.showToast(lastResult.value.message, 'error')
  } finally {
    processing.value = false
  }
}

function cancelConfirm() {
  pendingConfirm.value = null
}

async function confirmPending() {
  if (!pendingConfirm.value) return
  const { token, mode } = pendingConfirm.value
  await executeApproval(token, mode)
}

async function startCamera() {
  cameraMessage.value = ''
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraMessage.value = 'bu tarayıcı kamera erişimini desteklemiyor, manuel kod girişini kullanın.'
    return
  }

  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false
    })
    cameraActive.value = true

    await new Promise((r) => setTimeout(r, 60))
    if (videoRef.value) {
      videoRef.value.srcObject = mediaStream
      await videoRef.value.play()
    }

    if ('BarcodeDetector' in window) {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      const loop = async () => {
        if (!cameraActive.value || !videoRef.value) return
        if (!pendingConfirm.value && !processing.value) {
          try {
            const codes = await detector.detect(videoRef.value)
            if (codes.length > 0) {
              const val = codes[0].rawValue
              const now = Date.now()
              if (val && (val !== lastDetectedCode || now - lastDetectedAt > 3500)) {
                lastDetectedCode = val
                lastDetectedAt = now
                await processCode(val)
              }
            }
          } catch {
            // frame decode error ignored
          }
        }
        scanRaf = requestAnimationFrame(loop)
      }
      scanRaf = requestAnimationFrame(loop)
    } else {
      cameraMessage.value =
        'Kamera açık, ancak bu tarayıcı yerleşik QR okuyucuyu desteklemiyor. Kodu alttaki kutuya yazabilir veya harici barkod okuyucu kullanabilirsiniz.'
    }
  } catch {
    cameraMessage.value = 'Kamera açılamadı. Tarayıcı kamera iznini kontrol edin ya da kodu alttaki kutuya yazın.'
    stopCamera()
  }
}

function stopCamera() {
  cameraActive.value = false
  if (scanRaf) {
    cancelAnimationFrame(scanRaf)
    scanRaf = null
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop())
    mediaStream = null
  }
}

onUnmounted(stopCamera)
</script>

<template>
  <section class="staff-scanner">
    <div v-if="mealEnabled" class="scanner-modes">
      <button
        type="button"
        class="mode-tile"
        :class="{ 'is-active': scanMode === 'checkin' }"
        @click="scanMode = 'checkin'; lastResult = null"
      >
        <strong>{{ t('staff.scanCheckin') }}</strong>
        <span>{{ t('staff.scanCheckinSub') }}</span>
      </button>
      <button
        type="button"
        class="mode-tile"
        :class="{ 'is-active': scanMode === 'meal' }"
        @click="scanMode = 'meal'; lastResult = null"
      >
        <strong>{{ t('staff.scanMeal') }}</strong>
        <span>{{ t('staff.scanMealSub') }}</span>
      </button>
    </div>

    <div class="scanner-controls">
      <button
        type="button"
        class="zune-btn"
        :class="cameraActive ? 'zune-btn--danger' : 'zune-btn--primary'"
        @click="cameraActive ? stopCamera() : startCamera()"
      >
        {{ cameraActive ? t('staff.stopCam') : t('staff.startCam') }}
      </button>
    </div>

    <div v-if="cameraActive" class="camera-viewport">
      <video ref="videoRef" playsinline muted class="camera-video" />
      <div class="camera-reticle" aria-hidden="true" />
    </div>

    <p v-if="cameraMessage" class="zune-note zune-note--warn">{{ cameraMessage }}</p>

    <form class="manual-form" @submit.prevent="processCode(manualCode)">
      <input
        v-model="manualCode"
        class="zune-input zune-num"
        type="text"
        :placeholder="scanMode === 'checkin' ? t('staff.scanPlaceholderCheckin') : t('staff.scanPlaceholderMeal')"
        autocomplete="off"
      />
      <button
        type="submit"
        class="zune-btn zune-btn--primary"
        :disabled="processing || !manualCode.trim()"
      >
        {{ processing ? '...' : autoApprove ? t('staff.approve') : t('staff.lookup') }}
      </button>
    </form>

    <div
      v-if="lastResult"
      class="zune-note result-line"
      :class="lastResult.ok ? 'zune-note--ok' : 'zune-note--error'"
    >
      <div class="result-line__meta">
        <span class="zune-tag" :class="lastResult.ok ? 'zune-tag--ok' : 'zune-tag--error'">
          {{ lastResult.ok ? 'onaylandı' : 'reddedildi' }}
        </span>
        <span class="zune-label zune-num">{{ lastResult.token }}</span>
      </div>
      <strong>{{ lastResult.message }}</strong>
      <div v-if="lastResult.registration" class="result-line__reg">
        {{ lastResult.registration.full_name }} · {{ lastResult.registration.group_label || 'Katılımcı' }}
      </div>
    </div>

    <!-- İkincil ayar: Otomatik Onay vs Kişi Doğrulama Ekranı -->
    <div class="zune-rule" />
    <button
      type="button"
      class="auto-row"
      @click="autoApprove = !autoApprove"
    >
      <span>
        <strong>{{ t('staff.autoApprove') }}</strong>
        <small>
          {{ autoApprove ? t('staff.autoApproveOn') : t('staff.autoApproveOff') }}
        </small>
      </span>
      <span class="zune-switch" :class="{ 'is-on': autoApprove }">
        <span class="zune-switch__thumb" />
      </span>
    </button>

    <!-- ZUNE HD KİŞİ DOĞRULAMA & ONAY EKRANI -->
    <transition :name="ui.enableAnimations ? 'metro-swivel' : ''">
      <div
        v-if="pendingConfirm"
        class="zune-confirm-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Katılımcı onay ekranı"
      >
        <div class="zune-confirm">
          <div class="zune-confirm__panorama" aria-hidden="true">
            {{ pendingConfirm.mode === 'checkin' ? 'giriş onayı' : 'yemek onayı' }}
          </div>

          <div class="zune-confirm__content metro-menu-feather">
            <div class="zune-confirm__kicker">
              <span class="zune-live-sq" />
              <span>{{ pendingConfirm.mode === 'checkin' ? 'kapı girişi doğrulama' : 'yemek kuponu doğrulama' }}</span>
            </div>

            <h2 class="zune-confirm__name">{{ pendingConfirm.registration.full_name }}</h2>
            <p class="zune-confirm__group">
              {{ pendingConfirm.registration.group_label || 'MedAB Katılımcısı' }}
            </p>

            <div class="zune-confirm__specs">
              <div>
                <span class="zune-label">{{ t('badge.seatLabel') }}</span>
                <strong class="zune-confirm__val">{{ pendingConfirm.registration.seat_label || t('badge.freeSeating') }}</strong>
              </div>
              <div>
                <span class="zune-label">okutulan kod</span>
                <strong class="zune-confirm__val zune-num">{{ pendingConfirm.token }}</strong>
              </div>
            </div>

            <p class="zune-confirm__question">
              {{ pendingConfirm.mode === 'checkin'
                ? t('staff.confirmCheckinQ')
                : t('staff.confirmMealQ') }}
            </p>

            <div class="zune-confirm__actions">
              <button
                type="button"
                class="zune-btn zune-btn--primary zune-confirm__yes"
                :disabled="processing"
                @click="confirmPending"
              >
                {{ processing ? '...' : t('staff.confirmYes') }}
              </button>
              <button
                type="button"
                class="zune-btn zune-confirm__no"
                :disabled="processing"
                @click="cancelConfirm"
              >
                {{ t('staff.confirmCancel') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </transition>
  </section>
</template>

<style scoped lang="scss">
.staff-scanner {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  max-width: 680px;
}

.scanner-modes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}

.mode-tile {
  padding: 0.9rem 1rem;
  background: var(--surface-1);
  text-align: left;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  transition: background-color 0.14s ease;

  strong {
    font-size: 1.1rem;
    font-weight: 300;
    text-transform: lowercase;
    color: var(--text-primary);
  }

  span {
    font-size: 0.8rem;
    color: var(--text-secondary);
  }

  &:hover {
    background: var(--surface-2);
  }

  &.is-active {
    background: var(--accent);

    span {
      color: rgba(255, 255, 255, 0.82);
    }
  }
}

.auto-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.5rem 0 0.75rem;
  text-align: left;
  border-bottom: 1px solid var(--hairline-soft);

  strong {
    display: block;
    font-size: 1rem;
    font-weight: 300;
    color: var(--text-primary);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }
}

.zune-switch {
  flex-shrink: 0;
  width: 44px;
  height: 20px;
  border: 1.5px solid var(--text-secondary);
  padding: 2px;
  display: flex;
  align-items: center;
  transition: border-color 0.16s ease, background-color 0.16s ease;

  &.is-on {
    border-color: var(--accent-bright);
    background: var(--accent);
    justify-content: flex-end;
  }
}

.zune-switch__thumb {
  width: 12px;
  height: 12px;
  background: #ffffff;
}

.camera-viewport {
  position: relative;
  width: 100%;
  max-height: 320px;
  background: #000000;
  border: 1px solid var(--hairline);
  overflow: hidden;
}

.camera-video {
  width: 100%;
  height: 280px;
  object-fit: cover;
  display: block;
}

.camera-reticle {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 170px;
  height: 170px;
  transform: translate(-50%, -50%);
  border: 2px solid var(--accent-bright);
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.45);
}

.manual-form {
  display: flex;
  align-items: flex-end;
  gap: 0.85rem;

  @media (max-width: 520px) {
    flex-direction: column;
    align-items: stretch;
  }
}

.result-line {
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
}

.result-line__meta {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  margin-bottom: 0.25rem;
}

.result-line__reg {
  margin-top: 0.2rem;
  color: var(--text-body);
}

// ============================================================================
// Zune HD Kişi Doğrulama & Onay Katmanı
// ============================================================================
.zune-confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 95;
  background:
    radial-gradient(560px circle at 20% 24%, var(--accent-glow), transparent 64%),
    #000000;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.zune-confirm {
  width: 100%;
  max-width: var(--content-max-width);
  height: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding-top: calc(var(--status-bar-height) + 0.5rem);
  padding-bottom: 2.2rem;
}

.zune-confirm__panorama {
  font-family: 'Segoe UI', 'Selawik', 'Open Sans', sans-serif;
  font-weight: 300;
  font-size: clamp(4.2rem, 21vw, 7rem);
  line-height: 0.84;
  letter-spacing: -0.045em;
  color: var(--panorama-color);
  white-space: nowrap;
  margin-left: -0.05em;
  pointer-events: none;
  user-select: none;
}

.zune-confirm__content {
  padding: 0 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.zune-confirm__kicker {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.86rem;
  color: var(--accent-bright);
  text-transform: lowercase;
}

.zune-confirm__name {
  margin: 0;
  font-size: clamp(2.4rem, 11vw, 3.6rem);
  font-weight: 300;
  line-height: 1.05;
  letter-spacing: -0.03em;
  color: #ffffff;
}

.zune-confirm__group {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 300;
  color: var(--text-body);
}

.zune-confirm__specs {
  margin-top: 0.75rem;
  padding: 1rem 0;
  border-top: 1px solid var(--hairline-soft);
  border-bottom: 1px solid var(--hairline-soft);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.zune-confirm__val {
  display: block;
  margin-top: 0.15rem;
  font-size: 1.15rem;
  font-weight: 300;
  color: #ffffff;
}

.zune-confirm__question {
  margin: 0.75rem 0 0.5rem;
  font-size: 1.12rem;
  font-weight: 300;
  color: #ffffff;
}

.zune-confirm__actions {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 0.65rem;
}

.zune-confirm__yes,
.zune-confirm__no {
  min-height: 48px;
  font-size: 1rem;
}

.zune-confirm-anim-enter-active,
.zune-confirm-anim-leave-active {
  transition: opacity 0.2s ease, transform 0.28s var(--ease-zune);
}

.zune-confirm-anim-enter-from {
  opacity: 0;
  transform: translate3d(32px, 0, 0);
}

.zune-confirm-anim-leave-to {
  opacity: 0;
  transform: translate3d(-24px, 0, 0);
}
</style>
