<script setup>
import { ref, computed, nextTick } from 'vue'
import {
  createProgramSlot,
  updateProgramSlot,
  deleteProgramSlot,
  swapProgramSlotOrder,
  setLiveProgramSlot
} from '@/services/programService'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const program = useProgramStore()
const ui = useUiStore()
const { t } = useI18n()

const busyId = ref(null)
const editingId = ref(null)
const formOpen = ref(false)
const formEl = ref(null)
const confirmDeleteId = ref(null)
const savingTimeCfg = ref(false)

const form = ref({
  time_label: '',
  title: '',
  room: 'Konferans Salonu',
  speaker: '',
  status: 'upcoming'
})

const offsetMin = computed(() => program.scheduleOffsetMin)

const offsetSummary = computed(() => {
  if (offsetMin.value === 0) return t('staff.delayNone')
  if (offsetMin.value > 0) return t('staff.delayPlus', { n: offsetMin.value })
  return t('staff.delayMinus', { n: Math.abs(offsetMin.value) })
})

async function handleShiftOffset(delta) {
  if (savingTimeCfg.value) return
  savingTimeCfg.value = true
  const nextOffset =
    delta === 0 ? 0 : Math.max(-60, Math.min(180, offsetMin.value + delta))
  try {
    await program.savePulseConfig({
      ...program.pulseConfig,
      schedule_offset_min: nextOffset
    })
    if (nextOffset === 0) {
      ui.showToast(t('staff.delayResetToast'), 'info')
    } else if (nextOffset > 0) {
      ui.showToast(t('staff.delayAppliedPlus', { n: nextOffset }), 'success')
    } else {
      ui.showToast(t('staff.delayAppliedMinus', { n: Math.abs(nextOffset) }), 'success')
    }
  } catch (err) {
    ui.showToast(err?.message || 'program kayması güncellenemedi', 'error')
  } finally {
    savingTimeCfg.value = false
  }
}

async function handleToggleAutoSchedule() {
  if (savingTimeCfg.value) return
  savingTimeCfg.value = true
  const next = !program.autoScheduleEnabled
  try {
    await program.savePulseConfig({
      ...program.pulseConfig,
      auto_schedule: next
    })
    ui.showToast(
      next ? t('staff.autoScheduleOnToast') : t('staff.autoScheduleOffToast'),
      'success'
    )
  } catch (err) {
    ui.showToast(err?.message || 'ayar kaydedilemedi', 'error')
  } finally {
    savingTimeCfg.value = false
  }
}

function resetForm() {
  editingId.value = null
  formOpen.value = false
  form.value = {
    time_label: '',
    title: '',
    room: 'Konferans Salonu',
    speaker: '',
    status: 'upcoming'
  }
}

async function scrollToForm() {
  await nextTick()
  const el = formEl.value
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({
      behavior: ui.enableAnimations ? 'smooth' : 'auto',
      block: 'start'
    })
  }
}

function openCreateForm() {
  editingId.value = null
  form.value = {
    time_label: '',
    title: '',
    room: 'Konferans Salonu',
    speaker: '',
    status: 'upcoming'
  }
  formOpen.value = true
  scrollToForm()
}

function startEdit(slot) {
  editingId.value = slot.id
  form.value = {
    time_label: slot.raw_time_label || slot.time_label,
    title: slot.title,
    room: slot.room,
    speaker: slot.speaker || '',
    status: slot.status
  }
  formOpen.value = true
  scrollToForm()
}

async function handleSaveSlot() {
  if (!form.value.time_label.trim() || !form.value.title.trim()) {
    ui.showToast('saat aralığı ve oturum başlığı zorunludur', 'warn')
    return
  }

  busyId.value = 'form'
  try {
    if (editingId.value) {
      await updateProgramSlot(editingId.value, {
        time_label: form.value.time_label.trim(),
        title: form.value.title.trim(),
        room: form.value.room.trim() || 'Konferans Salonu',
        speaker: form.value.speaker.trim(),
        status: form.value.status
      })
      ui.showToast('oturum güncellendi', 'success')
    } else {
      const nextOrder =
        program.sortedSlots.reduce((acc, s) => Math.max(acc, s.sort_order || 0), 0) + 1
      await createProgramSlot({
        event_id: program.event?.id,
        sort_order: nextOrder,
        time_label: form.value.time_label.trim(),
        title: form.value.title.trim(),
        room: form.value.room.trim() || 'Konferans Salonu',
        speaker: form.value.speaker.trim(),
        status: form.value.status
      })
      ui.showToast('yeni oturum eklendi', 'success')
    }
    resetForm()
    await program.loadProgram({ silent: true })
  } catch (err) {
    ui.showToast(err?.message || 'oturum kaydedilemedi', 'error')
  } finally {
    busyId.value = null
  }
}

async function handleSetLive(slot) {
  busyId.value = slot.id
  try {
    if (program.autoScheduleEnabled) {
      await program.savePulseConfig({
        ...program.pulseConfig,
        auto_schedule: false
      })
    }
    const res = await setLiveProgramSlot(slot.id)
    await program.loadProgram({ silent: true })
    ui.showToast(res?.message || `"${slot.title}" canlı yayına alındı`, 'success')
  } catch (err) {
    ui.showToast(err?.message || 'canlı oturum değiştirilemedi', 'error')
  } finally {
    busyId.value = null
  }
}

async function handleMove(index, direction) {
  const list = program.sortedSlots
  const targetIdx = index + direction
  if (targetIdx < 0 || targetIdx >= list.length) return

  busyId.value = list[index].id
  try {
    await swapProgramSlotOrder(list[index], list[targetIdx])
    await program.loadProgram({ silent: true })
  } catch (err) {
    ui.showToast(err?.message || 'sıralama güncellenemedi', 'error')
  } finally {
    busyId.value = null
  }
}

async function handleDelete(slot) {
  if (confirmDeleteId.value !== slot.id) {
    confirmDeleteId.value = slot.id
    return
  }
  busyId.value = slot.id
  try {
    await deleteProgramSlot(slot.id)
    confirmDeleteId.value = null
    if (editingId.value === slot.id) resetForm()
    await program.loadProgram({ silent: true })
    ui.showToast('oturum silindi', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'oturum silinemedi', 'error')
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <section class="staff-program">
    <!-- 1. Program Kayması (+5 / +10 / +15 dk) & Otomatik Saat Takibi -->
    <div class="time-panel">
      <div class="time-panel__head">
        <div>
          <span class="zune-label">{{ t('staff.delayTitle') }}</span>
          <strong class="time-panel__val zune-num" :class="{ 'is-shifted': offsetMin !== 0 }">
            {{ offsetSummary }}
          </strong>
        </div>

        <button
          v-if="offsetMin !== 0"
          type="button"
          class="zune-action"
          :disabled="savingTimeCfg"
          @click="handleShiftOffset(0)"
        >
          {{ t('staff.delayReset') }}
        </button>
      </div>

      <div class="delay-strip" role="group" :aria-label="t('staff.delayTitle')">
        <button
          type="button"
          class="delay-tile zune-num"
          :disabled="savingTimeCfg"
          @click="handleShiftOffset(5)"
        >
          +5 dk
        </button>
        <button
          type="button"
          class="delay-tile zune-num"
          :disabled="savingTimeCfg"
          @click="handleShiftOffset(10)"
        >
          +10 dk
        </button>
        <button
          type="button"
          class="delay-tile zune-num"
          :disabled="savingTimeCfg"
          @click="handleShiftOffset(15)"
        >
          +15 dk
        </button>
        <button
          type="button"
          class="delay-tile delay-tile--muted zune-num"
          :disabled="savingTimeCfg"
          @click="handleShiftOffset(-5)"
        >
          −5 dk
        </button>
      </div>

      <button
        type="button"
        class="auto-schedule-row"
        :disabled="savingTimeCfg"
        @click="handleToggleAutoSchedule"
      >
        <span>
          <strong>{{ t('staff.autoScheduleTitle') }}</strong>
          <small>{{ program.autoScheduleEnabled ? t('staff.autoScheduleDescOn') : t('staff.autoScheduleDescOff') }}</small>
        </span>
        <span class="zune-switch" :class="{ 'is-on': program.autoScheduleEnabled }">
          <span class="zune-switch__thumb" />
        </span>
      </button>
    </div>

    <div class="zune-rule" />

    <!-- 2. Oturum Akışı Başlığı + İsteğe Bağlı Ekleme Formu -->
    <div class="program-head">
      <h3 class="zune-subhead zune-num">
        {{ t('staff.programListTitle', { n: program.sortedSlots.length }) }}
      </h3>
      <button
        type="button"
        class="zune-action"
        @click="formOpen ? resetForm() : openCreateForm()"
      >
        {{ formOpen ? t('common.close') : `+ ${t('staff.addSlot')}` }}
      </button>
    </div>

    <form v-if="formOpen" ref="formEl" class="slot-form" @submit.prevent="handleSaveSlot">
      <div class="slot-form__head">
        <span class="zune-label">{{ editingId ? t('staff.editSlot') : t('staff.addSlot') }}</span>
        <button
          type="button"
          class="zune-action zune-action--muted"
          @click="resetForm"
        >
          {{ t('common.cancel') }}
        </button>
      </div>

      <div class="slot-form__grid">
        <input
          v-model="form.time_label"
          class="zune-input zune-num"
          type="text"
          placeholder="saat (örnek: 15.30 – 15.40)"
          required
        />
        <input
          v-model="form.room"
          class="zune-input"
          type="text"
          placeholder="salon (örnek: Konferans Salonu)"
        />
        <input
          v-model="form.title"
          class="zune-input slot-form__span"
          type="text"
          placeholder="oturum başlığı"
          required
        />
        <input
          v-model="form.speaker"
          class="zune-input"
          type="text"
          placeholder="konuşmacı"
        />
        <select v-model="form.status" class="zune-select">
          <option value="upcoming">yaklaşıyor</option>
          <option value="live">şu an canlı</option>
          <option value="past">tamamlandı</option>
        </select>
      </div>

      <div class="slot-form__actions">
        <button
          type="submit"
          class="zune-btn zune-btn--primary zune-btn--sm"
          :disabled="busyId === 'form'"
        >
          {{ editingId ? t('staff.saveChanges') : t('staff.saveSlot') }}
        </button>
      </div>
    </form>

    <!-- 3. Oturum Listesi (Önce İçerik) -->
    <div v-if="program.sortedSlots.length === 0" class="zune-empty">
      <strong>henüz program oturumu yok</strong>
    </div>

    <div v-else class="slot-admin-list">
      <article
        v-for="(slot, idx) in program.sortedSlots"
        :key="slot.id"
        class="slot-admin-row"
        :class="{
          'slot-admin-row--live': slot.status === 'live',
          'slot-admin-row--past': slot.status === 'past'
        }"
      >
        <div class="slot-admin-row__main">
          <div class="slot-admin-row__meta">
            <span class="zune-num">{{ slot.time_label }}</span>
            <span class="slot-admin-row__room">{{ slot.room }}</span>
            <span
              class="zune-tag"
              :class="{
                'zune-tag--live': slot.status === 'live',
                'zune-tag--ok': slot.status === 'past'
              }"
            >
              <span v-if="slot.status === 'live'" class="zune-live-sq" />
              {{ slot.status === 'live' ? 'canlı' : slot.status === 'past' ? 'tamamlandı' : 'yaklaşıyor' }}
            </span>
          </div>
          <h3 class="slot-admin-row__title">{{ slot.title }}</h3>
          <p v-if="slot.speaker" class="slot-admin-row__speaker">{{ slot.speaker }}</p>
        </div>

        <div class="slot-admin-row__controls">
          <button
            type="button"
            class="zune-btn zune-btn--sm"
            :class="slot.status === 'live' ? '' : 'zune-btn--primary'"
            :disabled="slot.status === 'live' || busyId === slot.id"
            @click="handleSetLive(slot)"
          >
            {{ slot.status === 'live' ? t('staff.isLive') : t('staff.setLive') }}
          </button>

          <button
            type="button"
            class="zune-action zune-action--muted"
            :disabled="idx === 0 || busyId === slot.id"
            title="Yukarı taşı"
            @click="handleMove(idx, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            class="zune-action zune-action--muted"
            :disabled="idx === program.sortedSlots.length - 1 || busyId === slot.id"
            title="Aşağı taşı"
            @click="handleMove(idx, 1)"
          >
            ↓
          </button>
          <button type="button" class="zune-action" @click="startEdit(slot)">
            {{ t('common.edit') }}
          </button>
          <button
            type="button"
            class="zune-action zune-action--danger"
            :disabled="busyId === slot.id"
            @click="handleDelete(slot)"
          >
            {{ confirmDeleteId === slot.id ? t('common.confirmDelete') : t('common.delete') }}
          </button>
          <button
            v-if="confirmDeleteId === slot.id"
            type="button"
            class="zune-action zune-action--muted"
            @click="confirmDeleteId = null"
          >
            {{ t('common.cancel') }}
          </button>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped lang="scss">
.staff-program {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  max-width: 720px;
}

.time-panel {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.time-panel__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.time-panel__val {
  display: block;
  margin-top: 0.1rem;
  font-size: 1.55rem;
  font-weight: 300;
  line-height: 1.1;
  color: var(--text-primary);

  &.is-shifted {
    color: var(--accent-bright);
  }
}

.delay-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.45rem;
}

.delay-tile {
  height: 44px;
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 0.96rem;
  font-weight: 400;
  border-left: 3px solid var(--accent);
  transition: background-color 0.14s ease, border-color 0.14s ease;

  &:hover:not(:disabled) {
    background: var(--accent);
    border-left-color: #ffffff;
    color: #ffffff;
  }

  &--muted {
    border-left-color: var(--hairline);
    color: var(--text-body);
  }

  &:disabled {
    opacity: 0.45;
  }
}

.auto-schedule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.35rem 0;
  text-align: left;

  strong {
    display: block;
    font-size: 1rem;
    font-weight: 300;
    color: var(--text-primary);
  }

  small {
    display: block;
    font-size: 0.78rem;
    color: var(--text-secondary);
  }

  &:disabled {
    opacity: 0.55;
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

.program-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

.slot-form {
  padding: 0.95rem 0 1.15rem;
  border-bottom: 1px solid var(--hairline);
  scroll-margin-top: 72px;
}

.slot-form__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.slot-form__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.85rem 1.25rem;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
}

.slot-form__span {
  grid-column: 1 / -1;
}

.slot-form__actions {
  margin-top: 1rem;
}

.slot-admin-list {
  display: flex;
  flex-direction: column;
}

.slot-admin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  padding: 0.95rem 0;
  border-bottom: 1px solid var(--hairline-soft);

  &--live {
    background: var(--surface-1);
    border-left: 3px solid var(--accent-bright);
    border-bottom-color: transparent;
    padding: 0.95rem 1rem;
    margin: 0.3rem 0;
  }

  &--past {
    opacity: 0.58;
  }
}

.slot-admin-row__main {
  flex: 1 1 300px;
}

.slot-admin-row__meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  font-size: 0.84rem;
  color: var(--accent-light);
  margin-bottom: 0.2rem;
}

.slot-admin-row__room {
  color: var(--text-secondary);
}

.slot-admin-row__title {
  margin: 0 0 0.18rem;
  font-size: 1.12rem;
  font-weight: 300;
}

.slot-admin-row__speaker {
  margin: 0;
  font-size: 0.84rem;
  color: var(--text-body);
}

.slot-admin-row__controls {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  flex-wrap: wrap;
}
</style>
