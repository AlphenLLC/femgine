<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { fetchRegistrations, fetchAuditLogs, subscribeAuditLogs } from '@/services/qrService'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const program = useProgramStore()
const ui = useUiStore()
const { t } = useI18n()

const registrations = ref([])
const logs = ref([])
const loading = ref(false)

let unsubLogs = null

const totalRegistrations = computed(() => registrations.value.length)
const checkedInCount = computed(
  () => registrations.value.filter((r) => Boolean(r.checked_in_at)).length
)
const mealClaimedCount = computed(
  () => registrations.value.filter((r) => Boolean(r.meal_claimed_at)).length
)
const mealEnabled = computed(() => program.isModuleEnabled('yemek'))

const checkinPct = computed(() =>
  totalRegistrations.value ? Math.round((checkedInCount.value / totalRegistrations.value) * 100) : 0
)
const mealPct = computed(() =>
  totalRegistrations.value ? Math.round((mealClaimedCount.value / totalRegistrations.value) * 100) : 0
)

function formatTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  } catch {
    return ''
  }
}

async function load({ silent = false } = {}) {
  if (!silent) loading.value = true
  try {
    const [regs, audit] = await Promise.all([
      fetchRegistrations(program.event?.id),
      fetchAuditLogs(program.event?.id, 50)
    ])
    registrations.value = regs
    logs.value = audit
  } catch (err) {
    if (!silent) ui.showToast(err?.message || 'telemetri verileri yüklenemedi', 'error')
  } finally {
    if (!silent) loading.value = false
  }
}

onMounted(async () => {
  await load()
  unsubLogs = subscribeAuditLogs(program.event?.id, () => load({ silent: true }))
})

onUnmounted(() => {
  if (unsubLogs) unsubLogs()
})
</script>

<template>
  <section class="staff-telemetry">
    <div class="kpi-grid">
      <article class="kpi-item">
        <span class="zune-label">{{ t('staff.telemetryCheckin') }}</span>
        <div class="kpi-num zune-num">{{ checkedInCount }} / {{ totalRegistrations }}</div>
        <div class="kpi-track">
          <div class="kpi-track__fill" :style="{ width: `${checkinPct}%` }" />
        </div>
        <span class="zune-label zune-num">%{{ checkinPct }}</span>
      </article>

      <article v-if="mealEnabled" class="kpi-item">
        <span class="zune-label">{{ t('staff.telemetryMeal') }}</span>
        <div class="kpi-num zune-num">{{ mealClaimedCount }} / {{ totalRegistrations }}</div>
        <div class="kpi-track">
          <div class="kpi-track__fill" :style="{ width: `${mealPct}%` }" />
        </div>
        <span class="zune-label zune-num">%{{ mealPct }}</span>
      </article>

      <article class="kpi-item kpi-item--live">
        <span class="zune-tag zune-tag--live">
          <span class="zune-live-sq" />
          {{ t('staff.telemetryLive') }}
        </span>
        <div class="kpi-live-title">
          {{ program.liveSlot?.title || '—' }}
        </div>
        <span class="zune-label zune-num">
          {{ program.liveSlot ? `${program.liveSlot.time_label} · ${program.liveSlot.room}` : '—' }}
        </span>
      </article>
    </div>

    <div class="zune-rule" />

    <div class="log-head">
      <h3 class="zune-subhead">{{ t('staff.telemetryLogs') }}</h3>
      <button
        type="button"
        class="zune-action zune-action--muted"
        :disabled="loading"
        @click="load()"
      >
        {{ t('common.refresh') }}
      </button>
    </div>

    <div v-if="logs.length === 0" class="zune-empty">
      <strong>henüz işlem kaydı yok</strong>
    </div>

    <div v-else class="log-list">
      <div v-for="entry in logs" :key="entry.id" class="log-row">
        <span class="zune-label zune-num">{{ formatTime(entry.created_at) }}</span>
        <span class="log-action">{{ entry.action }}</span>
        <span class="log-token zune-num">{{ entry.target_token || '—' }}</span>
        <span
          class="zune-tag"
          :class="entry.result === 'success' || entry.result === 'live' ? 'zune-tag--ok' : 'zune-tag--warn'"
        >
          {{ entry.result }}
        </span>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.staff-telemetry {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 1.5rem 2rem;
}

.kpi-item {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;

  &--live {
    padding-left: 0.9rem;
    border-left: 3px solid var(--accent-bright);
  }
}

.kpi-num {
  font-size: 2.4rem;
  font-weight: 300;
  line-height: 1.05;
  color: var(--text-primary);
}

.kpi-live-title {
  font-size: 1.18rem;
  font-weight: 300;
  color: var(--text-primary);
  line-height: 1.25;
}

.kpi-track {
  height: 4px;
  background: var(--surface-1);
}

.kpi-track__fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.35s var(--ease-zune);
}

.log-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.log-list {
  display: flex;
  flex-direction: column;
}

.log-row {
  display: grid;
  grid-template-columns: 76px 140px 1fr auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.65rem 0;
  border-bottom: 1px solid var(--hairline-soft);
  font-size: 0.86rem;

  @media (max-width: 640px) {
    grid-template-columns: 1fr auto;
  }
}

.log-action {
  color: var(--text-body);
}

.log-token {
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
