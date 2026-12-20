<script setup>
import { ref, computed } from 'vue'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'

const program = useProgramStore()
const ui = useUiStore()

const filterMode = ref('all')

const filteredSlots = computed(() => {
  const list = program.sortedSlots
  if (filterMode.value === 'saved') {
    return list.filter((s) => program.isBookmarked(s.id))
  }
  if (filterMode.value === 'upcoming') {
    return list.filter((s) => s.status === 'live' || s.status === 'upcoming')
  }
  return list
})

function statusLabel(status) {
  if (status === 'live') return 'şu an canlı'
  if (status === 'past') return 'tamamlandı'
  return ''
}

function handleToggleSave(slot) {
  const wasSaved = program.isBookmarked(slot.id)
  program.toggleBookmark(slot.id)
  ui.showToast(
    wasSaved ? 'oturum kaydedilenlerden kaldırıldı' : 'oturum kaydedildi',
    'info',
    2000
  )
}

async function handleReload() {
  try {
    await program.loadProgram()
    ui.showToast('program güncellendi', 'success', 2000)
  } catch {
    ui.showToast('program yenilenemedi, yerel kayıt gösteriliyor', 'warn')
  }
}
</script>

<template>
  <section class="program-pivot">
    <div class="program-bar">
      <div class="zune-tabs" role="tablist" aria-label="Program filtresi">
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': filterMode === 'all' }"
          @click="filterMode = 'all'"
        >
          tümü
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': filterMode === 'upcoming' }"
          @click="filterMode = 'upcoming'"
        >
          canlı ve gelecek
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': filterMode === 'saved' }"
          @click="filterMode = 'saved'"
        >
          kaydedilenler ({{ program.bookmarkedIds.length }})
        </button>
      </div>

      <button
        type="button"
        class="zune-action zune-action--muted"
        :disabled="program.loading"
        @click="handleReload"
      >
        yenile
      </button>
    </div>

    <div v-if="filteredSlots.length === 0" class="zune-empty">
      <strong>{{ filterMode === 'saved' ? 'henüz kayıtlı oturumunuz yok' : 'bu görünümde oturum yok' }}</strong>
      {{ filterMode === 'saved' ? 'İlgilendiğiniz oturumların yanındaki yer imi simgesine dokunarak kendi programınızı oluşturabilirsiniz.' : 'Etkinlik akışı paylaşıldığında bu ekran kendiliğinden güncellenir.' }}
    </div>

    <div v-else class="slot-list">
      <article
        v-for="slot in filteredSlots"
        :key="slot.id"
        class="slot-row"
        :class="{
          'slot-row--live': slot.status === 'live',
          'slot-row--past': slot.status === 'past'
        }"
      >
        <div class="slot-row__body">
          <div class="slot-row__meta">
            <span class="slot-row__time zune-num">{{ slot.time_label }}</span>
            <span v-if="slot.status === 'live'" class="zune-tag zune-tag--live">
              <span class="zune-live-sq" />
              {{ statusLabel(slot.status) }}
            </span>
            <span v-else-if="slot.status === 'past'" class="zune-tag">
              {{ statusLabel(slot.status) }}
            </span>
          </div>

          <h3 class="slot-row__title">{{ slot.title }}</h3>

          <div class="slot-row__sub">
            <span v-if="slot.speaker">{{ slot.speaker }}</span>
            <span class="slot-row__room">{{ slot.room }}</span>
          </div>
        </div>

        <button
          type="button"
          class="zune-circle-btn"
          :class="{ 'is-active': program.isBookmarked(slot.id) }"
          :title="program.isBookmarked(slot.id) ? 'Kaydı kaldır' : 'Oturumu kaydet'"
          :aria-label="program.isBookmarked(slot.id) ? 'Kaydı kaldır' : 'Oturumu kaydet'"
          @click="handleToggleSave(slot)"
        >
          <svg width="13" height="15" viewBox="0 0 13 15" fill="none" aria-hidden="true">
            <path
              d="M1.5 1.5h10v12l-5-3.4-5 3.4v-12Z"
              :fill="program.isBookmarked(slot.id) ? 'currentColor' : 'none'"
              stroke="currentColor"
              stroke-width="1.35"
            />
          </svg>
        </button>
      </article>
    </div>
  </section>
</template>

<style scoped lang="scss">
.program-pivot {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.program-bar {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.slot-list {
  display: flex;
  flex-direction: column;
}

.slot-row {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: start;
  gap: 1rem;
  padding: 1rem 0;
  border-bottom: 1px solid var(--hairline-soft);

  &--live {
    background: var(--surface-1);
    border-left: 3px solid var(--accent-bright);
    border-bottom-color: transparent;
    padding: 1rem 0.95rem;
    margin: 0.35rem 0;
  }

  &--past {
    opacity: 0.54;
  }
}

.slot-row__meta {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  margin-bottom: 0.3rem;
}

.slot-row__time {
  font-size: 0.84rem;
  color: var(--accent-light);
}

.slot-row__title {
  margin: 0 0 0.3rem;
  font-size: 1.16rem;
  font-weight: 300;
  line-height: 1.25;
  color: var(--text-primary);
}

.slot-row__sub {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  flex-wrap: wrap;
  font-size: 0.86rem;
  color: var(--text-body);
}

.slot-row__room {
  color: var(--text-secondary);
}
</style>
