<script setup>
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const ui = useUiStore()
const { t } = useI18n()
</script>

<template>
  <div class="zune-toast-rail" aria-live="polite">
    <transition-group name="zune-banner">
      <button
        v-for="toast in ui.toasts"
        :key="toast.id"
        type="button"
        class="zune-banner"
        :class="`zune-banner--${toast.type}`"
        @click="ui.dismissToast(toast.id)"
      >
        <span class="zune-banner__inner">
          <span class="zune-banner__msg">{{ toast.message }}</span>
          <span class="zune-banner__dismiss" aria-hidden="true">{{ t('common.close') }}</span>
        </span>
      </button>
    </transition-group>
  </div>
</template>

<style scoped lang="scss">
.zune-toast-rail {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 98;
  display: flex;
  flex-direction: column;
  pointer-events: none;
}

.zune-banner {
  pointer-events: auto;
  width: 100%;
  text-align: left;
  background: var(--accent);
  color: #ffffff;
  border-bottom: 1px solid rgba(0, 0, 0, 0.25);

  &--success {
    background: var(--accent);
  }

  &--info {
    background: var(--surface-2);
  }

  &--warn {
    background: #b45309;
  }

  &--error {
    background: #b91c1c;
  }
}

.zune-banner__inner {
  max-width: var(--staff-max-width);
  margin: 0 auto;
  padding: 0.52rem 1.05rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.zune-banner__msg {
  font-size: 0.88rem;
  font-weight: 400;
  line-height: 1.3;
}

.zune-banner__dismiss {
  flex-shrink: 0;
  font-size: 0.78rem;
  text-transform: lowercase;
  opacity: 0.75;
}

.zune-banner-enter-active {
  transition: transform 0.24s var(--ease-metro-in), opacity 0.18s var(--ease-metro-in);
}

.zune-banner-leave-active {
  transition: transform 0.13s var(--ease-metro-out), opacity 0.12s var(--ease-metro-out);
}

.zune-banner-enter-from,
.zune-banner-leave-to {
  transform: translateY(-100%);
  opacity: 0;
}
</style>
