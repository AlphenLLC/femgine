<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  submitPulseRating,
  fetchPulseQuestions,
  submitPulseAnswer,
  subscribePulseQuestions
} from '@/services/supportService'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'

const PULSE_STORAGE_KEY = 'medab_pulse_ratings_v1'
const CUSTOM_ANS_KEY = 'medab_pulse_custom_answers_v1'

const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()

// Oturum puanlama durumu
const ratings = ref(loadJson(PULSE_STORAGE_KEY, {}))
const drafts = ref({})
const comments = ref({})
const savingSlotId = ref(null)

// Staff'ın eklediği özel nabız soruları
const customQuestions = ref([])
const savedCustomAnswers = ref(loadJson(CUSTOM_ANS_KEY, {}))
const customRatingDrafts = ref({})
const customTextDrafts = ref({})
const savingQuestionId = ref(null)

let unsubscribe = null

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
      label: 'kapı qr giriş yoklaması',
      done: isCheckedIn.value,
      statusText: isCheckedIn.value ? 'onaylandı' : 'bekliyor',
      ratio: isCheckedIn.value ? 1 : 0
    })
  }
  if (cfg.value.require_meal) {
    items.push({
      key: 'meal',
      label: 'yemek / ikram yoklaması',
      done: isMealClaimed.value,
      statusText: isMealClaimed.value ? 'tamamlandı' : 'bekliyor',
      ratio: isMealClaimed.value ? 1 : 0
    })
  }
  if (cfg.value.min_session_ratings > 0) {
    const req = cfg.value.min_session_ratings
    const done = ratedCount.value >= req
    items.push({
      key: 'sessions',
      label: 'oturum sonu değerlendirme',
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
      label: 'nabız sorusu yanıtı',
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

async function handleSaveCustomAnswer(q) {
  if (!session.isAttendeeVerified) {
    ui.showToast('yanıt vermek için önce yaka kartı kodunuzla giriş yapın', 'warn')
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
    queue.enqueue('pulse_answer', `Nabız yanıtı: ${q.prompt.slice(0, 28)}`, payload)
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
    queue.enqueue('pulse_answer', `Nabız yanıtı: ${q.prompt.slice(0, 28)}`, payload)
    saveLocalCustomAnswer(q.id, rating, answerText)
    ui.showToast('bağlantı yok: yanıtınız kuyruğa eklendi', 'warn')
  } finally {
    savingQuestionId.value = null
  }
}

async function handleSavePulse(slot) {
  if (!session.isAttendeeVerified) {
    ui.showToast('oturum puanlamak için önce yaka kartı kodunuzla giriş yapın', 'warn')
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
    queue.enqueue('pulse_rating', `Nabız: ${slot.title.slice(0, 28)} (${score}/5)`, payload)
    saveLocalRating(slot.id, score, comment)
    savingSlotId.value = null
    ui.showToast('çevrimdışı mod: nabız puanınız kuyruğa alındı', 'warn')
    return
  }

  try {
    const res = await submitPulseRating(program.event?.id, payload)
    saveLocalRating(slot.id, score, comment)
    ui.showToast(res?.message || 'oturum nabzı kaydedildi', 'success')
  } catch {
    queue.enqueue('pulse_rating', `Nabız: ${slot.title.slice(0, 28)} (${score}/5)`, payload)
    saveLocalRating(slot.id, score, comment)
    ui.showToast('bağlantı yok: puanınız kuyruğa eklendi', 'warn')
  } finally {
    savingSlotId.value = null
  }
}

function startSub() {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  if (!session.isAttendeeVerified) return
  unsubscribe = subscribePulseQuestions(program.event?.id, loadQuestions)
}

watch(
  () => session.isAttendeeVerified,
  (verified) => {
    if (verified) {
      loadQuestions()
      startSub()
    } else {
      customQuestions.value = []
      if (unsubscribe) {
        unsubscribe()
        unsubscribe = null
      }
    }
  }
)

onMounted(async () => {
  if (session.isAttendeeVerified) {
    await loadQuestions()
    startSub()
  }
})

onUnmounted(() => {
  if (unsubscribe) unsubscribe()
})
</script>

<template>
  <section class="pulse-pivot">
    <div v-if="!session.isAttendeeVerified" class="zune-gate">
      <h2 class="zune-heading">önce giriş yapın</h2>
      <p class="zune-gate__desc">
        Oturumları puanlamak ve katılım durumunuzu takip etmek için önce yaka kartı kodunuzu girmeniz gerekiyor.
      </p>
      <div>
        <button
          type="button"
          class="zune-btn zune-btn--primary"
          @click="ui.setActivePivot('yaka-karti')"
        >
          giriş ekranına git
        </button>
      </div>
    </div>

    <template v-else>
      <!-- Dinamik Katılım & Sertifika Takibi (Staff tarafından yapılandırılır) -->
      <div v-if="cfg.show_certificate_card" class="cert-summary">
        <div class="cert-summary__top">
          <div>
            <span class="zune-label">katılım ve sertifika durumu</span>
            <h2 class="zune-heading">
              {{ certProgress >= 100 ? 'sertifikanız için tüm adımlar tamam' : 'katılım adımlarınız devam ediyor' }}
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
        <p v-else class="zune-label">bu etkinlik için ek katılım koşulu tanımlanmamış.</p>

        <div class="zune-rule" />
      </div>

      <!-- Staff Tarafından Eklenen Özel Nabız Soruları -->
      <div v-if="customQuestions.length > 0" class="custom-section">
        <h3 class="zune-subhead">etkinlik nabız soruları</h3>

        <article v-for="q in customQuestions" :key="q.id" class="pulse-row">
          <div class="pulse-row__meta">
            <span class="zune-label">
              {{ q.is_required ? 'zorunlu soru' : 'geri bildirim' }}
            </span>
            <span v-if="savedCustomAnswers[q.id]" class="zune-tag zune-tag--ok zune-num">
              yanıtlandı
              <template v-if="savedCustomAnswers[q.id].rating">
                · {{ savedCustomAnswers[q.id].rating }}/5
              </template>
            </span>
          </div>

          <h4 class="pulse-row__title">{{ q.prompt }}</h4>

          <!-- 5'li Puanlı Soru -->
          <template v-if="q.question_type === 'rating_5'">
            <div class="rating-strip" role="group" aria-label="1 ile 5 arası puan">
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
                placeholder="kısa not (isteğe bağlı)"
                @input="customTextDrafts[q.id] = $event.target.value"
              />
              <button
                type="button"
                class="zune-btn zune-btn--primary zune-btn--sm"
                :disabled="savingQuestionId === q.id"
                @click="handleSaveCustomAnswer(q)"
              >
                {{ savingQuestionId === q.id ? '...' : 'gönder' }}
              </button>
            </div>
          </template>

          <!-- Açık Uçlu Soru -->
          <template v-else-if="q.question_type === 'open_text'">
            <textarea
              :value="currentCustomText(q.id)"
              class="zune-textarea"
              maxlength="600"
              placeholder="görüşünüzü yazın..."
              @input="customTextDrafts[q.id] = $event.target.value"
            />
            <div class="custom-submit-row">
              <button
                type="button"
                class="zune-btn zune-btn--primary zune-btn--sm"
                :disabled="savingQuestionId === q.id"
                @click="handleSaveCustomAnswer(q)"
              >
                {{ savingQuestionId === q.id ? '...' : 'yanıtı gönder' }}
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
                {{ savingQuestionId === q.id ? '...' : 'seçimi gönder' }}
              </button>
            </div>
          </template>
        </article>

        <div class="zune-rule" />
      </div>

      <!-- Oturum Sonu Puanlama -->
      <h3 class="zune-subhead">oturum sonu puanlama</h3>

      <div v-if="ratableSlots.length === 0" class="zune-empty">
        <strong>henüz puanlanacak oturum yok</strong>
        Oturumlar başladığında veya sona erdiğinde değerlendirme alanı burada açılır.
      </div>

      <div v-else class="pulse-list">
        <article v-for="slot in ratableSlots" :key="slot.id" class="pulse-row">
          <div class="pulse-row__meta">
            <span class="zune-label zune-num">{{ slot.time_label }}</span>
            <span v-if="ratings[slot.id]" class="zune-tag zune-tag--ok zune-num">
              puanlandı · {{ ratings[slot.id].rating }}/5
            </span>
          </div>

          <h4 class="pulse-row__title">{{ slot.title }}</h4>
          <p class="pulse-row__speaker">{{ slot.speaker || 'MedAB Konuşmacısı' }}</p>

          <div class="rating-strip" role="group" aria-label="1 ile 5 arası puan">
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
              :placeholder="ratings[slot.id]?.comment || 'kısa not (isteğe bağlı)'"
            />
            <button
              type="button"
              class="zune-btn zune-btn--primary zune-btn--sm"
              :disabled="savingSlotId === slot.id"
              @click="handleSavePulse(slot)"
            >
              {{ savingSlotId === slot.id ? '...' : 'gönder' }}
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
</style>
