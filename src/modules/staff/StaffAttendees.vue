<script setup>
import { ref, computed, onMounted } from 'vue'
import {
  fetchRegistrations,
  createRegistrationStaff,
  verifyQrCheckin,
  claimMealCoupon
} from '@/services/qrService'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const program = useProgramStore()
const ui = useUiStore()
const { t } = useI18n()

const registrations = ref([])
const loading = ref(false)
const busyId = ref(null)
const query = ref('')
const filter = ref('all')

const addFormOpen = ref(false)
const creating = ref(false)
const newForm = ref({
  fullName: '',
  checkinToken: '',
  groupLabel: 'MedAB Katılımcısı',
  seatLabel: 'Serbest Oturma',
  markCheckedIn: false
})

function resetNewForm() {
  newForm.value = {
    fullName: '',
    checkinToken: '',
    groupLabel: 'MedAB Katılımcısı',
    seatLabel: 'Serbest Oturma',
    markCheckedIn: false
  }
}

async function handleCreateRegistration() {
  if (creating.value) return
  creating.value = true
  try {
    const res = await createRegistrationStaff(program.event?.id, newForm.value)
    if (res?.ok) {
      ui.showToast(res.message || t('staff.attCreatedToast'), 'success')
      resetNewForm()
      addFormOpen.value = false
      await load()
    } else {
      ui.showToast(res?.message || t('staff.attCreateErr'), 'warn')
    }
  } catch (err) {
    ui.showToast(err?.message || t('staff.attCreateErr'), 'error')
  } finally {
    creating.value = false
  }
}

const filteredList = computed(() => {
  const q = query.value.trim().toLocaleLowerCase('tr')
  return registrations.value.filter((reg) => {
    if (filter.value === 'pending' && reg.checked_in_at) return false
    if (!q) return true
    return (
      reg.full_name?.toLocaleLowerCase('tr').includes(q) ||
      reg.group_label?.toLocaleLowerCase('tr').includes(q) ||
      reg.seat_label?.toLocaleLowerCase('tr').includes(q) ||
      reg.checkin_token?.toLocaleLowerCase('tr').includes(q)
    )
  })
})

const checkedInCount = computed(
  () => registrations.value.filter((r) => Boolean(r.checked_in_at)).length
)

const mealEnabled = computed(() => program.isModuleEnabled('yemek'))

async function load() {
  loading.value = true
  try {
    registrations.value = await fetchRegistrations(program.event?.id)
  } catch (err) {
    ui.showToast(err?.message || 'katılımcı listesi yüklenemedi', 'error')
  } finally {
    loading.value = false
  }
}

async function handleManualCheckin(reg) {
  busyId.value = reg.id
  try {
    const res = await verifyQrCheckin(reg.checkin_token)
    ui.showToast(res?.message || 'giriş onaylandı', res?.ok ? 'success' : 'warn')
    await load()
  } catch (err) {
    ui.showToast(err?.message || 'manuel giriş onaylanamadı', 'error')
  } finally {
    busyId.value = null
  }
}

async function handleManualMeal(reg) {
  busyId.value = `meal-${reg.id}`
  try {
    const res = await claimMealCoupon(reg.meal_token)
    ui.showToast(res?.message || 'yemek kuponu düşüldü', res?.ok ? 'success' : 'warn')
    await load()
  } catch (err) {
    ui.showToast(err?.message || 'yemek kuponu işlenemedi', 'error')
  } finally {
    busyId.value = null
  }
}

onMounted(load)
</script>

<template>
  <section class="staff-attendees">
    <div class="att-toolbar">
      <input
        v-model="query"
        class="zune-input att-search"
        type="search"
        :placeholder="t('staff.searchPlaceholder')"
      />

      <div class="att-bar-right">
        <div class="zune-tabs">
          <button
            type="button"
            class="zune-tab zune-num"
            :class="{ 'is-active': filter === 'all' }"
            @click="filter = 'all'"
          >
            {{ t('common.all') }} ({{ registrations.length }})
          </button>
          <button
            type="button"
            class="zune-tab zune-num"
            :class="{ 'is-active': filter === 'pending' }"
            @click="filter = 'pending'"
          >
            {{ t('staff.pending') }} ({{ registrations.length - checkedInCount }})
          </button>
        </div>

        <button
          type="button"
          class="zune-action"
          @click="addFormOpen = !addFormOpen"
        >
          {{ addFormOpen ? t('common.close') : `+ ${t('staff.attAddBtn')}` }}
        </button>

        <button type="button" class="zune-action zune-action--muted" @click="load">
          {{ t('common.refresh') }}
        </button>
      </div>
    </div>

    <!-- Dinamik Katılımcı Oluşturma Formu -->
    <form v-if="addFormOpen" class="att-create" @submit.prevent="handleCreateRegistration">
      <div class="att-create__head">
        <span class="zune-label">{{ t('staff.attAddTitle') }}</span>
        <button
          type="button"
          class="zune-action zune-action--muted"
          @click="addFormOpen = false"
        >
          {{ t('common.cancel') }}
        </button>
      </div>

      <div class="att-create__grid">
        <input
          v-model="newForm.fullName"
          class="zune-input"
          type="text"
          :placeholder="t('staff.attNamePlaceholder')"
          required
        />
        <input
          v-model="newForm.checkinToken"
          class="zune-input zune-num"
          type="text"
          :placeholder="t('staff.attTokenPlaceholder')"
          required
        />
        <input
          v-model="newForm.groupLabel"
          class="zune-input"
          type="text"
          :placeholder="t('staff.attGroupPlaceholder')"
        />
        <input
          v-model="newForm.seatLabel"
          class="zune-input"
          type="text"
          :placeholder="t('staff.attSeatPlaceholder')"
        />
      </div>

      <button
        type="button"
        class="att-toggle-row"
        @click="newForm.markCheckedIn = !newForm.markCheckedIn"
      >
        <span>
          <strong>{{ t('staff.attMarkCheckinLabel') }}</strong>
          <small>{{ t('staff.attMarkCheckinDesc') }}</small>
        </span>
        <span class="zune-switch" :class="{ 'is-on': newForm.markCheckedIn }">
          <span class="zune-switch__thumb" />
        </span>
      </button>

      <div class="att-create__actions">
        <button
          type="submit"
          class="zune-btn zune-btn--primary zune-btn--sm"
          :disabled="creating"
        >
          {{ creating ? '...' : t('staff.attCreateSubmit') }}
        </button>
      </div>
    </form>

    <div v-if="loading && registrations.length === 0" class="zune-empty">
      <strong>katılımcılar yükleniyor</strong>
    </div>

    <div v-else-if="filteredList.length === 0" class="zune-empty">
      <strong>eşleşen katılımcı yok</strong>
    </div>

    <div v-else class="att-list">
      <article v-for="reg in filteredList" :key="reg.id" class="att-row">
        <div class="att-row__info">
          <div class="att-row__name">
            <strong>{{ reg.full_name }}</strong>
            <span class="att-row__seat">{{ reg.seat_label || '—' }}</span>
          </div>
          <div class="att-row__sub">
            <span>{{ reg.group_label || 'Katılımcı' }}</span>
            <span class="zune-num">{{ reg.checkin_token }}</span>
          </div>
        </div>

        <div class="att-row__actions">
          <span v-if="reg.checked_in_at" class="zune-tag zune-tag--ok">
            {{ t('staff.checkedInBadge') }}
          </span>
          <button
            v-else
            type="button"
            class="zune-btn zune-btn--primary zune-btn--sm"
            :disabled="busyId === reg.id"
            @click="handleManualCheckin(reg)"
          >
            {{ t('staff.approveCheckin') }}
          </button>

          <template v-if="mealEnabled">
            <span v-if="reg.meal_claimed_at" class="zune-tag zune-tag--warn">
              {{ t('staff.mealClaimedBadge') }}
            </span>
            <button
              v-else
              type="button"
              class="zune-action"
              :disabled="busyId === `meal-${reg.id}`"
              @click="handleManualMeal(reg)"
            >
              {{ t('staff.claimMeal') }}
            </button>
          </template>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped lang="scss">
.staff-attendees {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.att-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem 1.5rem;
  flex-wrap: wrap;
}

.att-search {
  flex: 1 1 280px;
}

.att-bar-right {
  display: flex;
  align-items: baseline;
  gap: 1.25rem;
  flex-wrap: wrap;
}

.att-create {
  padding: 0.9rem 0 1.15rem;
  border-bottom: 1px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.att-create__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.att-create__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem 1.25rem;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
}

.att-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.25rem 0;
  text-align: left;

  strong {
    display: block;
    font-size: 0.96rem;
    font-weight: 400;
    color: var(--text-primary);
  }

  small {
    display: block;
    margin-top: 0.12rem;
    font-size: 0.78rem;
    color: var(--text-secondary);
  }
}

.zune-switch {
  flex-shrink: 0;
  width: 44px;
  height: 20px;
  border: 1.5px solid var(--text-secondary);
  padding: 2px;
  display: flex;
  align-items: center;
  transition: border-color 0.16s ease, background-color 0.16s ease;

  &.is-on {
    border-color: var(--accent-bright);
    background: var(--accent);
    justify-content: flex-end;
  }
}

.zune-switch__thumb {
  width: 12px;
  height: 12px;
  background: #ffffff;
}

.att-create__actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.att-list {
  display: flex;
  flex-direction: column;
}

.att-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  padding: 0.9rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.att-row__name {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;

  strong {
    font-size: 1.12rem;
    font-weight: 300;
  }
}

.att-row__seat {
  font-size: 0.84rem;
  color: var(--accent-light);
}

.att-row__sub {
  margin-top: 0.18rem;
  display: flex;
  gap: 0.9rem;
  flex-wrap: wrap;
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.att-row__actions {
  display: flex;
  align-items: center;
  gap: 1.1rem;
  flex-wrap: wrap;
}
</style>
