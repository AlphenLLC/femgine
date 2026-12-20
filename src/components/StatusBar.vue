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
  <header class="zune-status">
    <div class="zune-status__inner">
      <div class="zune-status__left">
        <span v-if="titleOverride" class="zune-status__label">{{ titleOverride }}</span>

        <span v-if="!queue.isOnline" class="zune-status__label zune-status__label--warn">
          {{ t('common.offline') }}
        </span>

        <button
          v-if="queue.pendingCount > 0"
          type="button"
          class="zune-status__queue zune-num"
          @click="emit('open-queue')"
        >
          {{ t('common.queueCount', { n: queue.pendingCount }) }}
        </button>

        <button
          v-if="showLiveDrawer && program.liveSlot"
          type="button"
          class="zune-status__ticker"
          :aria-expanded="ui.isMediaDrawerOpen"
          :title="t('status.liveDrawer')"
          @click="ui.toggleMediaDrawer()"
        >
          <span class="zune-live-sq" />
          <span class="zune-status__live-text">{{ program.liveSlot.title }}</span>
        </button>
      </div>

      <div class="zune-status__right">
        <button
          v-if="showLockAction"
          type="button"
          class="zune-status__lock"
          :title="t('status.lock')"
          :aria-label="t('status.lock')"
          @click="ui.openLockScreen()"
        >
          <svg width="11" height="12" viewBox="0 0 12 13" fill="none" aria-hidden="true">
            <path d="M3 5.5V4a3 3 0 0 1 6 0v1.5" stroke="currentColor" stroke-width="1.3" />
            <rect x="1.5" y="5.5" width="9" height="6.5" stroke="currentColor" stroke-width="1.3" />
          </svg>
        </button>

        <button
          v-if="showLiveDrawer"
          type="button"
          class="zune-status__clock zune-num"
          title="Canlı akışı aç"
          @click="ui.toggleMediaDrawer()"
        >
          {{ timeText }}
        </button>
        <time v-else class="zune-status__clock zune-num">{{ timeText }}</time>
      </div>
    </div>
  </header>
</template>

<style scoped lang="scss">
.zune-status {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: var(--status-bar-height);
  z-index: 40;
  background: #000000;
}

.zune-status__inner {
  height: 100%;
  max-width: var(--staff-max-width);
  margin: 0 auto;
  padding: 0 1.15rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.zune-status__left {
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  overflow: hidden;
}

.zune-status__right {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
}

.zune-status__label {
  flex-shrink: 0;
  font-size: 0.75rem;
  font-weight: 400;
  text-transform: lowercase;
  color: var(--text-secondary);

  &--warn {
    color: var(--signal-warn);
  }
}

.zune-status__queue {
  flex-shrink: 0;
  font-size: 0.74rem;
  color: var(--accent-bright);
  text-transform: lowercase;

  &:hover {
    color: var(--text-primary);
  }
}

.zune-status__ticker {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  overflow: hidden;
  color: var(--text-secondary);

  &:hover {
    color: var(--text-primary);
  }
}

.zune-status__live-text {
  font-size: 0.75rem;
  font-weight: 400;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.zune-status__lock {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  padding: 0.2rem;

  &:hover {
    color: var(--text-primary);
  }
}

.zune-status__clock {
  font-size: 0.8rem;
  font-weight: 400;
  color: var(--text-primary);
}
</style>
