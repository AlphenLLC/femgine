<script setup>
import { ref, watch, onMounted } from 'vue'
import QRCode from 'qrcode'

const props = defineProps({
  value: {
    type: String,
    required: true
  },
  size: {
    type: Number,
    default: 220
  },
  bright: {
    type: Boolean,
    default: false
  },
  label: {
    type: String,
    default: 'QR Kod'
  }
})

const matrixSize = ref(25)
const svgPath = ref('')
const renderError = ref(false)

function generateQr() {
  renderError.value = false
  const text = String(props.value || '').trim()
  if (!text) {
    svgPath.value = ''
    return
  }

  try {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
    const count = qr.modules.size
    const data = qr.modules.data
    matrixSize.value = count

    const commands = []
    for (let y = 0; y < count; y += 1) {
      for (let x = 0; x < count; x += 1) {
        if (data[y * count + x]) {
          commands.push(`M${x},${y}h1v1h-1z`)
        }
      }
    }
    svgPath.value = commands.join('')
  } catch {
    renderError.value = true
    svgPath.value = ''
  }
}

watch(() => props.value, generateQr)
onMounted(generateQr)
</script>

<template>
  <div
    class="qr-frame"
    :class="{ 'qr-frame--bright': bright }"
    :style="{ width: `${size}px`, height: `${size}px` }"
    role="img"
    :aria-label="`${label}: ${value}`"
  >
    <svg
      v-if="svgPath && !renderError"
      :viewBox="`-2 -2 ${matrixSize + 4} ${matrixSize + 4}`"
      width="100%"
      height="100%"
      shape-rendering="crispEdges"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect
        x="-2"
        y="-2"
        :width="matrixSize + 4"
        :height="matrixSize + 4"
        fill="#ffffff"
      />
      <path :d="svgPath" fill="#000000" />
    </svg>
    <div v-else class="qr-fallback">
      qr oluşturulamadı
    </div>
  </div>
</template>

<style scoped lang="scss">
.qr-frame {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: #ffffff;
  border: 1px solid var(--hairline);
  padding: 6px;

  &--bright {
    border-color: #ffffff;
  }
}

.qr-fallback {
  color: #000000;
  font-size: 0.82rem;
  text-align: center;
  padding: 0.5rem;
}
</style>
