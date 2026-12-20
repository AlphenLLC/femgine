<script setup>
import { ref } from 'vue'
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

const form = ref({
  time_label: '',
  title: '',
  room: 'Ana Salon',
  speaker: '',
  status: 'upcoming'
})

function resetForm() {
  editingId.value = null
  form.value = {
    time_label: '',
    title: '',
    room: 'Ana Salon',
    speaker: '',
    status: 'upcoming'
  }
}

function startEdit(slot) {
  editingId.value = slot.id
  form.value = {
    time_label: slot.time_label,
    title: slot.title,
    room: slot.room,
    speaker: slot.speaker || '',
    status: slot.status
  }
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
        room: form.value.room.trim() || 'Ana Salon',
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
        room: form.value.room.trim() || 'Ana Salon',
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
  busyId.value = slot.id
  try {
    await deleteProgramSlot(slot.id)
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
    <form class="slot-form" @submit.prevent="handleSaveSlot">
      <div class="slot-form__head">
        <h3 class="zune-subhead">{{ editingId ? t('staff.editSlot') : t('staff.addSlot') }}</h3>
        <button
          v-if="editingId"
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
          placeholder="saat (örnek: 11:00 – 12:00)"
          required
        />
        <input
          v-model="form.room"
          class="zune-input"
          type="text"
          placeholder="salon (örnek: Ana Salon)"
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
          class="zune-btn zune-btn--primary"
          :disabled="busyId === 'form'"
        >
          {{ editingId ? t('staff.saveChanges') : t('staff.saveSlot') }}
        </button>
      </div>
    </form>

    <div class="zune-rule" />

    <div v-if="program.sortedSlots.length === 0" class="zune-empty">
      <strong>henüz program oturumu yok</strong>
    </div>

    <div v-else class="slot-admin-list">
      <article
        v-for="(slot, idx) in program.sortedSlots"
        :key="slot.id"
        class="slot-admin-row"
        :class="{ 'slot-admin-row--live': slot.status === 'live' }"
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
          <p class="slot-admin-row__speaker">{{ slot.speaker || '—' }}</p>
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
            yukarı
          </button>
          <button
            type="button"
            class="zune-action zune-action--muted"
            :disabled="idx === program.sortedSlots.length - 1 || busyId === slot.id"
            title="Aşağı taşı"
            @click="handleMove(idx, 1)"
          >
            aşağı
          </button>
          <button type="button" class="zune-action" @click="startEdit(slot)">
            düzenle
          </button>
          <button
            type="button"
            class="zune-action zune-action--danger"
            :disabled="busyId === slot.id"
            @click="handleDelete(slot)"
          >
            sil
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
  gap: 0.75rem;
}

.slot-form__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.65rem;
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
  margin-top: 1.1rem;
}

.slot-admin-list {
  display: flex;
  flex-direction: column;
}

.slot-admin-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.25rem;
  flex-wrap: wrap;
  padding: 1rem 0;
  border-bottom: 1px solid var(--hairline-soft);

  &--live {
    background: var(--surface-1);
    border-left: 3px solid var(--accent-bright);
    border-bottom-color: transparent;
    padding: 1rem 1rem;
    margin: 0.35rem 0;
  }
}

.slot-admin-row__main {
  flex: 1 1 320px;
}

.slot-admin-row__meta {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  flex-wrap: wrap;
  font-size: 0.84rem;
  color: var(--accent-light);
  margin-bottom: 0.25rem;
}

.slot-admin-row__room {
  color: var(--text-secondary);
}

.slot-admin-row__title {
  margin: 0 0 0.2rem;
  font-size: 1.18rem;
  font-weight: 300;
}

.slot-admin-row__speaker {
  margin: 0;
  font-size: 0.86rem;
  color: var(--text-body);
}

.slot-admin-row__controls {
  display: flex;
  align-items: center;
  gap: 0.95rem;
  flex-wrap: wrap;
}
</style>
