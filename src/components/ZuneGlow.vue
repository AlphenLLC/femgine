<script setup>
import { useUiStore } from '@/stores/uiStore'

const ui = useUiStore()
</script>

<template>
  <div
    v-if="ui.enableGlow"
    class="zune-glow"
    aria-hidden="true"
  />
</template>

<style scoped lang="scss">
.zune-glow {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(
      520px circle at var(--glow-x, 24%) var(--glow-y, 12%),
      var(--accent-glow),
      transparent 66%
    ),
    radial-gradient(
      340px circle at calc(var(--glow-x, 24%) + 12%) calc(var(--glow-y, 12%) + 8%),
      var(--accent-glow-bright),
      transparent 60%
    );
  transition: background-position 0.45s var(--ease-zune);
}
</style>
