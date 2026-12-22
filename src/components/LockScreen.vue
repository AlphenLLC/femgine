<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useUiStore } from '@/stores/uiStore'
import { useProgramStore } from '@/stores/programStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useI18n } from '@/i18n'

const ui = useUiStore()
const program = useProgramStore()
const queue = useOfflineQueueStore()
const { t, locale, dateLocale } = useI18n()

const timeNow = ref('')
const weekdayNow = ref('')
const dayMonthNow = ref('')

const dragOffsetY = ref(0)
const isDragging = ref(false)
let pointerStartY = 0
let activePointerId = null
let timer = null

const UNLOCK_SWIPE_THRESHOLD = 88

const activeLiveSlot = computed(() => program.getLiveSlot())
const upcomingSlot = computed(() => program.nextSlot)

const curtainStyle = computed(() => {
  if (dragOffsetY.value <= 0) return {}
  return {
    transform: `translate3d(0, -${dragOffsetY.value}px, 0)`,
    transition: isDragging.value ? 'none' : 'transform 0.28s var(--ease-zune)'
  }
})

function tick() {
  const d = new Date()
  const loc = dateLocale.value
  timeNow.value = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  weekdayNow.value = d.toLocaleDateString(loc, { weekday: 'long' }).toLocaleLowerCase(locale.value)
  dayMonthNow.value = d
    .toLocaleDateString(loc, { day: 'numeric', month: 'long' })
    .toLocaleLowerCase(locale.value)
}

watch(locale, tick)

function onPointerDown(e) {
  if (activePointerId !== null) return
  isDragging.value = true
  activePointerId = e.pointerId ?? null
  pointerStartY = e.clientY ?? 0
  dragOffsetY.value = 0
  try {
    if (e.currentTarget?.setPointerCapture && e.pointerId != null) {
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  } catch {
    // ignore capture errors on older browsers
  }
}

function onPointerMove(e) {
  if (!isDragging.value) return
  if (activePointerId !== null && e.pointerId != null && e.pointerId !== activePointerId) return
  const currentY = e.clientY ?? pointerStartY
  const delta = pointerStartY - currentY
  dragOffsetY.value = Math.max(0, delta)
}

function finishSwipe(e) {
  if (!isDragging.value) return
  if (activePointerId !== null && e?.pointerId != null && e.pointerId !== activePointerId) return
  isDragging.value = false
  activePointerId = null
  if (dragOffsetY.value >= UNLOCK_SWIPE_THRESHOLD) {
    dragOffsetY.value = 0
    ui.unlockScreen()
  } else {
    dragOffsetY.value = 0
  }
}

function onPointerCancel() {
  isDragging.value = false
  activePointerId = null
  dragOffsetY.value = 0
}

onMounted(() => {
  tick()
  timer = setInterval(tick, 10000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <transition name="wp8-curtain">
    <div
      v-if="ui.isLocked"
      class="wp8-lock"
      :style="curtainStyle"
      role="dialog"
      aria-modal="true"
      aria-label="Windows Phone 8 tarzı kilit ekranı"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="finishSwipe"
      @pointercancel="onPointerCancel"
    >
      <div class="wp8-lock__bg" aria-hidden="true" />

      <div class="wp8-lock__inner">
        <div class="wp8-lock__top">
          <span class="wp8-lock__event">{{ program.event?.title || 'MedAB Companion' }}</span>
        </div>

        <div class="wp8-lock__bottom">
          <div class="wp8-lock__clock zune-num">{{ timeNow }}</div>
          <div class="wp8-lock__weekday">{{ weekdayNow }}</div>
          <div class="wp8-lock__date">{{ dayMonthNow }}</div>

          <section class="wp8-lock__status">
            <template v-if="activeLiveSlot">
              <div class="wp8-lock__status-kicker">
                <span class="zune-live-sq" />
                <span>{{ t('lock.liveNow') }}</span>
              </div>
              <div class="wp8-lock__status-title">{{ activeLiveSlot.title }}</div>
              <div class="wp8-lock__status-detail">
                {{ activeLiveSlot.room }}
                <template v-if="activeLiveSlot.speaker"> · {{ activeLiveSlot.speaker }}</template>
              </div>
              <div class="wp8-lock__status-time zune-num">{{ activeLiveSlot.time_label }}</div>
            </template>

            <template v-else-if="upcomingSlot">
              <div class="wp8-lock__status-kicker wp8-lock__status-kicker--muted">
                <span>{{ t('lock.upNext') }}</span>
              </div>
              <div class="wp8-lock__status-title">{{ upcomingSlot.title }}</div>
              <div class="wp8-lock__status-detail">
                {{ upcomingSlot.room }}
                <template v-if="upcomingSlot.speaker"> · {{ upcomingSlot.speaker }}</template>
              </div>
              <div class="wp8-lock__status-time zune-num">{{ upcomingSlot.time_label }}</div>
            </template>

            <template v-else>
              <div class="wp8-lock__status-title">{{ t('lock.waiting') }}</div>
            </template>
          </section>

          <div class="wp8-lock__footer">
            <div class="wp8-lock__counters">
              <span class="wp8-counter" title="Kaydedilen oturumlar">
                <svg width="13" height="15" viewBox="0 0 13 15" fill="none" aria-hidden="true">
                  <path d="M1.5 1.5h10v12l-5-3.4-5 3.4v-12Z" stroke="currentColor" stroke-width="1.35" />
                </svg>
                <span class="zune-num">{{ program.bookmarkedIds.length }}</span>
              </span>

              <span v-if="queue.pendingCount > 0" class="wp8-counter" title="Çevrimdışı kuyruk">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M2 7a5 5 0 0 1 8.6-3.5M12 7a5 5 0 0 1-8.6 3.5" stroke="currentColor" stroke-width="1.35" />
                </svg>
                <span class="zune-num">{{ queue.pendingCount }}</span>
              </span>
            </div>

            <span class="wp8-lock__unlock" aria-hidden="true">
              {{ t('lock.unlockHint') }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped lang="scss">
.wp8-lock {
  position: fixed;
  inset: 0;
  z-index: 80;
  background: #000000;
  overflow: hidden;
  user-select: none;
  touch-action: none;
}

.wp8-lock__bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(640px circle at 78% 18%, var(--accent-glow), transparent 62%),
    radial-gradient(520px circle at 18% 42%, var(--accent-glow-bright), transparent 58%),
    linear-gradient(180deg, #040d1e 0%, #000000 72%);
  pointer-events: none;
}

.wp8-lock__inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: var(--content-max-width);
  height: 100%;
  margin: 0 auto;
  padding: 1.5rem 1.45rem 2rem;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.wp8-lock__top {
  padding-top: 0.4rem;
}

.wp8-lock__event {
  font-size: 0.82rem;
  font-weight: 400;
  color: rgba(184, 198, 220, 0.65);
  letter-spacing: 0.02em;
}

.wp8-lock__bottom {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.wp8-lock__clock {
  font-size: clamp(4.75rem, 20vw, 6.8rem);
  font-weight: 300;
  line-height: 0.9;
  letter-spacing: -0.045em;
  color: #ffffff;
  margin-left: -0.05em;
}

.wp8-lock__weekday {
  margin-top: 0.55rem;
  font-size: clamp(1.55rem, 6vw, 2.05rem);
  font-weight: 300;
  line-height: 1.1;
  color: #ffffff;
}

.wp8-lock__date {
  font-size: clamp(1.55rem, 6vw, 2.05rem);
  font-weight: 300;
  line-height: 1.15;
  color: #ffffff;
}

// WP8 detaylı takvim/etkinlik durumu
.wp8-lock__status {
  margin-top: 1.6rem;
  max-width: 480px;
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}

.wp8-lock__status-kicker {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.84rem;
  color: var(--accent-bright);
  margin-bottom: 0.15rem;

  &--muted {
    color: var(--text-secondary);
  }
}

.wp8-lock__status-title {
  font-size: 1.12rem;
  font-weight: 400;
  line-height: 1.28;
  color: #ffffff;
}

.wp8-lock__status-detail {
  font-size: 0.94rem;
  font-weight: 300;
  color: rgba(255, 255, 255, 0.78);
}

.wp8-lock__status-time {
  font-size: 0.86rem;
  font-weight: 300;
  color: rgba(184, 198, 220, 0.72);
}

.wp8-lock__footer {
  margin-top: 2rem;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.wp8-lock__counters {
  display: inline-flex;
  align-items: center;
  gap: 1.1rem;
}

.wp8-counter {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.92rem;
  font-weight: 300;
  color: rgba(255, 255, 255, 0.82);
}

.wp8-lock__unlock {
  font-size: 0.84rem;
  font-weight: 300;
  text-transform: lowercase;
  color: rgba(184, 198, 220, 0.75);
  padding: 0.3rem 0;

  &:hover {
    color: #ffffff;
  }
}

.wp8-curtain-enter-active,
.wp8-curtain-leave-active {
  transition: transform 0.34s var(--ease-zune), opacity 0.22s ease;
}

.wp8-curtain-enter-from,
.wp8-curtain-leave-to {
  transform: translate3d(0, -100%, 0);
  opacity: 0.3;
}
</style>
