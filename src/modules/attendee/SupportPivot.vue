<script setup>
import { ref, computed } from 'vue'
import { submitSupportTicket } from '@/services/supportService'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const SENT_TICKETS_KEY = 'medab_sent_tickets_v1'

const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()
const { t } = useI18n()

const CATEGORIES = computed(() => [
  { key: 'kayip-esya', label: t('support.catLost'), hint: t('support.catLostHint') },
  { key: 'ses-projeksiyon', label: t('support.catAv'), hint: t('support.catAvHint') },
  { key: 'masa-ping', label: t('support.catPing'), hint: t('support.catPingHint') },
  { key: 'diger', label: t('support.catOther'), hint: t('support.catOtherHint') }
])

const selectedCategory = ref('ses-projeksiyon')
const note = ref('')
const sending = ref(false)
const sentHistory = ref(loadSent())

function loadSent() {
  try {
    return JSON.parse(localStorage.getItem(SENT_TICKETS_KEY) || '[]')
  } catch {
    return []
  }
}

function recordSent(item) {
  sentHistory.value = [item, ...sentHistory.value].slice(0, 12)
  try {
    localStorage.setItem(SENT_TICKETS_KEY, JSON.stringify(sentHistory.value))
  } catch {
    // ignore
  }
}

function categoryLabel(key) {
  return CATEGORIES.value.find((c) => c.key === key)?.label || key
}

async function handleSend() {
  const clean = note.value.trim()
  if (clean.length < 2) {
    ui.showToast('lütfen kısa bir açıklama ve konum yazın', 'warn')
    return
  }

  const seatSuffix = session.registration?.seat_label
    ? ` [Koltuk: ${session.registration.seat_label}]`
    : ''
  const fullNote = `${clean}${seatSuffix}`

  sending.value = true

  if (!queue.isOnline) {
    queue.enqueue('support_ticket', `Destek: ${categoryLabel(selectedCategory.value)}`, {
      eventId: program.event?.id,
      category: selectedCategory.value,
      note: fullNote
    })
    recordSent({
      id: `local-${Date.now()}`,
      category: selectedCategory.value,
      note: fullNote,
      queued: true,
      created_at: new Date().toISOString()
    })
    note.value = ''
    sending.value = false
    ui.showToast('çevrimdışı mod: bildiriminiz kuyruğa alındı', 'warn')
    return
  }

  try {
    const created = await submitSupportTicket(program.event?.id, {
      category: selectedCategory.value,
      note: fullNote
    })
    recordSent({
      id: created?.id || `ok-${Date.now()}`,
      category: selectedCategory.value,
      note: fullNote,
      queued: false,
      created_at: created?.created_at || new Date().toISOString()
    })
    note.value = ''
    ui.showToast('Destek bildiriminiz görevli ekibine iletildi.', 'success')
  } catch (err) {
    const isNetworkErr = !navigator.onLine || /network|fetch|timeout/i.test(err?.message || '')
    if (isNetworkErr) {
      queue.enqueue('support_ticket', `Destek: ${categoryLabel(selectedCategory.value)}`, {
        eventId: program.event?.id,
        category: selectedCategory.value,
        note: fullNote
      })
      recordSent({
        id: `queued-${Date.now()}`,
        category: selectedCategory.value,
        note: fullNote,
        queued: true,
        created_at: new Date().toISOString()
      })
      note.value = ''
      ui.showToast('Bağlantı yok: Bildiriminiz kuyruğa alındı, bağlantı gelince gönderilecek.', 'warn')
    } else {
      ui.showToast(err?.message || 'Bildiriminiz gönderilemedi, lütfen tekrar deneyin.', 'error')
    }
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <section class="support-pivot">
    <form class="support-form" @submit.prevent="handleSend">
      <div class="tile-grid">
        <button
          v-for="cat in CATEGORIES"
          :key="cat.key"
          type="button"
          class="metro-tile"
          :class="{ 'is-active': selectedCategory === cat.key }"
          @click="selectedCategory = cat.key"
        >
          <strong>{{ cat.label }}</strong>
          <span>{{ cat.hint }}</span>
        </button>
      </div>

      <textarea
        v-model="note"
        class="zune-textarea"
        maxlength="600"
        :placeholder="t('support.placeholder')"
      />

      <div>
        <button
          type="submit"
          class="zune-btn zune-btn--primary"
          :disabled="sending"
        >
          {{ sending ? t('common.sending') : t('support.submit') }}
        </button>
      </div>
    </form>

    <div v-if="sentHistory.length > 0" class="support-history">
      <div class="zune-rule" />
      <h3 class="zune-subhead">{{ t('support.sentTitle') }}</h3>

      <article v-for="item in sentHistory" :key="item.id" class="history-row">
        <div class="history-row__meta">
          <span>{{ categoryLabel(item.category) }}</span>
          <span class="zune-tag" :class="item.queued ? 'zune-tag--warn' : 'zune-tag--ok'">
            {{ item.queued ? t('support.queued') : t('support.delivered') }}
          </span>
        </div>
        <p class="history-row__note">{{ item.note }}</p>
      </article>
    </div>
  </section>
</template>

<style scoped lang="scss">
.support-pivot {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.support-form {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.tile-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}

.metro-tile {
  text-align: left;
  padding: 0.85rem 0.9rem;
  background: var(--surface-1);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 82px;
  gap: 0.35rem;
  transition: background-color 0.14s ease;

  strong {
    font-size: 1.04rem;
    font-weight: 300;
    color: var(--text-primary);
    text-transform: lowercase;
  }

  span {
    font-size: 0.78rem;
    color: var(--text-secondary);
    line-height: 1.3;
  }

  &:hover {
    background: var(--surface-2);
  }

  &.is-active {
    background: var(--accent);

    span {
      color: rgba(255, 255, 255, 0.82);
    }
  }
}

.support-history {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.history-row {
  padding: 0.85rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.history-row__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.82rem;
  color: var(--accent-light);
  text-transform: lowercase;
  margin-bottom: 0.25rem;
}

.history-row__note {
  margin: 0;
  font-size: 0.94rem;
  color: var(--text-body);
}
</style>
