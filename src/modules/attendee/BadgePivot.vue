<script setup>
import { ref, computed } from 'vue'
import { useSessionStore } from '@/stores/sessionStore'
import { useUiStore } from '@/stores/uiStore'
import QrMatrix from '@/components/QrMatrix.vue'

const session = useSessionStore()
const ui = useUiStore()

const brightMode = ref(false)
const showBindForm = ref(false)
const tokenInput = ref(session.attendeeToken || '')

const reg = computed(() => session.registration)

const formattedCheckinTime = computed(() => {
  if (!reg.value?.checked_in_at) return ''
  try {
    return new Date(reg.value.checked_in_at).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
})

async function handleBindToken() {
  try {
    await session.bindAttendeeToken(tokenInput.value)
    showBindForm.value = false
    ui.showToast('yaka kartı doğrulandı ve kaydedildi', 'success')
  } catch (err) {
    ui.showToast(err?.message || 'yaka kartı kodu doğrulanamadı', 'error')
  }
}

async function handleRefresh() {
  try {
    await session.refreshRegistration()
    ui.showToast('yaka kartı durumu güncellendi', 'info')
  } catch {
    ui.showToast('bağlantı yok, yerel kayıt gösteriliyor', 'warn')
  }
}
</script>

<template>
  <section class="badge-pivot">
    <template v-if="reg">
      <div class="badge-identity">
        <h2 class="badge-name">{{ reg.full_name }}</h2>
        <div class="badge-subrow">
          <span>{{ reg.group_label || 'medab katılımcısı' }}</span>
          <span
            class="zune-tag"
            :class="reg.checked_in_at ? 'zune-tag--ok' : 'zune-tag--live'"
          >
            <span v-if="!reg.checked_in_at" class="zune-live-sq" />
            {{ reg.checked_in_at ? `giriş onaylandı · ${formattedCheckinTime}` : 'kapı onayı bekliyor' }}
          </span>
        </div>
      </div>

      <div class="badge-specs">
        <div class="spec-item">
          <span class="zune-label">salon / koltuk</span>
          <span class="spec-val">{{ reg.seat_label || 'Ana Salon' }}</span>
        </div>
        <div class="spec-item">
          <span class="zune-label">giriş kodu</span>
          <span class="spec-val zune-num">{{ reg.checkin_token }}</span>
        </div>
      </div>

      <div class="badge-qr">
        <QrMatrix :value="reg.checkin_token" :size="224" label="Kapı giriş QR kodu" />
        <p class="badge-hint">
          etkinlik kapısında yaka kartınızı okutmak için bu qr kodu kullanın.
        </p>
      </div>

      <div class="badge-actions">
        <button type="button" class="zune-btn zune-btn--primary" @click="brightMode = true">
          parlak qr
        </button>
        <button
          type="button"
          class="zune-action"
          :disabled="session.loadingRegistration"
          @click="handleRefresh"
        >
          yenile
        </button>
        <button
          type="button"
          class="zune-action zune-action--muted"
          @click="showBindForm = !showBindForm"
        >
          {{ showBindForm ? 'vazgeç' : 'kod değiştir' }}
        </button>
      </div>

      <form v-if="showBindForm" class="bind-inline" @submit.prevent="handleBindToken">
        <label class="zune-label" for="badge-token-switch">farklı katılımcı kodu</label>
        <div class="bind-inline__row">
          <input
            id="badge-token-switch"
            v-model="tokenInput"
            class="zune-input zune-num"
            type="text"
            placeholder="MEDAB-CHK-1001"
          />
          <button type="submit" class="zune-btn zune-btn--primary zune-btn--sm">kaydet</button>
        </div>
      </form>
    </template>

    <div v-else class="badge-empty">
      <h2 class="zune-heading">yaka kartınızı bağlayın</h2>
      <p class="badge-empty__desc">
        Kayıt onayında size verilen katılımcı kodunu girin. Yaka kartınız, yemek kuponunuz ve etkinlik araçlarınız bu cihazda hazırlanır.
      </p>
      <form class="bind-form" @submit.prevent="handleBindToken">
        <input
          v-model="tokenInput"
          class="zune-input zune-num"
          type="text"
          placeholder="Katılımcı kodu (ör. MEDAB-CHK-1001)"
          autocomplete="off"
        />
        <div>
          <button
            type="submit"
            class="zune-btn zune-btn--primary"
            :disabled="session.loadingRegistration"
          >
            {{ session.loadingRegistration ? 'kontrol ediliyor...' : 'devam et' }}
          </button>
        </div>
      </form>
    </div>

    <!-- Parlak QR Tam Ekran Katmanı -->
    <div
      v-if="brightMode && reg"
      class="bright-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Parlak QR Modu"
      @click="brightMode = false"
    >
      <div class="bright-overlay__card" @click.stop>
        <div class="bright-overlay__title">{{ reg.full_name }}</div>
        <div class="bright-overlay__sub">{{ reg.seat_label || 'Ana Salon' }} · kapı girişi</div>
        <QrMatrix :value="reg.checkin_token" :size="272" :bright="true" label="Parlak giriş QR" />
        <div class="bright-overlay__code zune-num">{{ reg.checkin_token }}</div>
        <button type="button" class="bright-overlay__close" @click="brightMode = false">
          kapat
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.badge-pivot {
  display: flex;
  flex-direction: column;
  gap: 1.4rem;
}

.badge-name {
  margin: 0 0 0.25rem;
  font-size: 1.85rem;
  font-weight: 300;
  line-height: 1.15;
  color: var(--text-primary);
}

.badge-subrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  font-size: 0.92rem;
  color: var(--text-body);
}

.badge-specs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.25rem;
  padding: 0.95rem 0;
  border-top: 1px solid var(--hairline-soft);
  border-bottom: 1px solid var(--hairline-soft);
}

.spec-item {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.spec-val {
  font-size: 1.15rem;
  font-weight: 300;
  color: var(--text-primary);
}

.badge-qr {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}

.badge-hint {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-secondary);
}

.badge-actions {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  flex-wrap: wrap;
}

.bind-inline {
  padding-top: 0.85rem;
  border-top: 1px solid var(--hairline-soft);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.bind-inline__row {
  display: flex;
  gap: 0.75rem;
  align-items: flex-end;
}

.badge-empty {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.badge-empty__desc {
  margin: 0;
  color: var(--text-body);
  font-size: 0.92rem;
  max-width: 480px;
}

.bind-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 420px;
}

.bright-overlay {
  position: fixed;
  inset: 0;
  z-index: 95;
  background: #ffffff;
  color: #000000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
}

.bright-overlay__card {
  width: min(92vw, 340px);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.75rem;
}

.bright-overlay__title {
  font-size: 1.5rem;
  font-weight: 300;
  color: #000000;
}

.bright-overlay__sub {
  font-size: 0.9rem;
  color: #334155;
}

.bright-overlay__code {
  font-size: 0.95rem;
  color: #000000;
}

.bright-overlay__close {
  margin-top: 0.5rem;
  padding: 0.6rem 2rem;
  background: #000000;
  color: #ffffff;
  font-size: 0.9rem;
  text-transform: lowercase;
}
</style>
