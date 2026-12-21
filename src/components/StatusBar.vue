<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useUiStore } from '@/stores/uiStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useProgramStore } from '@/stores/programStore'
import { useI18n } from '@/i18n'

defineProps({
  showLockAction: {
    type: Boolean,
    default: true
  },
  showLiveDrawer: {
    type: Boolean,
    default: true
  },
  titleOverride: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['open-queue'])

const ui = useUiStore()
const queue = useOfflineQueueStore()
const program = useProgramStore()
const { t } = useI18n()

const timeText = ref('')
let timer = null

function updateClock() {
  const now = new Date()
  timeText.value = now.toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

onMounted(() => {
  updateClock()
  timer = setInterval(updateClock, 15000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <header class="metro-tray">
    <div class="metro-tray__inner">
      <div class="metro-tray__left">
        <!-- Çevrimiçi: Windows Phone keskin 4 çubuklu sinyal · Çevrimdışı: bağlantı yok ikonu -->
        <span
          v-if="queue.isOnline"
          class="metro-signal"
          :title="t('common.online')"
          aria-hidden="true"
        >
          <i /><i /><i /><i />
        </span>

        <span
          v-else
          class="metro-no-signal"
          :title="t('common.offline')"
          :aria-label="t('common.offline')"
        >
          <svg width="14" height="12" viewBox="0 0 16 13" fill="none" aria-hidden="true">
            <rect x="0.5" y="9" width="2" height="3.5" fill="currentColor" opacity="0.35" />
            <rect x="4" y="6.5" width="2" height="6" fill="currentColor" opacity="0.35" />
            <rect x="7.5" y="4" width="2" height="8.5" fill="currentColor" opacity="0.35" />
            <rect x="11" y="1.5" width="2" height="11" fill="currentColor" opacity="0.35" />
            <path d="M1.5 11.5L14.5 1.5" stroke="#f59e0b" stroke-width="1.6" stroke-linecap="square" />
          </svg>
        </span>

        <span v-if="titleOverride" class="metro-tray__label">{{ titleOverride }}</span>

        <span v-if="!queue.isOnline" class="metro-tray__label metro-tray__label--warn">
          {{ t('common.offline') }}
        </span>

        <button
          v-if="queue.pendingCount > 0"
          type="button"
          class="metro-tray__queue zune-num"
          @click="emit('open-queue')"
        >
          {{ t('common.queueCount', { n: queue.pendingCount }) }}
        </button>

        <button
          v-if="showLiveDrawer && program.liveSlot"
          type="button"
          class="metro-tray__ticker"
          :aria-expanded="ui.isMediaDrawerOpen"
          :title="t('status.liveDrawer')"
          @click="ui.toggleMediaDrawer()"
        >
          <span class="zune-live-sq" />
          <span class="metro-tray__live-text">{{ program.liveSlot.title }}</span>
        </button>
      </div>

      <div class="metro-tray__right">
        <button
          v-if="showLockAction"
          type="button"
          class="metro-tray__icon-btn"
          :title="t('status.lock')"
          :aria-label="t('status.lock')"
          @click="ui.openLockScreen()"
        >
          <svg width="11" height="12" viewBox="0 0 12 13" fill="none" aria-hidden="true">
            <path d="M3 5.5V4a3 3 0 0 1 6 0v1.5" stroke="currentColor" stroke-width="1.4" />
            <rect x="1.5" y="5.5" width="9" height="6.5" stroke="currentColor" stroke-width="1.4" />
          </svg>
        </button>

        <button
          v-if="showLiveDrawer"
          type="button"
          class="metro-tray__clock zune-num"
          :title="t('status.liveDrawer')"
          @click="ui.toggleMediaDrawer()"
        >
          {{ timeText }}
        </button>
        <time v-else class="metro-tray__clock zune-num">{{ timeText }}</time>
      </div>
    </div>
  </header>
</template>

<style scoped lang="scss">
.metro-tray {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  padding-top: env(safe-area-inset-top, 0px);
  height: calc(var(--status-bar-height) + env(safe-area-inset-top, 0px));
  z-index: 40;
  background: #000000;
}

.metro-tray__inner {
  height: var(--status-bar-height);
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding: 0 1.15rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.metro-tray__left {
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  overflow: hidden;
}

.metro-tray__right {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
}

// Windows Phone 7.5 / 8 keskin dikey sinyal çubukları
.metro-signal {
  display: inline-flex;
  align-items: flex-end;
  gap: 1.5px;
  height: 10px;
  flex-shrink: 0;

  i {
    display: block;
    width: 2px;
    background: var(--text-primary);
    opacity: 0.85;

    &:nth-child(1) { height: 3px; }
    &:nth-child(2) { height: 5px; }
    &:nth-child(3) { height: 7.5px; }
    &:nth-child(4) { height: 10px; }
  }
}

.metro-no-signal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--text-secondary);
}

.metro-tray__label {
  flex-shrink: 0;
  font-size: 0.74rem;
  font-weight: 400;
  text-transform: lowercase;
  color: var(--text-secondary);

  &--warn {
    color: var(--signal-warn);
  }
}

.metro-tray__queue {
  flex-shrink: 0;
  font-size: 0.74rem;
  font-weight: 600;
  color: var(--accent-bright);
  text-transform: lowercase;

  &:hover {
    color: var(--text-primary);
  }
}

.metro-tray__ticker {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  overflow: hidden;
  color: var(--text-secondary);
  transition: color 0.14s var(--ease-metro-in);

  &:hover {
    color: var(--text-primary);
  }
}

.metro-tray__live-text {
  font-size: 0.76rem;
  font-weight: 400;
  color: var(--text-body);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.metro-tray__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-body);
  opacity: 0.78;
  padding: 0.2rem;
  transition: opacity 0.14s var(--ease-metro-in), color 0.14s var(--ease-metro-in);

  &:hover {
    opacity: 1;
    color: var(--accent-bright);
  }
}

.metro-tray__clock {
  font-size: 0.82rem;
  font-weight: 600;
  letter-spacing: 0.015em;
  color: var(--text-primary);
}
</style>
