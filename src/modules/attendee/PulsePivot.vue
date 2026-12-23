<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  submitPulseRating,
  fetchPulseQuestions,
  submitPulseAnswer,
  submitEventFeedback,
  subscribePulseQuestions
} from '@/services/supportService'
import { onBusReconnect } from '@/services/realtimeBus'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const PULSE_STORAGE_KEY = 'medab_pulse_ratings_v1'
const CUSTOM_ANS_KEY = 'medab_pulse_custom_answers_v1'
const SENT_FEEDBACK_KEY = 'medab_event_feedback_sent_v1'

const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()
const { t } = useI18n()

// Oturum puanlama durumu
const ratings = ref(loadJson(PULSE_STORAGE_KEY, {}))
const drafts = ref({})
const comments = ref({})
const savingSlotId = ref(null)

// Staff'ın eklediği özel geri bildirim soruları
const customQuestions = ref([])
const savedCustomAnswers = ref(loadJson(CUSTOM_ANS_KEY, {}))
const customRatingDrafts = ref({})
const customTextDrafts = ref({})
const savingQuestionId = ref(null)

// Genel serbest geri bildirim gönderme
const feedbackBody = ref('')
const feedbackRating = ref(0)
const feedbackAnonymous = ref(false)
const sendingFeedback = ref(false)
const sentFeedbacks = ref(loadJson(SENT_FEEDBACK_KEY, []))

let unsubscribe = null
let unsubReconnect = null
let hiddenAt = 0
let lastResumeLoadAt = 0

function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback))
  } catch {
    return fallback
  }
}

function saveLocalRating(slotId, score, comment) {
  ratings.value = {
    ...ratings.value,
    [slotId]: { rating: score, comment: comment || '', at: new Date().toISOString() }
  }
  try {
    localStorage.setItem(PULSE_STORAGE_KEY, JSON.stringify(ratings.value))
  } catch {
    // ignore
  }
}

function saveLocalCustomAnswer(questionId, rating, answerText) {
  savedCustomAnswers.value = {
    ...savedCustomAnswers.value,
    [questionId]: {
      rating: rating ?? null,
      answer_text: answerText || '',
      at: new Date().toISOString()
    }
  }
  try {
    localStorage.setItem(CUSTOM_ANS_KEY, JSON.stringify(savedCustomAnswers.value))
  } catch {
    // ignore
  }
}

const ratableSlots = computed(() =>
  program.sortedSlots.filter((s) => s.status === 'live' || s.status === 'past')
)

const cfg = computed(() => program.pulseConfig)
const isCheckedIn = computed(() => Boolean(session.registration?.checked_in_at))
const isMealClaimed = computed(() => Boolean(session.registration?.meal_claimed_at))
const ratedCount = computed(() => Object.keys(ratings.value).length)
const customAnsweredCount = computed(() => {
  const activeIds = new Set(customQuestions.value.map((q) => q.id))
  return Object.keys(savedCustomAnswers.value).filter(
    (id) => activeIds.size === 0 || activeIds.has(id)
  ).length
})

// Staff ayarlarına göre dinamik katılım / sertifika koşulları
const attendanceCriteria = computed(() => {
  const items = []
  if (cfg.value.require_checkin) {
    items.push({
      key: 'checkin',
      label: t('pulse.critCheckin'),
      done: isCheckedIn.value,
      statusText: isCheckedIn.value ? t('pulse.approved') : t('pulse.waiting'),
      ratio: isCheckedIn.value ? 1 : 0
    })
  }
  if (cfg.value.require_meal) {
    items.push({
      key: 'meal',
      label: t('pulse.critMeal'),
      done: isMealClaimed.value,
      statusText: isMealClaimed.value ? t('pulse.done') : t('pulse.waiting'),
      ratio: isMealClaimed.value ? 1 : 0
    })
  }
  if (cfg.value.min_session_ratings > 0) {
    const req = cfg.value.min_session_ratings
    const done = ratedCount.value >= req
    items.push({
      key: 'sessions',
      label: t('pulse.critSessions'),
      done,
      statusText: `${Math.min(ratedCount.value, req)} / ${req}`,
      ratio: Math.min(1, ratedCount.value / req)
    })
  }
  if (cfg.value.min_custom_responses > 0) {
    const req = cfg.value.min_custom_responses
    const done = customAnsweredCount.value >= req
    items.push({
      key: 'custom',
      label: t('pulse.critCustom'),
      done,
      statusText: `${Math.min(customAnsweredCount.value, req)} / ${req}`,
      ratio: Math.min(1, customAnsweredCount.value / req)
    })
  }
  return items
})

const certProgress = computed(() => {
  const list = attendanceCriteria.value
  if (list.length === 0) return 100
  const sum = list.reduce((acc, item) => acc + item.ratio, 0)
  return Math.round((sum / list.length) * 100)
})

function selectedScore(slotId) {
  return drafts.value[slotId] ?? ratings.value[slotId]?.rating ?? 0
}

function selectedCustomScore(questionId) {
  return customRatingDrafts.value[questionId] ?? savedCustomAnswers.value[questionId]?.rating ?? 0
}

function currentCustomText(questionId) {
  return customTextDrafts.value[questionId] ?? savedCustomAnswers.value[questionId]?.answer_text ?? ''
}

async function loadQuestions() {
  if (!session.isAttendeeVerified) return
  try {
    customQuestions.value = await fetchPulseQuestions(program.event?.id)
  } catch {
    // sessiz fallback
  }
}

function saveLocalFeedback(entry) {
  sentFeedbacks.value = [entry, ...sentFeedbacks.value].slice(0, 20)
  try {
    localStorage.setItem(SENT_FEEDBACK_KEY, JSON.stringify(sentFeedbacks.value))
  } catch {
    // ignore
  }
}

async function handleSendGeneralFeedback() {
  if (!session.isAttendeeVerified) {
    ui.showToast(t('pulse.toastLoginFirst'), 'warn')
    return
  }

  const clean = feedbackBody.value.trim()
  if (clean.length < 2) {
    ui.showToast(t('pulse.feedbackMinLen'), 'warn')
    return
  }

  const rating = feedbackRating.value >= 1 && feedbackRating.value <= 5 ? feedbackRating.value : null
  const payload = {
    eventId: program.event?.id,
    voterToken: session.effectiveVoterToken,
    body: clean,
    rating,
    isAnonymous: feedbackAnonymous.value
  }

  sendingFeedback.value = true

  if (!queue.isOnline) {
    queue.enqueue('event_feedback', `Geri bildirim: ${clean.slice(0, 28)}`, payload)
    saveLocalFeedback({
      id: `local-${Date.now()}`,
      body: clean,
      rating,
      is_anonymous: feedbackAnonymous.value,
      queued: true,
      created_at: new Date().toISOString()
    })
    feedbackBody.value = ''
    feedbackRating.value = 0
    sendingFeedback.value = false
    ui.showToast(t('pulse.feedbackQueued'), 'warn')
    return
  }

  try {
    const res = await submitEventFeedback(program.event?.id, payload)
    if (res?.ok === false) {
      ui.showToast(res.message || t('pulse.feedbackErr'), 'warn')
    } else {
      saveLocalFeedback({
        id: res?.feedback?.id || `sent-${Date.now()}`,
        body: clean,
        rating,
        is_anonymous: feedbackAnonymous.value,
        queued: false,
        created_at: res?.feedback?.created_at || new Date().toISOString()
      })
      feedbackBody.value = ''
      feedbackRating.value = 0
      ui.showToast(t('pulse.feedbackSent'), 'success')
    }
  } catch {
    queue.enqueue('event_feedback', `Geri bildirim: ${clean.slice(0, 28)}`, payload)
    saveLocalFeedback({
      id: `local-${Date.now()}`,
      body: clean,
      rating,
      is_anonymous: feedbackAnonymous.value,
      queued: true,
      created_at: new Date().toISOString()
    })
    feedbackBody.value = ''
    feedbackRating.value = 0
    ui.showToast(t('pulse.feedbackQueued'), 'warn')
  } finally {
    sendingFeedback.value = false
  }
}

async function handleSaveCustomAnswer(q) {
  if (!session.isAttendeeVerified) {
    ui.showToast(t('pulse.toastLoginFirst'), 'warn')
    return
  }

  const rating = q.question_type === 'rating_5' ? selectedCustomScore(q.id) : null
  const answerText = String(currentCustomText(q.id) || '').trim()

  if (q.question_type === 'rating_5' && (!rating || rating < 1 || rating > 5)) {
    ui.showToast('lütfen 1 ile 5 arasında bir puan seçin', 'warn')
    return
  }
  if ((q.question_type === 'open_text' || q.question_type === 'single_choice') && !answerText) {
    ui.showToast('lütfen yanıtınızı yazın veya seçin', 'warn')
    return
  }

  const payload = {
    eventId: program.event?.id,
    questionId: q.id,
    voterToken: session.effectiveVoterToken,
    rating,
    answerText
  }

  savingQuestionId.value = q.id

  if (!queue.isOnline) {
    queue.enqueue('pulse_answer', `Geri bildirim yanıtı: ${q.prompt.slice(0, 28)}`, payload)
    saveLocalCustomAnswer(q.id, rating, answerText)
    savingQuestionId.value = null
    ui.showToast('çevrimdışı mod: yanıtınız kuyruğa alındı', 'warn')
    return
  }

  try {
    const res = await submitPulseAnswer(program.event?.id, payload)
    if (res?.ok === false) {
      ui.showToast(res.message || 'yanıt kaydedilemedi', 'warn')
    } else {
      saveLocalCustomAnswer(q.id, rating, answerText)
      ui.showToast(res?.message || 'yanıtınız kaydedildi', 'success')
    }
  } catch {
    queue.enqueue('pulse_answer', `Geri bildirim yanıtı: ${q.prompt.slice(0, 28)}`, payload)
    saveLocalCustomAnswer(q.id, rating, answerText)
    ui.showToast('bağlantı yok: yanıtınız kuyruğa eklendi', 'warn')
  } finally {
    savingQuestionId.value = null
  }
}

async function handleSavePulse(slot) {
  if (!session.isAttendeeVerified) {
    ui.showToast(t('pulse.toastLoginFirst'), 'warn')
    return
  }
  const score = selectedScore(slot.id)
  if (!score) {
    ui.showToast('lütfen 1 ile 5 arasında bir puan seçin', 'warn')
    return
  }

  const comment = (comments.value[slot.id] ?? ratings.value[slot.id]?.comment ?? '').trim()
  const payload = {
    eventId: program.event?.id,
    slotId: slot.id,
    voterToken: session.effectiveVoterToken,
    rating: score,
    comment
  }

  savingSlotId.value = slot.id

  if (!queue.isOnline) {
    queue.enqueue('pulse_rating', `Değerlendirme: ${slot.title.slice(0, 28)} (${score}/5)`, payload)
    saveLocalRating(slot.id, score, comment)
    savingSlotId.value = null
    ui.showToast('çevrimdışı mod: puanınız kuyruğa alındı', 'warn')
    return
  }

  try {
    const res = await submitPulseRating(program.event?.id, payload)
    saveLocalRating(slot.id, score, comment)
    ui.showToast(res?.message || 'oturum puanınız kaydedildi', 'success')
  } catch {
    queue.enqueue('pulse_rating', `Değerlendirme: ${slot.title.slice(0, 28)} (${score}/5)`, payload)
    saveLocalRating(slot.id, score, comment)
    ui.showToast('bağlantı yok: puanınız kuyruğa eklendi', 'warn')
  } finally {
    savingSlotId.value = null
  }
}

function handleRealtimePulsePing(payload = {}) {
  // Silinen veya gizlenen geri bildirim sorusunu 0 DB sorgusuyla anında kaldır
  if (payload?.action === 'deleted' && payload?.questionId) {
    customQuestions.value = customQuestions.value.filter((q) => q.id !== payload.questionId)
    return
  }
  if (payload?.action === 'updated' && payload?.questionId && payload.is_active === false) {
    customQuestions.value = customQuestions.value.filter((q) => q.id !== payload.questionId)
    return
  }
  loadQuestions()
}

function startSub() {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  if (!session.isAttendeeVerified || !program.event?.id) return
  unsubscribe = subscribePulseQuestions(program.event.id, handleRealtimePulsePing)
}

function handleVisibilityResume() {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now()
    return
  }
  if (!session.isAttendeeVerified) return
  const now = Date.now()
  if (hiddenAt && now - hiddenAt >= 1500 && now - lastResumeLoadAt >= 2000) {
    lastResumeLoadAt = now
    loadQuestions()
  }
  hiddenAt = 0
}

watch(
  [() => session.isAttendeeVerified, () => program.event?.id],
  ([verified, eventId], [prevVerified, prevEventId]) => {
    if (verified && eventId) {
      if (!prevVerified || eventId !== prevEventId) {
        loadQuestions()
        startSub()
      }
    } else if (!verified) {
      customQuestions.value = []
      if (unsubscribe) {
        unsubscribe()
        unsubscribe = null
      }
    }
  }
)

onMounted(async () => {
  document.addEventListener('visibilitychange', handleVisibilityResume)
  unsubReconnect = onBusReconnect(() => {
    if (session.isAttendeeVerified) {
      loadQuestions()
    }
  })
  if (session.isAttendeeVerified) {
    await loadQuestions()
    startSub()
  }
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityResume)
  if (unsubscribe) unsubscribe()
  if (unsubReconnect) unsubReconnect()
})
</script>

<template>
  <section class="pulse-pivot">
    <div v-if="!session.isAttendeeVerified" class="zune-gate">
      <h2 class="zune-heading">{{ t('common.loginRequired') }}</h2>
      <p class="zune-gate__desc">
        {{ t('pulse.gateDesc') }}
      </p>
      <div>
        <button
          type="button"
          class="zune-btn zune-btn--primary"
          @click="ui.setActivePivot('yaka-karti')"
        >
          {{ t('common.goLogin') }}
        </button>
      </div>
    </div>

    <template v-else>
      <!-- Dinamik Katılım / Sertifika Takibi (Staff tarafından yapılandırılır) -->
      <div v-if="cfg.show_certificate_card" class="cert-summary">
        <div class="cert-summary__top">
          <div>
            <span class="zune-label">
              {{ cfg.certificate_enabled ? t('pulse.certLabel') : t('pulse.attendanceLabel') }}
            </span>
            <h2 class="zune-heading">
              {{
                certProgress >= 100
                  ? (cfg.certificate_enabled ? t('pulse.certReady') : t('pulse.attendanceReady'))
                  : t('pulse.certProgress')
              }}
            </h2>
          </div>
          <span class="cert-pct zune-num">{{ certProgress }}%</span>
        </div>

        <div class="cert-track">
          <div class="cert-track__fill" :style="{ width: `${certProgress}%` }" />
        </div>

        <div v-if="attendanceCriteria.length > 0" class="cert-rows">
          <div v-for="item in attendanceCriteria" :key="item.key" class="cert-row">
            <span>{{ item.label }}</span>
            <span class="zune-tag zune-num" :class="item.done ? 'zune-tag--ok' : 'zune-tag--warn'">
              {{ item.statusText }}
            </span>
          </div>
        </div>
        <p v-else class="zune-label">{{ t('pulse.noCriteria') }}</p>

        <div class="zune-rule" />
      </div>

      <!-- Genel Geri Bildirim Gönderme -->
      <form
        v-if="cfg.feedback_enabled !== false"
        class="feedback-compose"
        @submit.prevent="handleSendGeneralFeedback"
      >
        <h3 class="zune-subhead">{{ t('pulse.generalTitle') }}</h3>
        <p class="feedback-compose__desc">{{ t('pulse.generalDesc') }}</p>

        <div class="feedback-compose__rating">
          <span class="zune-label">{{ t('pulse.optionalRating') }}</span>
          <div class="rating-strip" role="group">
            <button
              v-for="n in 5"
              :key="n"
              type="button"
              class="rating-sq zune-num"
              :class="{ 'is-active': feedbackRating >= n }"
              @click="feedbackRating = feedbackRating === n ? 0 : n"
            >
              {{ n }}
            </button>
          </div>
        </div>

        <textarea
          v-model="feedbackBody"
          class="zune-textarea"
          maxlength="1000"
          :placeholder="t('pulse.generalPlaceholder')"
        />

        <div class="feedback-compose__foot">
          <button
            type="button"
            class="zune-action"
            :class="{ 'zune-action--muted': !feedbackAnonymous }"
            @click="feedbackAnonymous = !feedbackAnonymous"
          >
            {{ feedbackAnonymous ? t('qa.anonOn') : t('qa.anonOff') }}
          </button>

          <button
            type="submit"
            class="zune-btn zune-btn--primary zune-btn--sm"
            :disabled="sendingFeedback"
          >
            {{ sendingFeedback ? t('common.sending') : t('pulse.sendFeedback') }}
          </button>
        </div>

        <div v-if="sentFeedbacks.length > 0" class="sent-feedbacks">
          <span class="zune-label">{{ t('pulse.sentFeedbacksTitle') }}</span>
          <article v-for="fb in sentFeedbacks" :key="fb.id" class="sent-fb-row">
            <div class="sent-fb-row__meta">
              <span v-if="fb.rating" class="zune-tag zune-tag--ok zune-num">{{ fb.rating }}/5</span>
              <span class="zune-tag" :class="fb.queued ? 'zune-tag--warn' : 'zune-tag--ok'">
                {{ fb.queued ? t('support.queued') : t('support.delivered') }}
              </span>
            </div>
            <p class="sent-fb-row__body">{{ fb.body }}</p>
          </article>
        </div>

        <div class="zune-rule" />
      </form>

      <!-- Staff Tarafından Eklenen Özel Geri Bildirim Soruları -->
      <div v-if="cfg.feedback_enabled !== false && customQuestions.length > 0" class="custom-section">
        <h3 class="zune-subhead">{{ t('pulse.customTitle') }}</h3>

        <article v-for="q in customQuestions" :key="q.id" class="pulse-row">
          <div class="pulse-row__meta">
            <span class="zune-label">
              {{ q.is_required ? t('pulse.requiredQ') : t('pulse.feedbackQ') }}
            </span>
            <span v-if="savedCustomAnswers[q.id]" class="zune-tag zune-tag--ok zune-num">
              {{ t('pulse.answered') }}
              <template v-if="savedCustomAnswers[q.id].rating">
                · {{ savedCustomAnswers[q.id].rating }}/5
              </template>
            </span>
          </div>

          <h4 class="pulse-row__title">{{ q.prompt }}</h4>

          <!-- 5'li Puanlı Soru -->
          <template v-if="q.question_type === 'rating_5'">
            <div class="rating-strip" role="group">
              <button
                v-for="n in 5"
                :key="n"
                type="button"
                class="rating-sq zune-num"
                :class="{ 'is-active': selectedCustomScore(q.id) >= n }"
                @click="customRatingDrafts[q.id] = n"
              >
                {{ n }}
              </button>
            </div>
            <div class="pulse-row__foot">
              <input
                :value="currentCustomText(q.id)"
                class="zune-input"
                type="text"
                maxlength="300"
                :placeholder="t('pulse.optionalNote')"
                @input="customTextDrafts[q.id] = $event.target.value"
              />
              <button
                type="button"
                class="zune-btn zune-btn--primary zune-btn--sm"
                :disabled="savingQuestionId === q.id"
                @click="handleSaveCustomAnswer(q)"
              >
                {{ savingQuestionId === q.id ? '...' : t('common.send') }}
              </button>
            </div>
          </template>

          <!-- Açık Uçlu Soru -->
          <template v-else-if="q.question_type === 'open_text'">
            <textarea
              :value="currentCustomText(q.id)"
              class="zune-textarea"
              maxlength="600"
              :placeholder="t('pulse.openPlaceholder')"
              @input="customTextDrafts[q.id] = $event.target.value"
            />
            <div class="custom-submit-row">
              <button
                type="button"
                class="zune-btn zune-btn--primary zune-btn--sm"
                :disabled="savingQuestionId === q.id"
                @click="handleSaveCustomAnswer(q)"
              >
                {{ savingQuestionId === q.id ? '...' : t('pulse.sendAnswer') }}
              </button>
            </div>
          </template>

          <!-- Seçenekli Soru -->
          <template v-else-if="q.question_type === 'single_choice'">
            <div class="choice-list">
              <button
                v-for="opt in q.options || []"
                :key="opt"
                type="button"
                class="choice-btn"
                :class="{ 'is-active': currentCustomText(q.id) === opt }"
                @click="customTextDrafts[q.id] = opt"
              >
                {{ opt }}
              </button>
            </div>
            <div class="custom-submit-row">
              <button
                type="button"
                class="zune-btn zune-btn--primary zune-btn--sm"
                :disabled="savingQuestionId === q.id"
                @click="handleSaveCustomAnswer(q)"
              >
                {{ savingQuestionId === q.id ? '...' : t('pulse.sendChoice') }}
              </button>
            </div>
          </template>
        </article>

        <div class="zune-rule" />
      </div>

      <!-- Oturum Sonu Puanlama -->
      <h3 class="zune-subhead">{{ t('pulse.sessionsTitle') }}</h3>

      <div v-if="ratableSlots.length === 0" class="zune-empty">
        <strong>{{ t('pulse.sessionsEmptyTitle') }}</strong>
        {{ t('pulse.sessionsEmptyDesc') }}
      </div>

      <div v-else class="pulse-list">
        <article v-for="slot in ratableSlots" :key="slot.id" class="pulse-row">
          <div class="pulse-row__meta">
            <span class="zune-label zune-num">{{ slot.time_label }}</span>
            <span v-if="ratings[slot.id]" class="zune-tag zune-tag--ok zune-num">
              {{ t('pulse.rated') }} · {{ ratings[slot.id].rating }}/5
            </span>
          </div>

          <h4 class="pulse-row__title">{{ slot.title }}</h4>
          <p class="pulse-row__speaker">{{ slot.speaker || 'MedAB' }}</p>

          <div class="rating-strip" role="group">
            <button
              v-for="n in 5"
              :key="n"
              type="button"
              class="rating-sq zune-num"
              :class="{ 'is-active': selectedScore(slot.id) >= n }"
              @click="drafts[slot.id] = n"
            >
              {{ n }}
            </button>
          </div>

          <div class="pulse-row__foot">
            <input
              v-model="comments[slot.id]"
              class="zune-input"
              type="text"
              maxlength="240"
              :placeholder="ratings[slot.id]?.comment || t('pulse.optionalNote')"
            />
            <button
              type="button"
              class="zune-btn zune-btn--primary zune-btn--sm"
              :disabled="savingSlotId === slot.id"
              @click="handleSavePulse(slot)"
            >
              {{ savingSlotId === slot.id ? '...' : t('common.send') }}
            </button>
          </div>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped lang="scss">
.pulse-pivot {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.cert-summary__top {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.cert-pct {
  font-size: 2.3rem;
  font-weight: 300;
  line-height: 1;
  color: var(--accent-bright);
}

.cert-track {
  margin: 0.9rem 0 1rem;
  height: 5px;
  background: var(--surface-1);
}

.cert-track__fill {
  height: 100%;
  background: var(--accent);
  transition: width 0.35s var(--ease-zune);
}

.cert-rows {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.cert-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.9rem;
  color: var(--text-body);
}

.custom-section,
.pulse-list {
  display: flex;
  flex-direction: column;
}

.pulse-row {
  padding: 1rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.pulse-row__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.3rem;
}

.pulse-row__title {
  margin: 0 0 0.55rem;
  font-size: 1.15rem;
  font-weight: 300;
}

.pulse-row__speaker {
  margin: -0.35rem 0 0.85rem;
  font-size: 0.84rem;
  color: var(--text-secondary);
}

.rating-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.35rem;
  margin-bottom: 0.75rem;
  max-width: 320px;
}

.rating-sq {
  height: 38px;
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 0.96rem;
  font-weight: 300;

  &.is-active {
    background: var(--accent);
    color: #ffffff;
  }
}

.pulse-row__foot {
  display: flex;
  align-items: flex-end;
  gap: 0.75rem;
}

.custom-submit-row {
  margin-top: 0.75rem;
}

.choice-list {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.choice-btn {
  text-align: left;
  padding: 0.7rem 0.85rem;
  background: var(--surface-1);
  color: var(--text-body);
  font-size: 0.94rem;
  transition: background-color 0.14s ease, color 0.14s ease;

  &:hover {
    background: var(--surface-2);
    color: var(--text-primary);
  }

  &.is-active {
    background: var(--accent);
    color: #ffffff;
  }
}

.zune-gate {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.zune-gate__desc {
  margin: 0;
  font-size: 0.92rem;
  color: var(--text-body);
  max-width: 460px;
}

.feedback-compose {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.feedback-compose__desc {
  margin: -0.35rem 0 0;
  font-size: 0.86rem;
  color: var(--text-secondary);
}

.feedback-compose__rating {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.feedback-compose__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.sent-feedbacks {
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.sent-fb-row {
  padding: 0.65rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.sent-fb-row__meta {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin-bottom: 0.25rem;
}

.sent-fb-row__body {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text-body);
}
</style>
