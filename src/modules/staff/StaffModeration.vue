<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { fetchPolls, createPoll, updatePollState, deletePoll, subscribePolls } from '@/services/pollService'
import { fetchQuestions, moderateQuestion, subscribeQuestions } from '@/services/qaService'
import { fetchSupportTickets, updateSupportTicketStatus, subscribeSupportTickets } from '@/services/supportService'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const program = useProgramStore()
const ui = useUiStore()
const { t } = useI18n()

const subTab = ref('qa')
const qaFilter = ref('pending')
const pollFormOpen = ref(false)

const polls = ref([])
const questions = ref([])
const tickets = ref([])
const busy = ref(false)

const newPollQuestion = ref('')
const newPollOptions = ref(['', '', ''])
const newPollHideResults = ref(false)
const confirmDeletePollId = ref(null)

let unsubPolls = null
let unsubQa = null
let unsubSupport = null

const filteredQuestions = computed(() => {
  if (qaFilter.value === 'all') return questions.value
  return questions.value.filter((q) => q.status === qaFilter.value)
})

const pendingQaCount = computed(
  () => questions.value.filter((q) => q.status === 'pending').length
)

const openTicketCount = computed(
  () => tickets.value.filter((t) => t.status !== 'resolved').length
)

async function loadAll() {
  try {
    const [p, q, t] = await Promise.all([
      fetchPolls(program.event?.id, { includeAll: true }),
      fetchQuestions(program.event?.id, { includeAll: true }),
      fetchSupportTickets(program.event?.id)
    ])
    polls.value = p
    questions.value = q
    tickets.value = t
  } catch (err) {
    ui.showToast(err?.message || 'moderasyon verileri alınamadı', 'error')
  }
}

async function handleModerateQa(msg, status) {
  try {
    await moderateQuestion(msg.id, status)
    msg.status = status
    ui.showToast('soru durumu güncellendi', 'success', 2000)
  } catch (err) {
    ui.showToast(err?.message || 'soru güncellenemedi', 'error')
  }
}

async function handleCreatePoll() {
  busy.value = true
  try {
    await createPoll(program.event?.id, newPollQuestion.value, newPollOptions.value, {
      hideResultsUntilClosed: newPollHideResults.value
    })
    newPollQuestion.value = ''
    newPollOptions.value = ['', '', '']
    newPollHideResults.value = false
    pollFormOpen.value = false
    await loadAll()
    ui.showToast('yeni anket taslak olarak oluşturuldu', 'success')
  } catch (err) {
    ui.showToast(err?.message || 'anket oluşturulamadı', 'error')
  } finally {
    busy.value = false
  }
}

async function handlePollToggle(poll, nextState) {
  try {
    await updatePollState(poll.id, nextState)
    await loadAll()
    ui.showToast('anket durumu güncellendi', 'success')
  } catch (err) {
    ui.showToast(err?.message || 'anket durumu değiştirilemedi', 'error')
  }
}

async function handleDeletePoll(poll) {
  if (confirmDeletePollId.value !== poll.id) {
    confirmDeletePollId.value = poll.id
    return
  }
  try {
    await deletePoll(poll.id, poll.event_id || program.event?.id)
    confirmDeletePollId.value = null
    await loadAll()
    ui.showToast('anket silindi', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'anket silinemedi', 'error')
  }
}

async function handleTicketStatus(ticket, status) {
  try {
    await updateSupportTicketStatus(ticket.id, status)
    ticket.status = status
    ui.showToast('destek kaydı güncellendi', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'destek kaydı güncellenemedi', 'error')
  }
}

function addOptionField() {
  if (newPollOptions.value.length < 6) {
    newPollOptions.value.push('')
  }
}

function startSubscriptions() {
  if (unsubPolls) {
    unsubPolls()
    unsubPolls = null
  }
  if (unsubQa) {
    unsubQa()
    unsubQa = null
  }
  if (unsubSupport) {
    unsubSupport()
    unsubSupport = null
  }
  const eventId = program.event?.id
  if (!eventId) return
  unsubPolls = subscribePolls(eventId, loadAll, { forStaff: true })
  unsubQa = subscribeQuestions(eventId, loadAll, { forStaff: true })
  unsubSupport = subscribeSupportTickets(eventId, loadAll)
}

watch(
  () => program.event?.id,
  (eventId, prevId) => {
    if (eventId && eventId !== prevId) {
      loadAll()
      startSubscriptions()
    }
  }
)

onMounted(async () => {
  await loadAll()
  startSubscriptions()
})

onUnmounted(() => {
  if (unsubPolls) unsubPolls()
  if (unsubQa) unsubQa()
  if (unsubSupport) unsubSupport()
})
</script>

<template>
  <section class="staff-mod">
    <div class="zune-tabs">
      <button
        type="button"
        class="zune-tab zune-num"
        :class="{ 'is-active': subTab === 'qa' }"
        @click="subTab = 'qa'"
      >
        {{ t('staff.modQa') }} ({{ pendingQaCount }})
      </button>
      <button
        type="button"
        class="zune-tab zune-num"
        :class="{ 'is-active': subTab === 'polls' }"
        @click="subTab = 'polls'"
      >
        {{ t('staff.modPolls') }} ({{ polls.length }})
      </button>
      <button
        type="button"
        class="zune-tab zune-num"
        :class="{ 'is-active': subTab === 'support' }"
        @click="subTab = 'support'"
      >
        {{ t('staff.modSupport') }} ({{ openTicketCount }})
      </button>
    </div>

    <!-- SORU MODERASYONU -->
    <div v-if="subTab === 'qa'" class="mod-pane">
      <div class="zune-tabs qa-subtabs">
        <button
          v-for="st in ['pending', 'approved', 'answered', 'hidden', 'all']"
          :key="st"
          type="button"
          class="zune-tab"
          :class="{ 'is-active': qaFilter === st }"
          @click="qaFilter = st"
        >
          {{ st === 'pending' ? 'bekleyen' : st === 'approved' ? 'onaylı' : st === 'answered' ? 'yanıtlandı' : st === 'hidden' ? 'gizli' : 'tümü' }}
        </button>
      </div>

      <div v-if="filteredQuestions.length === 0" class="zune-empty">
        <strong>bu durumda soru yok</strong>
      </div>

      <div v-else class="mod-list">
        <article v-for="msg in filteredQuestions" :key="msg.id" class="mod-row">
          <div class="mod-row__body">
            <div class="mod-row__meta">
              <span class="zune-tag">{{ msg.status }}</span>
              <span class="mod-row__sender">{{ msg.sender_name || msg.author_label || 'Anonim' }}</span>
              <span
                class="zune-tag"
                :class="msg.is_anonymous ? 'zune-tag--warn' : ''"
              >
                {{ msg.is_anonymous ? t('staff.modQaAnonYes') : t('staff.modQaAnonNo') }}
              </span>
              <span class="zune-num">{{ msg.vote_count }} oy</span>
            </div>
            <p class="mod-row__text">{{ msg.body }}</p>
          </div>
          <div class="mod-row__actions">
            <button
              type="button"
              class="zune-action"
              :disabled="msg.status === 'approved'"
              @click="handleModerateQa(msg, 'approved')"
            >
              onayla
            </button>
            <button
              type="button"
              class="zune-action zune-action--muted"
              :disabled="msg.status === 'answered'"
              @click="handleModerateQa(msg, 'answered')"
            >
              yanıtlandı
            </button>
            <button
              type="button"
              class="zune-action zune-action--danger"
              :disabled="msg.status === 'hidden'"
              @click="handleModerateQa(msg, 'hidden')"
            >
              gizle
            </button>
          </div>
        </article>
      </div>
    </div>

    <!-- ANKET YÖNETİMİ -->
    <div v-if="subTab === 'polls'" class="mod-pane">
      <div class="mod-bar-head">
        <h3 class="zune-subhead zune-num">{{ t('staff.modPolls') }} ({{ polls.length }})</h3>
        <button
          type="button"
          class="zune-action"
          @click="pollFormOpen = !pollFormOpen"
        >
          {{ pollFormOpen ? t('common.close') : `+ ${t('staff.newPollBtn')}` }}
        </button>
      </div>

      <form v-if="pollFormOpen" class="poll-create" @submit.prevent="handleCreatePoll">
        <input
          v-model="newPollQuestion"
          class="zune-input"
          type="text"
          placeholder="anket sorusu..."
          required
        />
        <div class="poll-opt-inputs">
          <input
            v-for="(_, idx) in newPollOptions"
            :key="idx"
            v-model="newPollOptions[idx]"
            class="zune-input"
            type="text"
            :placeholder="`seçenek ${idx + 1}`"
          />
        </div>

        <button
          type="button"
          class="poll-toggle-row"
          @click="newPollHideResults = !newPollHideResults"
        >
          <span>
            <strong>{{ t('staff.pollHideResultsLabel') }}</strong>
            <small>{{ t('staff.pollHideResultsDesc') }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': newPollHideResults }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <div class="poll-create__actions">
          <button type="button" class="zune-action zune-action--muted" @click="addOptionField">
            + seçenek ekle
          </button>
          <button type="submit" class="zune-btn zune-btn--primary zune-btn--sm" :disabled="busy">
            anketi oluştur
          </button>
        </div>
        <div class="zune-rule" />
      </form>

      <div v-if="polls.length === 0 && !pollFormOpen" class="zune-empty">
        <strong>henüz anket yok</strong>
      </div>

      <div v-else class="mod-list">
        <article
          v-for="poll in polls"
          :key="poll.id"
          class="poll-admin"
          :class="{ 'poll-admin--live': poll.is_active && !poll.is_closed }"
        >
          <div class="poll-admin__top">
            <div class="poll-admin__tags">
              <span
                class="zune-tag"
                :class="poll.is_active && !poll.is_closed ? 'zune-tag--live' : poll.is_closed ? 'zune-tag--warn' : ''"
              >
                <span v-if="poll.is_active && !poll.is_closed" class="zune-live-sq" />
                {{ poll.is_closed ? 'kapalı' : poll.is_active ? 'canlı' : 'taslak' }}
              </span>
              <span
                v-if="poll.hide_results_until_closed"
                class="zune-tag zune-tag--warn"
              >
                {{ t('staff.pollBlindTag') }}
              </span>
              <span
                v-else-if="poll.is_closed"
                class="zune-tag zune-tag--ok"
              >
                {{ t('staff.pollRevealedTag') }}
              </span>
            </div>

            <div class="poll-admin__btns">
              <button
                v-if="poll.is_closed && poll.hide_results_until_closed"
                type="button"
                class="zune-btn zune-btn--primary zune-btn--sm"
                @click="handlePollToggle(poll, { hide_results_until_closed: false })"
              >
                {{ t('staff.pollRevealBtn') }}
              </button>
              <button
                type="button"
                class="zune-action"
                :disabled="poll.is_active && !poll.is_closed"
                @click="handlePollToggle(poll, { is_active: true, is_closed: false })"
              >
                canlıya al
              </button>
              <button
                type="button"
                class="zune-action zune-action--muted"
                :disabled="poll.is_closed"
                @click="handlePollToggle(poll, { is_active: false, is_closed: true })"
              >
                kapat
              </button>
              <button
                v-if="!(poll.is_closed && poll.hide_results_until_closed)"
                type="button"
                class="zune-action zune-action--muted"
                @click="handlePollToggle(poll, { hide_results_until_closed: !poll.hide_results_until_closed })"
              >
                {{ poll.hide_results_until_closed ? t('staff.pollRevealBtn') : t('staff.pollHideResultsBtn') }}
              </button>
              <button
                type="button"
                class="zune-action zune-action--danger"
                @click="handleDeletePoll(poll)"
              >
                {{ confirmDeletePollId === poll.id ? 'onayla: sil' : 'sil' }}
              </button>
              <button
                v-if="confirmDeletePollId === poll.id"
                type="button"
                class="zune-action zune-action--muted"
                @click="confirmDeletePollId = null"
              >
                vazgeç
              </button>
            </div>
          </div>

          <h3 class="poll-admin__q">{{ poll.question }}</h3>
          <ul class="poll-admin__opts">
            <li v-for="opt in poll.options" :key="opt.id">
              <span>{{ opt.label }}</span>
              <span class="zune-num">{{ opt.vote_count }} oy</span>
            </li>
          </ul>
        </article>
      </div>
    </div>

    <!-- DESTEK BİLDİRİMLERİ -->
    <div v-if="subTab === 'support'" class="mod-pane">
      <div v-if="tickets.length === 0" class="zune-empty">
        <strong>gelen destek bildirimi yok</strong>
      </div>
      <div v-else class="mod-list">
        <article v-for="t in tickets" :key="t.id" class="mod-row">
          <div class="mod-row__body">
            <div class="mod-row__meta">
              <span
                class="zune-tag"
                :class="t.status === 'resolved' ? 'zune-tag--ok' : t.status === 'in_progress' ? 'zune-tag--live' : 'zune-tag--warn'"
              >
                {{ t.status }}
              </span>
              <span>{{ t.category }}</span>
            </div>
            <p class="mod-row__text">{{ t.note }}</p>
          </div>
          <div class="mod-row__actions">
            <button
              type="button"
              class="zune-action zune-action--muted"
              :disabled="t.status === 'in_progress'"
              @click="handleTicketStatus(t, 'in_progress')"
            >
              işleme al
            </button>
            <button
              type="button"
              class="zune-action"
              :disabled="t.status === 'resolved'"
              @click="handleTicketStatus(t, 'resolved')"
            >
              çözüldü
            </button>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.staff-mod,
.mod-pane {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.qa-subtabs {
  font-size: 0.88rem;
}

.mod-bar-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}

.mod-list {
  display: flex;
  flex-direction: column;
}

.mod-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.2rem;
  flex-wrap: wrap;
  padding: 0.95rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.mod-row__body {
  flex: 1 1 320px;
}

.mod-row__meta {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  font-size: 0.82rem;
  color: var(--text-secondary);
  margin-bottom: 0.3rem;
}

.mod-row__sender {
  color: var(--text-primary);
  font-weight: 400;
}

.mod-row__text {
  margin: 0;
  font-size: 0.98rem;
  color: var(--text-primary);
}

.mod-row__actions {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.poll-create {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.poll-opt-inputs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 0.65rem 1rem;
}

.poll-create__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.poll-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.35rem 0;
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

.poll-admin {
  padding: 1rem 0;
  border-bottom: 1px solid var(--hairline-soft);

  &--live {
    background: var(--surface-1);
    border-left: 3px solid var(--accent-bright);
    border-bottom-color: transparent;
    padding: 1rem;
    margin: 0.35rem 0;
  }
}

.poll-admin__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.5rem;
}

.poll-admin__tags {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.poll-admin__btns {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
}

.poll-admin__q {
  margin: 0 0 0.75rem;
  font-size: 1.18rem;
  font-weight: 300;
}

.poll-admin__opts {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;

  li {
    display: flex;
    justify-content: space-between;
    font-size: 0.88rem;
    color: var(--text-body);
  }
}
</style>
