<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useUiStore } from '@/stores/uiStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useI18n } from '@/i18n'
import { navigateToStaff } from '@/config/domains'
import AppleInstallPrompt from '@/components/AppleInstallPrompt.vue'

const router = useRouter()
const ui = useUiStore()
const queue = useOfflineQueueStore()
const session = useSessionStore()
const { t, locale, setLocale } = useI18n()

const FEMGINE_VERSION = 'v0.13-beta'
const ADN_VERSION = 'v0.14-beta'

function goToStaffLogin() {
  navigateToStaff(router)
}

const PALETTES = computed(() => [
  { key: 'crimson', label: t('settings.palCrimson'), desc: t('settings.palCrimsonDesc'), swatch: '#e51400' },
  { key: 'medab', label: t('settings.palMedab'), desc: t('settings.palMedabDesc'), swatch: '#1d6fe8' },
  { key: 'cyan', label: t('settings.palCyan'), desc: t('settings.palCyanDesc'), swatch: '#38bdf8' },
  { key: 'contrast', label: t('settings.palContrast'), desc: t('settings.palContrastDesc'), swatch: '#bae6fd' }
])

async function handleSyncNow() {
  if (!queue.isOnline) {
    ui.showToast(t('toast.offlineWait'), 'warn')
    return
  }
  const res = await queue.syncQueue()
  if (res.synced > 0) {
    ui.showToast(t('toast.synced', { n: res.synced }), 'success')
  } else if (res.failed > 0) {
    ui.showToast(
      locale.value === 'en'
        ? `${res.failed} actions could not be sent and remain queued.`
        : `${res.failed} işlem gönderilemedi, kuyrukta bekliyor`,
      'warn'
    )
  } else {
    ui.showToast(t('settings.queueEmptyTitle'), 'info')
  }
}

function handleClearQueue() {
  queue.clearQueue()
  ui.showToast(
    locale.value === 'en' ? 'offline queue cleared' : 'çevrimdışı kuyruk temizlendi',
    'info'
  )
}

function handleResetBadge() {
  session.clearAttendeeSession()
  ui.showToast(
    locale.value === 'en' ? 'badge disconnected from this device' : 'yaka kartı bağlantısı sıfırlandı',
    'info'
  )
}
</script>

<template>
  <section class="settings-pivot">
    <!-- Dil / Language -->
    <div class="metro-section">
      <h3 class="zune-subhead">{{ t('settings.language') }}</h3>
      <div class="zune-tabs metro-lang-tabs">
        <button
          type="button"
          class="metro-choice"
          :class="{ 'is-active': locale === 'tr' }"
          @click="setLocale('tr')"
        >
          türkçe
        </button>
        <button
          type="button"
          class="metro-choice"
          :class="{ 'is-active': locale === 'en' }"
          @click="setLocale('en')"
        >
          english
        </button>
      </div>
    </div>

    <!-- Görünüm ve Palet -->
    <div class="metro-section">
      <h3 class="zune-subhead">{{ t('settings.appearance') }}</h3>

      <div class="palette-list">
        <button
          v-for="p in PALETTES"
          :key="p.key"
          type="button"
          class="palette-row"
          :class="{ 'is-active': ui.palette === p.key }"
          @click="ui.setPalette(p.key)"
        >
          <span class="palette-bar" :style="{ background: p.swatch }" />
          <span class="palette-text">
            <strong>{{ p.label }}</strong>
            <small>{{ p.desc }}</small>
          </span>
        </button>
      </div>

      <div class="toggle-list">
        <button type="button" class="toggle-item" @click="ui.toggleWatermark()">
          <span>
            <strong>{{ t('settings.parallaxTitle') }}</strong>
            <small>{{ t('settings.parallaxDesc') }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.showWatermark }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button type="button" class="toggle-item" @click="ui.toggleGlow()">
          <span>
            <strong>{{ t('settings.glowTitle') }}</strong>
            <small>{{ t('settings.glowDesc') }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.enableGlow }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button type="button" class="toggle-item" @click="ui.toggleAnimations()">
          <span>
            <strong>{{ t('settings.animTitle') }}</strong>
            <small>{{ t('settings.animDesc') }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': ui.enableAnimations }">
            <span class="zune-switch__thumb" />
          </span>
        </button>
      </div>
    </div>

    <!-- Çevrimdışı Kuyruk -->
    <div class="metro-section">
      <div class="group-head">
        <div>
          <h3 class="zune-subhead">{{ t('settings.queueTitle') }}</h3>
          <p class="group-desc zune-num">
            {{ t('settings.queueStatus') }}:
            <span :class="queue.isOnline ? 'zune-tag--ok' : 'zune-tag--warn'">
              {{ queue.isOnline ? t('common.online') : t('common.offline') }}
            </span>
            · {{ t('settings.queuePending') }}: {{ queue.pendingCount }}
          </p>
        </div>

        <button
          v-if="queue.pendingCount > 0"
          type="button"
          class="zune-action"
          :disabled="queue.isSyncing"
          @click="handleSyncNow"
        >
          {{ queue.isSyncing ? t('common.sending') : t('settings.syncNow') }}
        </button>
      </div>

      <div v-if="queue.items.length === 0" class="metro-empty">
        <strong>{{ t('settings.queueEmptyTitle') }}</strong>
        <p>{{ t('settings.queueEmptyDesc') }}</p>
      </div>

      <div v-else class="queue-list">
        <div v-for="item in queue.items" :key="item.id" class="queue-row">
          <div>
            <div class="queue-row__label">{{ item.label }}</div>
            <div class="zune-label">{{ item.lastError || t('settings.waitingConn') }}</div>
          </div>
          <button
            type="button"
            class="zune-action zune-action--muted"
            @click="queue.removeItem(item.id)"
          >
            {{ t('common.delete') }}
          </button>
        </div>

        <div class="queue-clear">
          <button type="button" class="zune-action zune-action--danger" @click="handleClearQueue">
            {{ t('settings.clearQueue') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Cihaz Oturumu — Saf Metro UI tipografik liste (çizgi yok, ok yok, kutu yok) -->
    <div class="metro-section">
      <h3 class="zune-subhead">{{ t('settings.deviceTitle') }}</h3>

      <div class="metro-nav-list">
        <button type="button" class="metro-nav-item" @click="ui.openTutorial()">
          <strong>{{ t('settings.openTutorial') }}</strong>
        </button>

        <button type="button" class="metro-nav-item" @click="goToStaffLogin">
          <strong>{{ t('settings.staffSignIn') }}</strong>
        </button>

        <button type="button" class="metro-nav-item" @click="handleResetBadge">
          <strong>{{ t('settings.unlinkBadge') }}</strong>
          <small class="zune-num">
            {{ t('settings.activeCode') }}: {{ session.attendeeToken || t('settings.notBound') }}
          </small>
        </button>
      </div>
    </div>

    <AppleInstallPrompt mode="inline" />

    <!-- Uygulama Hakkında — Windows Phone "About" tipografi düzeni -->
    <footer class="metro-section metro-about">
      <h3 class="zune-subhead">{{ t('settings.aboutTitle') }}</h3>

      <div class="metro-about__grid">
        <div class="metro-about__item">
          <span>{{ t('settings.aboutFrontend') }}</span>
          <strong class="zune-num">{{ FEMGINE_VERSION }}</strong>
        </div>
        <div class="metro-about__item">
          <span>{{ t('settings.aboutBackend') }}</span>
          <strong class="zune-num">{{ ADN_VERSION }}</strong>
        </div>
        <div class="metro-about__item">
          <span>{{ t('settings.aboutLicenseLabel') }}</span>
          <strong class="metro-about__license">{{ t('settings.aboutLicenseVal') }}</strong>
        </div>
      </div>

      <p class="metro-about__copy">{{ t('settings.aboutCopyright') }}</p>
      <p class="metro-about__contact">
        {{ t('settings.aboutContactPrefix') }}<a href="mailto:alphen@imumedab.com" class="metro-about__mail">alphen@imumedab.com</a>{{ t('settings.aboutContactSuffix') }}
      </p>
    </footer>
  </section>
</template>

<style scoped lang="scss">
// Saf Metro UI: çizgi/kutu yerine cömert dikey boşluk ve Segoe UI Light tipografi hiyerarşisi
.settings-pivot {
  display: flex;
  flex-direction: column;
  gap: 2.35rem;
  padding-bottom: 1.5rem;
}

.metro-section {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.metro-lang-tabs {
  gap: 1.5rem;
}

.metro-choice {
  font-size: 1.38rem;
  font-weight: 300;
  text-transform: lowercase;
  color: var(--text-dim);
  transition: color 0.14s var(--ease-metro-in);

  &:hover {
    color: var(--text-body);
  }

  &.is-active {
    color: var(--text-primary);
  }
}

.palette-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.palette-row {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.45rem 0;
  text-align: left;

  strong {
    display: block;
    font-size: 1.04rem;
    font-weight: 300;
    color: var(--text-body);
    transition: color 0.14s var(--ease-metro-in);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }

  &.is-active strong,
  &:hover strong {
    color: var(--text-primary);
  }

  &.is-active .palette-bar {
    width: 10px;
  }
}

.palette-bar {
  width: 4px;
  height: 32px;
  flex-shrink: 0;
  transition: width 0.16s var(--ease-metro-in);
}

.toggle-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-top: 0.4rem;
}

.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.42rem 0;
  text-align: left;

  strong {
    display: block;
    font-size: 1.04rem;
    font-weight: 300;
    color: var(--text-primary);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }
}

// Metro / Zune düz 0px anahtar
.zune-switch {
  flex-shrink: 0;
  width: 44px;
  height: 20px;
  border: 1.5px solid var(--text-secondary);
  padding: 2px;
  display: flex;
  align-items: center;
  transition: border-color 0.16s var(--ease-metro-in), background-color 0.16s var(--ease-metro-in);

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

.group-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.group-desc {
  margin: 0.25rem 0 0;
  font-size: 0.88rem;
  color: var(--text-body);
}

.metro-empty {
  strong {
    display: block;
    font-size: 1.08rem;
    font-weight: 300;
    text-transform: lowercase;
    color: var(--text-body);
    margin-bottom: 0.2rem;
  }

  p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.48;
    color: var(--text-secondary);
  }
}

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.queue-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  padding: 0.35rem 0;
}

.queue-row__label {
  font-size: 1rem;
  font-weight: 300;
  color: var(--text-primary);
}

.queue-clear {
  margin-top: 0.35rem;
}

// Windows Phone Settings saf tipografik aksiyon listesi (kutusuz, çizgisiz, sakin gri ton)
.metro-nav-list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.72rem;
}

.metro-nav-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.1rem;
  text-align: left;
  transition: transform 0.12s var(--ease-metro-in);

  strong {
    font-size: 0.98rem;
    font-weight: 400;
    line-height: 1.25;
    text-transform: lowercase;
    color: var(--text-secondary);
    transition: color 0.14s var(--ease-metro-in);
  }

  small {
    font-size: 0.76rem;
    color: var(--text-secondary);
    opacity: 0.72;
  }

  &:hover strong {
    color: var(--text-primary);
  }

  &:active {
    transform: translate3d(2px, 0, 0);
  }
}

// Windows Phone "About" bloğu
.metro-about {
  gap: 0.75rem;
}

.metro-about__grid {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.metro-about__item {
  display: flex;
  flex-direction: column;
  gap: 0.04rem;

  span {
    font-size: 0.76rem;
    color: var(--text-secondary);
    text-transform: lowercase;
  }

  strong {
    font-size: 0.92rem;
    font-weight: 400;
    color: var(--text-body);
  }
}

.metro-about__license {
  font-size: 0.82rem !important;
  font-weight: 300 !important;
  color: var(--text-secondary) !important;
  line-height: 1.4;
}

.metro-about__copy {
  margin: 0.45rem 0 0;
  font-size: 0.78rem;
  color: var(--text-secondary);
}

.metro-about__contact {
  margin: 0.15rem 0 0;
  font-size: 0.78rem;
  line-height: 1.45;
  color: var(--text-secondary);
}

.metro-about__mail {
  color: var(--accent-light);
  text-decoration: none;

  &:hover {
    color: var(--accent-bright);
    text-decoration: underline;
  }
}
</style>
