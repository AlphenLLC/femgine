<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  fetchPulseQuestions,
  createPulseQuestion,
  updatePulseQuestion,
  deletePulseQuestion,
  fetchPulseAnswers,
  fetchEventFeedback,
  deleteEventFeedback,
  subscribePulseQuestions
} from '@/services/supportService'
import { onBusReconnect } from '@/services/realtimeBus'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const program = useProgramStore()
const ui = useUiStore()
const { t, locale, dateLocale } = useI18n()

const activePane = ref('send') // 'send' | 'inbox'
const questionFormOpen = ref(true)

// Özel Geri Bildirim Sorusu Oluşturma
const questionType = ref('rating_5') // 'rating_5' | 'open_text' | 'single_choice'
const promptInput = ref('')
const choiceOptions = ref(['', '', ''])
const isRequired = ref(false)
const creating = ref(false)

// Liste, Yanıtlar & Genel Geri Bildirimler
const questions = ref([])
const answers = ref([])
const feedbacks = ref([])
const expandedId = ref(null)
const confirmDeleteId = ref(null)
const confirmDeleteFeedbackId = ref(null)

let unsub = null
let unsubReconnect = null

const answersByQuestion = computed(() => {
  const map = {}
  for (const ans of answers.value) {
    if (!map[ans.question_id]) map[ans.question_id] = []
    map[ans.question_id].push(ans)
  }
  return map
})

function questionTypeLabel(type) {
  if (locale.value === 'en') {
    if (type === 'rating_5') return '5-point rating'
    if (type === 'open_text') return 'open text'
    if (type === 'single_choice') return 'multiple choice'
    return type
  }
  if (type === 'rating_5') return "5'li puanlı"
  if (type === 'open_text') return 'açık uçlu'
  if (type === 'single_choice') return 'seçenekli'
  return type
}

function averageRating(questionId) {
  const list = (answersByQuestion.value[questionId] || []).filter((a) => a.rating != null)
  if (!list.length) return null
  const avg = list.reduce((sum, a) => sum + Number(a.rating), 0) / list.length
  return avg.toFixed(1)
}

function addChoiceOption() {
  if (choiceOptions.value.length < 6) {
    choiceOptions.value.push('')
  }
}

async function handleCreateQuestion() {
  creating.value = true
  try {
    await createPulseQuestion(program.event?.id, {
      prompt: promptInput.value,
      questionType: questionType.value,
      options: choiceOptions.value,
      isRequired: isRequired.value
    })
    promptInput.value = ''
    choiceOptions.value = ['', '', '']
    isRequired.value = false
    questionFormOpen.value = false
    await loadAll()
    ui.showToast(
      locale.value === 'en'
        ? 'feedback prompt published to attendees'
        : 'geri bildirim katılımcılara gönderildi',
      'success'
    )
  } catch (err) {
    ui.showToast(err?.message || 'soru eklenemedi', 'error')
  } finally {
    creating.value = false
  }
}

async function handleToggleActive(q) {
  try {
    await updatePulseQuestion(q.id, { is_active: !q.is_active })
    q.is_active = !q.is_active
    ui.showToast(q.is_active ? 'soru katılımcılara açıldı' : 'soru gizlendi', 'info', 2000)
  } catch (err) {
    ui.showToast(err?.message || 'soru durumu değiştirilemedi', 'error')
  }
}

async function handleDeleteQuestion(q) {
  if (confirmDeleteId.value !== q.id) {
    confirmDeleteId.value = q.id
    return
  }
  try {
    await deletePulseQuestion(q.id, q.event_id || program.event?.id)
    confirmDeleteId.value = null
    await loadAll()
    ui.showToast('geri bildirim sorusu silindi', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'soru silinemedi', 'error')
  }
}

async function handleDeleteFeedback(fb) {
  if (confirmDeleteFeedbackId.value !== fb.id) {
    confirmDeleteFeedbackId.value = fb.id
    return
  }
  try {
    await deleteEventFeedback(fb.id)
    confirmDeleteFeedbackId.value = null
    feedbacks.value = feedbacks.value.filter((item) => item.id !== fb.id)
    ui.showToast('geri bildirim silindi', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'geri bildirim silinemedi', 'error')
  }
}

function formatTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString(dateLocale.value, {
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return ''
  }
}

async function loadAll() {
  try {
    const [qs, ans, fbs] = await Promise.all([
      fetchPulseQuestions(program.event?.id, { includeAll: true }),
      fetchPulseAnswers(program.event?.id),
      fetchEventFeedback(program.event?.id)
    ])
    questions.value = qs
    answers.value = ans
    feedbacks.value = fbs
    if (qs.length > 0 && !promptInput.value.trim()) {
      questionFormOpen.value = false
    }
  } catch (err) {
    ui.showToast(err?.message || 'geri bildirim verileri yüklenemedi', 'error')
  }
}

function startSub() {
  if (unsub) {
    unsub()
    unsub = null
  }
  const eventId = program.event?.id
  if (!eventId) return
  unsub = subscribePulseQuestions(eventId, loadAll, { forStaff: true })
}

watch(
  () => program.event?.id,
  (eventId, prevId) => {
    if (eventId && eventId !== prevId) {
      loadAll()
      startSub()
    }
  }
)

onMounted(async () => {
  unsubReconnect = onBusReconnect(() => loadAll())
  await loadAll()
  startSub()
})

onUnmounted(() => {
  if (unsub) unsub()
  if (unsubReconnect) unsubReconnect()
})
</script>

<template>
  <section class="staff-pulse">
    <!-- Geri Bildirim Merkezi: Gönderilenler & Oluştur | Gelen Yorumlar -->
    <div class="zune-tabs">
      <button
        type="button"
        class="zune-tab zune-num"
        :class="{ 'is-active': activePane === 'send' }"
        @click="activePane = 'send'"
      >
        {{ locale === 'en' ? `send feedback (${questions.length})` : `geri bildirim gönder (${questions.length})` }}
      </button>
      <button
        type="button"
        class="zune-tab zune-num"
        :class="{ 'is-active': activePane === 'inbox' }"
        @click="activePane = 'inbox'"
      >
        {{ locale === 'en' ? `attendee notes (${feedbacks.length})` : `gelen yorumlar (${feedbacks.length})` }}
      </button>
    </div>

    <!-- 1. Gelen Serbest Katılımcı Yorumları -->
    <div v-if="activePane === 'inbox'" class="pulse-section">
      <div class="pulse-section__head">
        <h3 class="zune-subhead">
          {{ locale === 'en' ? `general feedback (${feedbacks.length})` : `gelen genel geri bildirimler (${feedbacks.length})` }}
        </h3>
        <button type="button" class="zune-action zune-action--muted" @click="loadAll">
          {{ t('common.refresh') }}
        </button>
      </div>

      <div v-if="feedbacks.length === 0" class="zune-empty">
        <strong>{{ locale === 'en' ? 'no general feedback yet' : 'henüz genel geri bildirim gelmedi' }}</strong>
        {{ locale === 'en'
          ? 'Feedback sent by attendees from the Feedback screen will appear here live.'
          : 'Katılımcıların Geri Bildirim ekranından gönderdiği notlar burada anlık olarak görünür.' }}
      </div>

      <div v-else class="q-list">
        <article v-for="fb in feedbacks" :key="fb.id" class="q-row">
          <div class="q-row__top">
            <div class="q-row__meta">
              <span class="fb-sender">{{ fb.sender_name || fb.voter_token }}</span>
              <span class="zune-tag" :class="fb.is_anonymous ? 'zune-tag--warn' : ''">
                {{ fb.is_anonymous ? t('staff.modQaAnonYes') : t('staff.modQaAnonNo') }}
              </span>
              <span v-if="fb.rating != null" class="zune-tag zune-tag--ok zune-num">
                {{ fb.rating }}/5
              </span>
              <span class="zune-label zune-num">{{ formatTime(fb.created_at) }}</span>
            </div>

            <div class="q-row__actions">
              <button
                type="button"
                class="zune-action zune-action--danger"
                @click="handleDeleteFeedback(fb)"
              >
                {{ confirmDeleteFeedbackId === fb.id ? t('common.confirmDelete') : t('common.delete') }}
              </button>
              <button
                v-if="confirmDeleteFeedbackId === fb.id"
                type="button"
                class="zune-action zune-action--muted"
                @click="confirmDeleteFeedbackId = null"
              >
                {{ t('common.cancel') }}
              </button>
            </div>
          </div>

          <p class="fb-body">{{ fb.body }}</p>
        </article>
      </div>
    </div>

    <!-- 2. Geri Bildirim Oluştur, Gönder & Yanıtları Gör -->
    <div v-else class="pulse-section">
      <div class="pulse-section__head">
        <h3 class="zune-subhead">
          {{ locale === 'en' ? 'create & send to attendees' : 'katılımcılara geri bildirim gönder' }}
        </h3>
        <div class="q-row__actions">
          <button
            type="button"
            class="zune-action"
            @click="questionFormOpen = !questionFormOpen"
          >
            {{ questionFormOpen ? t('common.close') : (locale === 'en' ? '+ new feedback' : '+ yeni geri bildirim') }}
          </button>
          <button type="button" class="zune-action zune-action--muted" @click="loadAll">
            {{ t('common.refresh') }}
          </button>
        </div>
      </div>

      <form v-if="questionFormOpen" class="pulse-section" @submit.prevent="handleCreateQuestion">
        <div class="zune-tabs">
          <button
            type="button"
            class="zune-tab"
            :class="{ 'is-active': questionType === 'rating_5' }"
            @click="questionType = 'rating_5'"
          >
            {{ locale === 'en' ? '5-point rating' : "5'li puanlı" }}
          </button>
          <button
            type="button"
            class="zune-tab"
            :class="{ 'is-active': questionType === 'open_text' }"
            @click="questionType = 'open_text'"
          >
            {{ locale === 'en' ? 'open text' : 'açık uçlu' }}
          </button>
          <button
            type="button"
            class="zune-tab"
            :class="{ 'is-active': questionType === 'single_choice' }"
            @click="questionType = 'single_choice'"
          >
            {{ locale === 'en' ? 'multiple choice' : 'seçenekli' }}
          </button>
        </div>

        <input
          v-model="promptInput"
          class="zune-input"
          type="text"
          maxlength="400"
          :placeholder="locale === 'en' ? 'Feedback prompt (e.g. How was today’s session?)' : 'geri bildirim sorusu (ör: söyleşiyi genel olarak nasıl buldunuz?)'"
          required
        />

        <div v-if="questionType === 'single_choice'" class="choice-inputs">
          <input
            v-for="(_, idx) in choiceOptions"
            :key="idx"
            v-model="choiceOptions[idx]"
            class="zune-input"
            type="text"
            :placeholder="locale === 'en' ? `option ${idx + 1}` : `seçenek ${idx + 1}`"
          />
          <button type="button" class="zune-action zune-action--muted" @click="addChoiceOption">
            {{ locale === 'en' ? '+ add option' : '+ seçenek ekle' }}
          </button>
        </div>

        <div class="create-foot">
          <button
            type="button"
            class="zune-action"
            :class="{ 'zune-action--muted': !isRequired }"
            @click="isRequired = !isRequired"
          >
            {{ locale === 'en' ? (isRequired ? 'required: yes' : 'required: no') : (isRequired ? 'zorunlu: evet' : 'zorunlu: hayır') }}
          </button>

          <button type="submit" class="zune-btn zune-btn--primary zune-btn--sm" :disabled="creating">
            {{ creating ? '...' : locale === 'en' ? 'send to attendees' : 'katılımcılara gönder' }}
          </button>
        </div>

        <div class="zune-rule" />
      </form>

      <div v-if="questions.length === 0 && !questionFormOpen" class="zune-empty">
        <strong>{{ locale === 'en' ? 'no custom feedback questions yet' : 'henüz özel geri bildirim sorusu eklenmedi' }}</strong>
        {{ locale === 'en'
          ? 'Tap "+ add question" above to publish a 5-point rating, open text, or choice question.'
          : 'Yukarıdaki "+ soru ekle" düğmesiyle 5\'li puanlı, açık uçlu veya seçenekli soru yayınlayabilirsiniz.' }}
      </div>

      <div v-else class="q-list">
        <article
          v-for="q in questions"
          :key="q.id"
          class="q-row"
          :class="{ 'is-paused': !q.is_active }"
        >
          <div class="q-row__top">
            <div class="q-row__meta">
              <span class="zune-tag" :class="q.is_active ? 'zune-tag--live' : ''">
                {{ questionTypeLabel(q.question_type) }}
              </span>
              <span v-if="q.is_required" class="zune-tag zune-tag--warn">zorunlu</span>
              <span class="zune-label zune-num">
                {{ (answersByQuestion[q.id] || []).length }} yanıt
                <template v-if="q.question_type === 'rating_5' && averageRating(q.id)">
                  · ort {{ averageRating(q.id) }}/5
                </template>
              </span>
            </div>

            <div class="q-row__actions">
              <button
                type="button"
                class="zune-action zune-action--muted"
                @click="expandedId = expandedId === q.id ? null : q.id"
              >
                {{ expandedId === q.id ? 'yanıtları gizle' : 'yanıtları gör' }}
              </button>
              <button
                type="button"
                class="zune-action"
                @click="handleToggleActive(q)"
              >
                {{ q.is_active ? 'gizle' : 'yayınla' }}
              </button>
              <button
                type="button"
                class="zune-action zune-action--danger"
                @click="handleDeleteQuestion(q)"
              >
                {{ confirmDeleteId === q.id ? t('common.confirmDelete') : t('common.delete') }}
              </button>
              <button
                v-if="confirmDeleteId === q.id"
                type="button"
                class="zune-action zune-action--muted"
                @click="confirmDeleteId = null"
              >
                {{ t('common.cancel') }}
              </button>
            </div>
          </div>

          <h4 class="q-row__prompt">{{ q.prompt }}</h4>

          <div v-if="expandedId === q.id" class="ans-list">
            <div v-if="(answersByQuestion[q.id] || []).length === 0" class="zune-label">
              henüz yanıt gelmedi.
            </div>
            <div
              v-for="ans in answersByQuestion[q.id] || []"
              :key="ans.id"
              class="ans-item"
            >
              <span class="zune-label zune-num">{{ ans.voter_token }}</span>
              <span v-if="ans.rating != null" class="zune-tag zune-tag--ok zune-num">
                {{ ans.rating }}/5
              </span>
              <span v-if="ans.answer_text" class="ans-item__text">{{ ans.answer_text }}</span>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.staff-pulse,
.pulse-section {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.pulse-section__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.choice-inputs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 0.55rem 0.9rem;
  align-items: center;
}

.create-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.q-list {
  display: flex;
  flex-direction: column;
}

.q-row {
  padding: 0.95rem 0;
  border-bottom: 1px solid var(--hairline-soft);

  &.is-paused {
    opacity: 0.55;
  }
}

.q-row__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  flex-wrap: wrap;
  margin-bottom: 0.35rem;
}

.q-row__meta,
.q-row__actions {
  display: inline-flex;
  align-items: center;
  gap: 0.85rem;
  flex-wrap: wrap;
}

.q-row__prompt {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 300;
  color: var(--text-primary);
}

.ans-list {
  margin-top: 0.75rem;
  padding-left: 0.85rem;
  border-left: 2px solid var(--hairline);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.ans-item {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
  flex-wrap: wrap;
  font-size: 0.86rem;
}

.ans-item__text {
  color: var(--text-body);
}

.fb-sender {
  font-size: 0.88rem;
  color: var(--text-primary);
}

.fb-body {
  margin: 0.2rem 0 0;
  font-size: 0.96rem;
  color: var(--text-body);
  white-space: pre-wrap;
}
</style>
