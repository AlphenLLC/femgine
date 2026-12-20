<script setup>
import { onMounted, onUnmounted } from 'vue'
import { useUiStore } from '@/stores/uiStore'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { subscribeRegistrationUpdate } from '@/services/qrService'
import { useI18n } from '@/i18n'
import ZuneGlow from '@/components/ZuneGlow.vue'
import ToastHost from '@/components/ToastHost.vue'

const ui = useUiStore()
const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const { t } = useI18n()

let unsubRegistration = null

onMounted(async () => {
  queue.bindNetworkListeners((res) => {
    ui.showToast(t('toast.synced', { n: res.synced }), 'success')
  })

  // Açılışta internet varsa bekleyen çevrimdışı kuyruğu otomatik temizle
  if (queue.isOnline && queue.pendingCount > 0) {
    queue.syncQueue().then((res) => {
      if (res.synced > 0) {
        ui.showToast(t('toast.synced', { n: res.synced }), 'success')
      }
    }).catch(() => {})
  }

  try {
    await program.loadProgram()
  } catch {
    ui.showToast(t('toast.programCache'), 'warn')
  }

  program.startRealtime()

  // Staff QR okuttuğunda katılımcı kartı / yemek kuponu ek DB sorgusu yapmadan anında güncellenir
  unsubRegistration = subscribeRegistrationUpdate(program.event?.id, (patch) => {
    const kind = session.applyLiveRegistrationPatch(patch)
    if (kind === 'checkin') {
      ui.showToast(t('toast.checkinLive'), 'success', 4500)
    } else if (kind === 'meal') {
      ui.showToast(t('toast.mealLive'), 'success', 4500)
    }
  })
})

onUnmounted(() => {
  program.stopRealtime()
  if (unsubRegistration) unsubRegistration()
})
</script>

<template>
  <div class="app-root">
    <ZuneGlow />
    <router-view />
    <ToastHost />
  </div>
</template>

<style scoped lang="scss">
.app-root {
  min-height: 100dvh;
  position: relative;
  background-color: var(--bg);
}
</style>
