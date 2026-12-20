<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  fetchPulseQuestions,
  createPulseQuestion,
  updatePulseQuestion,
  deletePulseQuestion,
  fetchPulseAnswers,
  subscribePulseQuestions
} from '@/services/supportService'
import { useProgramStore } from '@/stores/programStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const program = useProgramStore()
const ui = useUiStore()
const { locale } = useI18n()

// Katılım / Sertifika Koşulları Taslağı
const configDraft = ref({ ...program.pulseConfig })
const savingConfig = ref(false)

// Özel Nabız Sorusu Oluşturma
const questionType = ref('rating_5') // 'rating_5' | 'open_text' | 'single_choice'
const promptInput = ref('')
const choiceOptions = ref(['', '', ''])
const isRequired = ref(false)
const creating = ref(false)

// Liste & Yanıtlar
const questions = ref([])
const answers = ref([])
const expandedId = ref(null)
const confirmDeleteId = ref(null)

let unsub = null

watch(
  () => program.pulseConfig,
  (val) => {
    configDraft.value = { ...val }
  },
  { deep: true }
)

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

function stepNumber(field, delta) {
  const current = Number(configDraft.value[field] || 0)
  configDraft.value[field] = Math.max(0, Math.min(10, current + delta))
}

async function handleSaveConfig() {
  savingConfig.value = true
  try {
    await program.savePulseConfig(configDraft.value)
    ui.showToast('katılım ve sertifika koşulları güncellendi', 'success')
  } catch (err) {
    ui.showToast(err?.message || 'koşullar kaydedilemedi', 'error')
  } finally {
    savingConfig.value = false
  }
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
    await loadAll()
    ui.showToast('yeni nabız sorusu eklendi', 'success')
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
    await deletePulseQuestion(q.id)
    confirmDeleteId.value = null
    await loadAll()
    ui.showToast('nabız sorusu silindi', 'info')
  } catch (err) {
    ui.showToast(err?.message || 'soru silinemedi', 'error')
  }
}

async function loadAll() {
  try {
    const [qs, ans] = await Promise.all([
      fetchPulseQuestions(program.event?.id, { includeAll: true }),
      fetchPulseAnswers(program.event?.id)
    ])
    questions.value = qs
    answers.value = ans
  } catch (err) {
    ui.showToast(err?.message || 'nabız verileri yüklenemedi', 'error')
  }
}

onMounted(async () => {
  await loadAll()
  unsub = subscribePulseQuestions(program.event?.id, loadAll, { forStaff: true })
})

onUnmounted(() => {
  if (unsub) unsub()
})
</script>

<template>
  <section class="staff-pulse">
    <!-- 1. Katılım & Sertifika Koşulları -->
    <div class="pulse-section">
      <div class="pulse-section__head">
        <div>
          <h3 class="zune-subhead">
            {{ locale === 'en' ? 'attendance & certificate requirements' : 'katılım ve sertifika koşulları' }}
          </h3>
          <p class="pulse-desc">
            {{ locale === 'en'
              ? 'Choose which steps determine an attendee certificate completion percentage.'
              : 'Katılımcıların sertifika tamamlama durumunun hangi adımlara göre hesaplanacağını buradan belirleyin.' }}
          </p>
        </div>
        <button
          type="button"
          class="zune-btn zune-btn--primary zune-btn--sm"
          :disabled="savingConfig"
          @click="handleSaveConfig"
        >
          {{ savingConfig ? '...' : locale === 'en' ? 'save requirements' : 'koşulları kaydet' }}
        </button>
      </div>

      <div class="cfg-list">
        <button
          type="button"
          class="cfg-row"
          @click="configDraft.show_certificate_card = !configDraft.show_certificate_card"
        >
          <span>
            <strong>{{ locale === 'en' ? 'show attendance & certificate card' : 'katılım ve sertifika kartını göster' }}</strong>
            <small>{{ locale === 'en' ? 'Displays certificate progress at the top of the pulse screen.' : 'Kapatırsanız katılımcılar yalnızca nabız sorularını görür.' }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': configDraft.show_certificate_card }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button
          type="button"
          class="cfg-row"
          @click="configDraft.require_checkin = !configDraft.require_checkin"
        >
          <span>
            <strong>{{ locale === 'en' ? 'entrance QR check-in' : 'kapı qr giriş yoklaması' }}</strong>
            <small>{{ locale === 'en' ? 'Completed when the attendee badge QR is verified at entry.' : 'Yaka kartı kapıda onaylandığında bu adım tamamlanmış sayılır.' }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': configDraft.require_checkin }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <button
          type="button"
          class="cfg-row"
          @click="configDraft.require_meal = !configDraft.require_meal"
        >
          <span>
            <strong>{{ locale === 'en' ? 'meal / refreshment check-in' : 'yemek / ikram yoklaması' }}</strong>
            <small>{{ locale === 'en' ? 'Includes meal pass redemption in attendance progress.' : 'Yemek kuponu kullanımı da katılım adımlarına eklenir.' }}</small>
          </span>
          <span class="zune-switch" :class="{ 'is-on': configDraft.require_meal }">
            <span class="zune-switch__thumb" />
          </span>
        </button>

        <div class="cfg-row cfg-row--static">
          <span>
            <strong>{{ locale === 'en' ? 'minimum session ratings' : 'en az oturum değerlendirmesi' }}</strong>
            <small>{{ locale === 'en' ? 'Number of sessions to rate (0 disables this requirement).' : 'Katılımcının kaç oturumu puanlaması gerektiğini seçin (0 ise aranmaz).' }}</small>
          </span>
          <div class="stepper">
            <button type="button" class="stepper-btn" @click="stepNumber('min_session_ratings', -1)">−</button>
            <span class="stepper-val zune-num">{{ configDraft.min_session_ratings }}</span>
            <button type="button" class="stepper-btn" @click="stepNumber('min_session_ratings', 1)">+</button>
          </div>
        </div>

        <div class="cfg-row cfg-row--static">
          <span>
            <strong>{{ locale === 'en' ? 'minimum pulse question answers' : 'en az nabız sorusu yanıtı' }}</strong>
            <small>{{ locale === 'en' ? 'Number of custom pulse questions to answer (0 = optional).' : 'Eklediğiniz özel sorulardan kaçının yanıtlanması gerektiğini seçin (0 ise isteğe bağlı).' }}</small>
          </span>
          <div class="stepper">
            <button type="button" class="stepper-btn" @click="stepNumber('min_custom_responses', -1)">−</button>
            <span class="stepper-val zune-num">{{ configDraft.min_custom_responses }}</span>
            <button type="button" class="stepper-btn" @click="stepNumber('min_custom_responses', 1)">+</button>
          </div>
        </div>
      </div>
    </div>

    <div class="zune-rule" />

    <!-- 2. Özel Nabız Sorusu Ekle -->
    <form class="pulse-section" @submit.prevent="handleCreateQuestion">
      <h3 class="zune-subhead">{{ locale === 'en' ? 'add pulse question' : 'nabız ekranına soru ekle' }}</h3>

      <div class="zune-tabs">
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': questionType === 'rating_5' }"
          @click="questionType = 'rating_5'"
        >
          {{ locale === 'en' ? '5-point rating' : "5'li puanlı soru" }}
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': questionType === 'open_text' }"
          @click="questionType = 'open_text'"
        >
          {{ locale === 'en' ? 'open text' : 'açık uçlu soru' }}
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': questionType === 'single_choice' }"
          @click="questionType = 'single_choice'"
        >
          {{ locale === 'en' ? 'multiple choice' : 'seçenekli soru' }}
        </button>
      </div>

      <input
        v-model="promptInput"
        class="zune-input"
        type="text"
        maxlength="400"
        :placeholder="locale === 'en' ? 'Question prompt...' : 'soru metni (ör: etkinliğin genel organizasyonunu nasıl buldunuz?)'"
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
          {{ creating ? '...' : locale === 'en' ? 'add to pulse' : 'nabıza ekle' }}
        </button>
      </div>
    </form>

    <div class="zune-rule" />

    <!-- 3. Mevcut Nabız Soruları & Gelen Yanıtlar -->
    <div class="pulse-section">
      <div class="pulse-section__head">
        <h3 class="zune-subhead">ekli nabız soruları ({{ questions.length }})</h3>
        <button type="button" class="zune-action zune-action--muted" @click="loadAll">
          yenile
        </button>
      </div>

      <div v-if="questions.length === 0" class="zune-empty">
        <strong>henüz özel nabız sorusu eklenmedi</strong>
        yukarıdan 5'li puanlı, açık uçlu veya seçenekli soru ekleyebilirsiniz.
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
                {{ confirmDeleteId === q.id ? 'onayla: sil' : 'sil' }}
              </button>
              <button
                v-if="confirmDeleteId === q.id"
                type="button"
                class="zune-action zune-action--muted"
                @click="confirmDeleteId = null"
              >
                vazgeç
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

.pulse-desc {
  margin: 0.25rem 0 0;
  font-size: 0.86rem;
  color: var(--text-secondary);
  max-width: 560px;
}

.cfg-list {
  display: flex;
  flex-direction: column;
}

.cfg-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.72rem 0;
  text-align: left;
  border-bottom: 1px solid var(--hairline-soft);

  strong {
    display: block;
    font-size: 1.02rem;
    font-weight: 300;
    color: var(--text-primary);
  }

  small {
    display: block;
    font-size: 0.8rem;
    color: var(--text-secondary);
  }

  &--static {
    cursor: default;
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

.stepper {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
}

.stepper-btn {
  width: 32px;
  height: 32px;
  border: 1.5px solid var(--hairline);
  color: var(--text-primary);
  font-size: 1.05rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;

  &:hover {
    border-color: var(--accent-bright);
    color: var(--accent-bright);
  }
}

.stepper-val {
  min-width: 24px;
  text-align: center;
  font-size: 1.15rem;
  font-weight: 300;
  color: var(--text-primary);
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
</style>
