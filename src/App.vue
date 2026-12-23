<script setup>
import { onMounted, onUnmounted } from 'vue'
import { useUiStore } from '@/stores/uiStore'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { subscribeRegistrationUpdate } from '@/services/qrService'
import { scheduleIdleRealtimeDisconnect } from '@/services/realtimeBus'
import { initInstallPromptListeners } from '@/composables/useInstallPrompt'
import { useI18n } from '@/i18n'
import ZuneGlow from '@/components/ZuneGlow.vue'
import ToastHost from '@/components/ToastHost.vue'

const ui = useUiStore()
const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const { t } = useI18n()

let unsubRegistration = null
let lastProgramSyncAt = 0

function resyncProgramThrottled(force = false) {
  const now = Date.now()
  if (!force && now - lastProgramSyncAt < 45000) return
  lastProgramSyncAt = now
  program.ensureLiveConnection()
  program.loadProgram({ silent: true }).catch(() => {})
}

function handleVisibilityResume() {
  if (document.visibilityState === 'visible') {
    program.ensureLiveConnection()
    resyncProgramThrottled(false)
    session.refreshStaffSession().catch(() => {})
  } else {
    // Arka planda kalan katılımcı sekmeleri 60 sn sonra boşta soket tutmayı bırakır (200 eşzamanlı limit koruması)
    scheduleIdleRealtimeDisconnect(60000)
  }
}

function handleOnlineResume() {
  resyncProgramThrottled(true)
  session.refreshStaffSession().catch(() => {})
}

onMounted(async () => {
  initInstallPromptListeners()
  if (session.attendeeToken && !session.registration) {
    session.refreshRegistration().catch(() => {})
  }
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
    lastProgramSyncAt = Date.now()
  } catch {
    ui.showToast(t('toast.programCache'), 'warn')
  }

  program.startRealtime()
  document.addEventListener('visibilitychange', handleVisibilityResume)
  window.addEventListener('online', handleOnlineResume)

  // Staff QR okuttuğunda yalnızca eşleşen katılımcı DB'den kendi kaydını doğrulayıp günceller (spoof engelli)
  unsubRegistration = subscribeRegistrationUpdate(program.event?.id, async (patch) => {
    const current = session.registration
    if (!patch || !current) return
    const matchesCheckin = patch.checkin_token && current.checkin_token === patch.checkin_token
    const matchesMeal = patch.meal_token && current.meal_token === patch.meal_token
    if (!matchesCheckin && !matchesMeal) return

    const hadCheckin = Boolean(current.checked_in_at)
    const hadMeal = Boolean(current.meal_claimed_at)
    const fresh = await session.refreshRegistration().catch(() => null)
    if (!fresh) return

    if (!hadCheckin && fresh.checked_in_at) {
      ui.showToast(t('toast.checkinLive'), 'success', 4500)
    } else if (!hadMeal && fresh.meal_claimed_at) {
      ui.showToast(t('toast.mealLive'), 'success', 4500)
    }
  })
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityResume)
  window.removeEventListener('online', handleOnlineResume)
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
