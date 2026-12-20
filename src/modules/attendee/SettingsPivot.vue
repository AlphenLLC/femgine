<script setup>
import { computed } from 'vue'
import { useUiStore } from '@/stores/uiStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useI18n } from '@/i18n'
import AppleInstallPrompt from '@/components/AppleInstallPrompt.vue'

const ui = useUiStore()
const queue = useOfflineQueueStore()
const session = useSessionStore()
const { t, locale, setLocale } = useI18n()

const PALETTES = computed(() => [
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
    <div class="settings-group">
      <h3 class="zune-subhead">{{ t('settings.language') }}</h3>
      <div class="zune-tabs">
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': locale === 'tr' }"
          @click="setLocale('tr')"
        >
          türkçe
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': locale === 'en' }"
          @click="setLocale('en')"
        >
          english
        </button>
      </div>
    </div>

    <div class="zune-rule" />

    <!-- Görünüm -->
    <div class="settings-group">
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

    <div class="zune-rule" />

    <!-- Çevrimdışı Kuyruk -->
    <div class="settings-group">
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
          type="button"
          class="zune-action"
          :disabled="queue.isSyncing || queue.pendingCount === 0"
          @click="handleSyncNow"
        >
          {{ queue.isSyncing ? t('common.sending') : t('settings.syncNow') }}
        </button>
      </div>

      <div v-if="queue.items.length === 0" class="zune-empty">
        <strong>{{ t('settings.queueEmptyTitle') }}</strong>
        {{ t('settings.queueEmptyDesc') }}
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

    <div class="zune-rule" />

    <!-- Cihaz Oturumu -->
    <div class="settings-group">
      <h3 class="zune-subhead">{{ t('settings.deviceTitle') }}</h3>
      <p class="group-desc zune-num">
        {{ t('settings.activeCode') }}: {{ session.attendeeToken || t('settings.notBound') }}
      </p>
      <div>
        <button type="button" class="zune-action zune-action--muted" @click="handleResetBadge">
          {{ t('settings.unlinkBadge') }}
        </button>
      </div>
    </div>

    <AppleInstallPrompt mode="inline" />
  </section>
</template>

<style scoped lang="scss">
.settings-pivot {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.settings-group {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.palette-list {
  display: flex;
  flex-direction: column;
}

.palette-row {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  padding: 0.65rem 0;
  text-align: left;
  border-bottom: 1px solid var(--hairline-soft);

  strong {
    display: block;
    font-size: 1.06rem;
    font-weight: 300;
    color: var(--text-body);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }

  &.is-active strong {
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
  transition: width 0.16s ease;
}

.toggle-list {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.toggle-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.65rem 0;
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

.queue-list {
  display: flex;
  flex-direction: column;
}

.queue-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  padding: 0.7rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.queue-row__label {
  font-size: 0.94rem;
  color: var(--text-primary);
}

.queue-clear {
  margin-top: 0.65rem;
}
</style>
