<script setup>
import { ref, computed } from 'vue'
import { useSessionStore } from '@/stores/sessionStore'
import { useUiStore } from '@/stores/uiStore'
import QrMatrix from '@/components/QrMatrix.vue'

const session = useSessionStore()
const ui = useUiStore()

const brightMode = ref(false)
const reg = computed(() => session.registration)
const isClaimed = computed(() => Boolean(reg.value?.meal_claimed_at))

const claimedTime = computed(() => {
  if (!reg.value?.meal_claimed_at) return ''
  try {
    return new Date(reg.value.meal_claimed_at).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
})

async function refreshCoupon() {
  try {
    await session.refreshRegistration()
    ui.showToast('kupon durumu güncellendi', 'info')
  } catch {
    ui.showToast('bağlantı yok, yerel kayıt gösteriliyor', 'warn')
  }
}
</script>

<template>
  <section class="meal-pivot">
    <template v-if="reg">
      <div class="meal-head">
        <h2 class="zune-heading">öğle yemeği</h2>
        <span
          class="zune-tag"
          :class="isClaimed ? 'zune-tag--warn' : 'zune-tag--ok'"
        >
          {{ isClaimed ? `kullanıldı · ${claimedTime}` : 'tek kullanımlık · hazır' }}
        </span>
      </div>

      <div class="meal-qr-wrap" :class="{ 'is-claimed': isClaimed }">
        <QrMatrix :value="reg.meal_token" :size="214" label="Yemek kuponu QR kodu" />
        <div v-if="isClaimed" class="meal-stamp">teslim alındı</div>
      </div>

      <div class="meal-code zune-num">{{ reg.meal_token }}</div>

      <div class="meal-actions">
        <button
          type="button"
          class="zune-btn zune-btn--primary"
          :disabled="isClaimed"
          @click="brightMode = true"
        >
          parlak qr
        </button>
        <button type="button" class="zune-action" @click="refreshCoupon">
          yenile
        </button>
      </div>
    </template>

    <div v-else class="zune-empty">
      <strong>yaka kartınız henüz bağlı değil</strong>
      Yemek kuponunuzu görebilmek için önce katılımcı kodunuzla giriş yapmanız gerekiyor.
      <div style="margin-top: 0.9rem;">
        <button
          type="button"
          class="zune-btn zune-btn--primary"
          @click="ui.setActivePivot('yaka-karti')"
        >
          giriş ekranına git
        </button>
      </div>
    </div>

    <div class="zune-rule" />

    <dl class="meal-details">
      <div>
        <dt class="zune-label">servis saati</dt>
        <dd class="zune-num">12:00 – 13:15</dd>
      </div>
      <div>
        <dt class="zune-label">dağıtım noktası</dt>
        <dd>Zemin Kat Yemekhane</dd>
      </div>
      <div>
        <dt class="zune-label">kullanım</dt>
        <dd>bu QR kodunu okutarak yemekhaneye giriş yapabilirsiniz.</dd>
      </div>
    </dl>

    <div
      v-if="brightMode && reg && !isClaimed"
      class="bright-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Parlak Yemek Kuponu"
      @click="brightMode = false"
    >
      <div class="bright-overlay__card" @click.stop>
        <div class="bright-overlay__title">yemek kuponu</div>
        <div class="bright-overlay__sub">{{ reg.full_name }}</div>
        <QrMatrix :value="reg.meal_token" :size="264" :bright="true" label="Parlak yemek QR" />
        <div class="bright-overlay__code zune-num">{{ reg.meal_token }}</div>
        <button type="button" class="bright-overlay__close" @click="brightMode = false">
          kapat
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.meal-pivot {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.meal-head {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.meal-qr-wrap {
  position: relative;
  display: inline-flex;
  align-self: flex-start;

  &.is-claimed {
    opacity: 0.32;
    filter: grayscale(1);
  }
}

.meal-stamp {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.72);
  color: #ffffff;
  font-size: 1.15rem;
  font-weight: 300;
  text-transform: lowercase;
}

.meal-code {
  font-size: 0.94rem;
  color: var(--text-secondary);
}

.meal-actions {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  flex-wrap: wrap;
}

.meal-details {
  margin: 0;
  display: grid;
  gap: 0.9rem;

  dd {
    margin: 0.15rem 0 0;
    font-size: 0.95rem;
    color: var(--text-body);
  }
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
  gap: 0.75rem;
}

.bright-overlay__title {
  font-size: 1.5rem;
  font-weight: 300;
}

.bright-overlay__sub {
  font-size: 0.92rem;
  color: #334155;
}

.bright-overlay__close {
  margin-top: 0.5rem;
  padding: 0.6rem 2rem;
  background: #000000;
  color: #ffffff;
  text-transform: lowercase;
}
</style>
