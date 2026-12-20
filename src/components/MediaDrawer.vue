<script setup>
import { useUiStore } from '@/stores/uiStore'
import { useProgramStore } from '@/stores/programStore'
import { useI18n } from '@/i18n'

const emit = defineEmits(['go-program'])

const ui = useUiStore()
const program = useProgramStore()
const { t } = useI18n()

function jumpToProgram() {
  ui.toggleMediaDrawer(false)
  emit('go-program')
}
</script>

<template>
  <transition name="drawer-drop">
    <div
      v-if="ui.isMediaDrawerOpen"
      class="zune-drawer-backdrop"
      @click.self="ui.toggleMediaDrawer(false)"
    >
      <section class="zune-drawer" role="region" aria-label="Canlı oturum akışı">
        <div class="zune-drawer__inner">
          <div v-if="program.liveSlot" class="zune-drawer__now">
            <div class="zune-drawer__meta">
              <span class="zune-tag zune-tag--live">
                <span class="zune-live-sq" />
                {{ t('drawer.liveNow') }}
              </span>
              <span class="zune-label zune-num">{{ program.liveSlot.time_label }}</span>
            </div>
            <h3 class="zune-drawer__title">{{ program.liveSlot.title }}</h3>
            <p class="zune-drawer__sub">
              {{ program.liveSlot.speaker || 'MedAB' }} — {{ program.liveSlot.room }}
            </p>
          </div>

          <div v-else class="zune-drawer__empty">
            <span class="zune-label">{{ t('drawer.noLive') }}</span>
            <p class="zune-drawer__sub">{{ t('drawer.noLiveDesc') }}</p>
          </div>

          <div v-if="program.nextSlot" class="zune-drawer__next">
            <span class="zune-label">{{ t('drawer.upNext') }}</span>
            <span class="zune-drawer__next-title">{{ program.nextSlot.title }}</span>
            <span class="zune-label zune-num">
              {{ program.nextSlot.time_label }} · {{ program.nextSlot.room }}
            </span>
          </div>

          <div class="zune-drawer__actions">
            <button type="button" class="zune-action" @click="jumpToProgram">
              {{ t('drawer.openProgram') }}
            </button>
            <button type="button" class="zune-action zune-action--muted" @click="ui.openLockScreen()">
              {{ t('drawer.lockScreen') }}
            </button>
            <button
              type="button"
              class="zune-action zune-action--muted"
              @click="ui.toggleMediaDrawer(false)"
            >
              {{ t('common.close') }}
            </button>
          </div>
        </div>
      </section>
    </div>
  </transition>
</template>

<style scoped lang="scss">
.zune-drawer-backdrop {
  position: fixed;
  inset: var(--status-bar-height) 0 0 0;
  z-index: 38;
  background: rgba(0, 0, 0, 0.78);
}

.zune-drawer {
  background: #000000;
  border-bottom: 1px solid var(--hairline);
}

.zune-drawer__inner {
  max-width: var(--content-max-width);
  margin: 0 auto;
  padding: 1.15rem 1.05rem 1.25rem;
}

.zune-drawer__now {
  padding-left: 0.85rem;
  border-left: 3px solid var(--accent-bright);
}

.zune-drawer__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.35rem;
}

.zune-drawer__title {
  margin: 0 0 0.25rem;
  font-size: 1.3rem;
  font-weight: 300;
  line-height: 1.2;
  color: var(--text-primary);
}

.zune-drawer__sub {
  margin: 0;
  font-size: 0.88rem;
  color: var(--text-body);
}

.zune-drawer__next {
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--hairline-soft);
  display: flex;
  flex-direction: column;
  gap: 0.12rem;
}

.zune-drawer__next-title {
  font-size: 0.96rem;
  font-weight: 400;
  color: var(--text-primary);
}

.zune-drawer__actions {
  margin-top: 1.1rem;
  display: flex;
  gap: 1.35rem;
  flex-wrap: wrap;
}

.drawer-drop-enter-active,
.drawer-drop-leave-active {
  transition: opacity 0.18s var(--ease-zune);
}

.drawer-drop-enter-from,
.drawer-drop-leave-to {
  opacity: 0;
}
</style>
