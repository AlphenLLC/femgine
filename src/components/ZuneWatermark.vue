<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useUiStore } from '@/stores/uiStore'

const props = defineProps({
  label: {
    type: String,
    default: 'medab companion'
  },
  offsetIndex: {
    type: Number,
    default: 0
  },
  totalSteps: {
    type: Number,
    default: 1
  }
})

const ui = useUiStore()
const containerRef = ref(null)
const wordRef = ref(null)
const maxShift = ref(0)

let resizeObserver = null

function measureOverflow() {
  const container = containerRef.value
  const word = wordRef.value
  if (!container || !word) {
    maxShift.value = 0
    return
  }
  // Kelime ekrandan ne kadar taşıyorsa tam o mesafe boyunca tam siklus kaydır
  const overflow = word.scrollWidth - container.clientWidth
  maxShift.value = Math.max(0, overflow)
}

const transformStyle = computed(() => {
  const steps = Math.max(1, props.totalSteps)
  if (steps <= 1 || maxShift.value <= 0) {
    return { transform: 'translate3d(0, 0, 0)' }
  }
  const clampedIdx = Math.min(steps - 1, Math.max(0, props.offsetIndex))
  const progress = clampedIdx / (steps - 1)
  const shiftPx = -(progress * maxShift.value)
  return {
    transform: `translate3d(${shiftPx.toFixed(1)}px, 0, 0)`
  }
})

watch(
  () => [props.label, props.totalSteps, ui.showWatermark],
  async () => {
    await nextTick()
    measureOverflow()
  }
)

onMounted(async () => {
  await nextTick()
  measureOverflow()

  if (typeof ResizeObserver !== 'undefined' && containerRef.value) {
    resizeObserver = new ResizeObserver(measureOverflow)
    resizeObserver.observe(containerRef.value)
    if (wordRef.value) resizeObserver.observe(wordRef.value)
  }
  if (document.fonts?.ready) {
    document.fonts.ready.then(measureOverflow).catch(() => {})
  }
})

onUnmounted(() => {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
})
</script>

<template>
  <div v-if="ui.showWatermark" ref="containerRef" class="zune-panorama" aria-hidden="true">
    <div class="zune-panorama__track" :style="transformStyle">
      <span ref="wordRef" class="zune-panorama__word">{{ label }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
// Zune HD dışa taşan üst panorama başlığı — aktif menü sayısı kadar tam siklus kayar
.zune-panorama {
  width: 100%;
  overflow: hidden;
  pointer-events: none;
  user-select: none;
  margin-bottom: -0.15rem;
}

.zune-panorama__track {
  display: inline-block;
  transition: transform 0.44s var(--ease-metro-in);
  will-change: transform;
  white-space: nowrap;
  margin-left: -0.04em;
}

.zune-panorama__word {
  display: inline-block;
  font-family: 'Segoe UI', 'Selawik', 'Open Sans', sans-serif;
  font-weight: 300;
  text-transform: lowercase;
  font-size: clamp(4.8rem, 25vw, 7.8rem);
  line-height: 0.84;
  letter-spacing: -0.045em;
  color: var(--panorama-color);
  padding-right: 0.45rem;
}
</style>
