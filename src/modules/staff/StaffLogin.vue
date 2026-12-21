<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/sessionStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'
import ZuneWatermark from '@/components/ZuneWatermark.vue'

const router = useRouter()
const session = useSessionStore()
const ui = useUiStore()
const { t } = useI18n()

function goToAttendee() {
  router.push('/')
}

const email = ref('')
const password = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const errorMessage = ref('')
const infoMessage = ref('')

async function handleSubmit() {
  errorMessage.value = ''
  infoMessage.value = ''
  try {
    await session.loginStaff(email.value, password.value)
    ui.showToast('görevli oturumu doğrulandı', 'success')
  } catch (err) {
    errorMessage.value = err?.message || 'giriş yapılamadı'
    ui.showToast(errorMessage.value, 'error')
  }
}

async function handleForgotPassword() {
  errorMessage.value = ''
  infoMessage.value = ''
  try {
    await session.sendPasswordReset(email.value)
    infoMessage.value = 'şifre sıfırlama bağlantısı e-posta adresinize gönderildi.'
    ui.showToast('sıfırlama e-postası gönderildi', 'success')
  } catch (err) {
    errorMessage.value = err?.message || 'sıfırlama bağlantısı gönderilemedi'
    ui.showToast(errorMessage.value, 'error')
  }
}

async function handleSaveNewPassword() {
  errorMessage.value = ''
  if (newPassword.value.length < 6) {
    errorMessage.value = 'yeni şifre en az 6 karakter olmalıdır.'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    errorMessage.value = 'girilen şifreler eşleşmiyor.'
    return
  }
  try {
    const res = await session.completePasswordRecovery(newPassword.value)
    newPassword.value = ''
    confirmPassword.value = ''
    if (res.isStaff) {
      ui.showToast('şifreniz güncellendi, görevli paneli açılıyor', 'success')
    } else {
      infoMessage.value = 'şifreniz güncellendi, şimdi giriş yapabilirsiniz.'
    }
  } catch (err) {
    errorMessage.value = err?.message || 'şifre güncellenemedi'
    ui.showToast(errorMessage.value, 'error')
  }
}
</script>

<template>
  <div class="staff-auth-page">
    <ZuneWatermark label="staff" :offset-index="0" />

    <main class="staff-auth">
      <!-- Şifre Sıfırlama Dönüş Ekranı (PASSWORD_RECOVERY) -->
      <section v-if="session.isPasswordRecovery" class="staff-auth__inner">
        <h1 class="staff-auth__title">{{ t('staff.newPassTitle') }}</h1>
        <div class="zune-accent-track" aria-hidden="true">
          <div class="zune-accent-bar" />
        </div>

        <p class="staff-auth__desc">
          {{ t('staff.newPassDesc') }}
        </p>

        <form class="staff-auth__form" @submit.prevent="handleSaveNewPassword">
          <div class="field">
            <label class="zune-label" for="staff-new-pass">{{ t('staff.newPass') }}</label>
            <input
              id="staff-new-pass"
              v-model="newPassword"
              class="zune-input"
              type="password"
              autocomplete="new-password"
              required
            />
          </div>

          <div class="field">
            <label class="zune-label" for="staff-confirm-pass">{{ t('staff.confirmPass') }}</label>
            <input
              id="staff-confirm-pass"
              v-model="confirmPassword"
              class="zune-input"
              type="password"
              autocomplete="new-password"
              required
            />
          </div>

          <p v-if="errorMessage" class="zune-note zune-note--error">
            {{ errorMessage }}
          </p>

          <div class="staff-auth__submit">
            <button
              type="submit"
              class="zune-btn zune-btn--primary"
              :disabled="session.authLoading"
            >
              {{ session.authLoading ? '...' : t('staff.updatePass') }}
            </button>
          </div>
        </form>
      </section>

      <!-- Standart Görevli Girişi -->
      <section v-else class="staff-auth__inner">
        <h1 class="staff-auth__title">{{ t('staff.loginTitle') }}</h1>
        <div class="zune-accent-track" aria-hidden="true">
          <div class="zune-accent-bar" />
        </div>

        <p class="staff-auth__desc">
          {{ t('staff.loginDesc') }}
        </p>

        <div v-if="!session.supabaseReady" class="zune-note zune-note--warn">
          <strong>supabase</strong>
          VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
        </div>

        <form class="staff-auth__form" @submit.prevent="handleSubmit">
          <div class="field">
            <label class="zune-label" for="staff-email">{{ t('staff.email') }}</label>
            <input
              id="staff-email"
              v-model="email"
              class="zune-input"
              type="email"
              autocomplete="username"
              placeholder="gorevli@imumedab.com"
              required
            />
          </div>

          <div class="field">
            <label class="zune-label" for="staff-password">{{ t('staff.password') }}</label>
            <input
              id="staff-password"
              v-model="password"
              class="zune-input"
              type="password"
              autocomplete="current-password"
              required
            />
          </div>

          <p v-if="errorMessage" class="zune-note zune-note--error">
            {{ errorMessage }}
          </p>
          <p v-if="infoMessage" class="zune-note zune-note--ok">
            {{ infoMessage }}
          </p>

          <div class="staff-auth__submit">
            <button
              type="submit"
              class="zune-btn zune-btn--primary"
              :disabled="session.authLoading || !session.supabaseReady"
            >
              {{ session.authLoading ? t('staff.verifying') : t('staff.signIn') }}
            </button>

            <button
              type="button"
              class="zune-action zune-action--muted"
              :disabled="session.authLoading || !session.supabaseReady"
              @click="handleForgotPassword"
            >
              {{ t('staff.forgot') }}
            </button>
          </div>
        </form>

        <div class="staff-auth__switch">
          <button
            type="button"
            class="zune-action zune-action--muted"
            @click="goToAttendee"
          >
            {{ t('staff.attendeeSignIn') }}
          </button>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped lang="scss">
.staff-auth-page {
  max-width: var(--content-max-width);
  margin: 0 auto;
  position: relative;
  z-index: 2;
}

.staff-auth {
  padding: 0.2rem 1.15rem 3rem;
}

.staff-auth__inner {
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 1.05rem;
}

.staff-auth__title {
  margin: 0;
  font-size: clamp(1.45rem, 5.2vw, 1.85rem);
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--text-primary);
}

.zune-accent-track {
  height: 3px;
  background: var(--hairline-soft);
  margin-top: -0.45rem;
}

.zune-accent-bar {
  width: 78px;
  height: 100%;
  background: var(--accent-gradient);
}

.staff-auth__desc {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text-body);
}

.staff-auth__form {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  margin-top: 0.25rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.staff-auth__submit {
  margin-top: 0.35rem;
  display: flex;
  align-items: center;
  gap: 1.25rem;
  flex-wrap: wrap;
}

.staff-auth__switch {
  margin-top: 1.25rem;
}
</style>
