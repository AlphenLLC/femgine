<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  items: {
    type: Array,
    default: () => []
  },
  activeKey: {
    type: String,
    default: ''
  },
  ariaLabel: {
    type: String,
    default: 'Pivot navigation'
  }
})

const emit = defineEmits(['select'])

const scrollerRef = ref(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)

let resizeObserver = null

const activeIndex = computed(() => {
  const idx = props.items.findIndex((item) => item.key === props.activeKey)
  return idx >= 0 ? idx : 0
})

const accentBarStyle = computed(() => {
  const count = Math.max(1, props.items.length)
  return {
    width: `${100 / count}%`,
    transform: `translate3d(${activeIndex.value * 100}%, 0, 0)`
  }
})

const fadeClass = computed(() => ({
  'is-fade-left': canScrollLeft.value,
  'is-fade-right': canScrollRight.value
}))

function updateScrollHints() {
  const el = scrollerRef.value
  if (!el) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  const maxScroll = el.scrollWidth - el.clientWidth
  canScrollLeft.value = el.scrollLeft > 8
  canScrollRight.value = maxScroll > 8 && el.scrollLeft < maxScroll - 8
}

function handleSelect(key, event) {
  emit('select', key, event)
}

function handleWheel(event) {
  const el = scrollerRef.value
  if (!el || el.scrollWidth <= el.clientWidth) return
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    el.scrollLeft += event.deltaY
  }
}

watch(
  () => [props.activeKey, props.items.length],
  async () => {
    await nextTick()
    const btn = scrollerRef.value?.querySelector(`[data-metro-pivot="${props.activeKey}"]`)
    // Seçilen sekme zaten görünüyorsa yerinde kalır; yalnızca taşan sekme yumuşakça içeri alınır
    btn?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
    updateScrollHints()
  }
)

onMounted(async () => {
  await nextTick()
  updateScrollHints()
  if (typeof ResizeObserver !== 'undefined' && scrollerRef.value) {
    resizeObserver = new ResizeObserver(updateScrollHints)
    resizeObserver.observe(scrollerRef.value)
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
  <header class="metro-pivot">
    <nav
      v-if="items.length > 0"
      ref="scrollerRef"
      class="metro-pivot__scroller"
      :class="fadeClass"
      :aria-label="ariaLabel"
      @scroll.passive="updateScrollHints"
      @wheel.passive="handleWheel"
    >
      <button
        v-for="item in items"
        :key="item.key"
        type="button"
        class="metro-pivot__item"
        :class="{ 'is-active': item.key === activeKey }"
        :data-metro-pivot="item.key"
        :aria-current="item.key === activeKey ? 'page' : undefined"
        @click.stop="handleSelect(item.key, $event)"
      >
        <span class="metro-pivot__label">{{ item.label }}</span>
        <span
          v-if="item.badge && item.badge > 0 && item.key !== activeKey"
          class="metro-pivot__badge zune-num"
        >
          <span class="zune-live-sq" />{{ item.badge }}
        </span>
      </button>
    </nav>

    <div v-if="items.length > 0" class="metro-pivot__track" aria-hidden="true">
      <div class="metro-pivot__bar" :style="accentBarStyle" />
    </div>
  </header>
</template>

<style scoped lang="scss">
// ============================================================================
// Windows Phone 7.5 / 8 & Zune HD Metro UI Pivot Başlık Şeridi
// - Büyük, ferah Segoe UI Light küçük harf tipografi (kutusuz, kalın caps yok)
// - Sağ kenardan taşarak kaydırma daveti verir (doğal OLED kenar geçişi)
// - Altında 2px inceliğinde Zune/Metro gradyan konum çizgisi
// ============================================================================

.metro-pivot {
  margin-bottom: 1.5rem;
}

.metro-pivot__scroller {
  display: flex;
  align-items: baseline;
  gap: 1.55rem;
  overflow-x: auto;
  scrollbar-width: none;
  padding: 0.05rem 2.75rem 0.65rem 1.15rem;
  scroll-padding-left: 1.15rem;
  scroll-padding-right: 2rem;
  -webkit-overflow-scrolling: touch;

  &::-webkit-scrollbar {
    display: none;
  }

  // Dinamik OLED kenar erimesi: yalnızca devamı olan kenar yumuşakça erir
  &.is-fade-right {
    mask-image: linear-gradient(90deg, #000 0%, #000 86%, transparent 100%);
    -webkit-mask-image: linear-gradient(90deg, #000 0%, #000 86%, transparent 100%);
  }

  &.is-fade-left {
    mask-image: linear-gradient(90deg, transparent 0%, #000 10%, #000 100%);
    -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 10%, #000 100%);
  }

  &.is-fade-left.is-fade-right {
    mask-image: linear-gradient(90deg, transparent 0%, #000 10%, #000 86%, transparent 100%);
    -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 10%, #000 86%, transparent 100%);
  }
}

.metro-pivot__item {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: baseline;
  gap: 0.38rem;
  font-family: 'Segoe UI', 'Selawik', 'Open Sans', sans-serif;
  font-size: clamp(2.05rem, 8.4vw, 2.75rem);
  font-weight: 300;
  line-height: 1.04;
  letter-spacing: -0.032em;
  text-transform: lowercase;
  color: rgba(255, 255, 255, 0.28);
  white-space: nowrap;
  padding: 0.05rem 0;
  transition:
    color 0.22s var(--ease-metro-in),
    transform 0.14s var(--ease-metro-in);

  &:hover {
    color: rgba(255, 255, 255, 0.62);
  }

  &:active {
    transform: translate3d(0, 1px, 0) scale(0.975);
  }

  &.is-active {
    color: var(--text-primary);
  }
}

.metro-pivot__label {
  display: inline-block;
}

.metro-pivot__badge {
  display: inline-flex;
  align-items: center;
  gap: 0.24rem;
  font-size: 0.85rem;
  font-weight: 400;
  letter-spacing: 0;
  color: var(--accent-bright);
  transform: translateY(-0.25rem);
}

.metro-pivot__track {
  position: relative;
  margin: 0 1.15rem;
  height: 2px;
  background: var(--hairline-soft);
  overflow: hidden;
}

.metro-pivot__bar {
  height: 100%;
  background: var(--accent-gradient);
  transition:
    transform 0.38s var(--ease-metro-in),
    width 0.3s var(--ease-metro-in);
  will-change: transform;
}
</style>
