<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  fetchQuestions,
  submitQuestion,
  upvoteQuestion,
  subscribeQuestions
} from '@/services/qaService'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'

const UPVOTED_KEY = 'medab_qa_upvoted_v1'

const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()

const questions = ref([])
const loading = ref(false)
const submitting = ref(false)
const sortBy = ref('popular')
const bodyInput = ref('')
const isAnonymous = ref(true)
const upvotedIds = ref(loadUpvoted())

let unsubscribe = null

function loadUpvoted() {
  try {
    return JSON.parse(localStorage.getItem(UPVOTED_KEY) || '[]')
  } catch {
    return []
  }
}

function markUpvoted(id) {
  if (!upvotedIds.value.includes(id)) {
    upvotedIds.value = [...upvotedIds.value, id]
    try {
      localStorage.setItem(UPVOTED_KEY, JSON.stringify(upvotedIds.value))
    } catch {
      // ignore
    }
  }
}

const sortedQuestions = computed(() => {
  const copy = [...questions.value]
  if (sortBy.value === 'newest') {
    return copy.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }
  return copy.sort(
    (a, b) => b.vote_count - a.vote_count || new Date(b.created_at) - new Date(a.created_at)
  )
})

async function load({ silent = false } = {}) {
  if (!session.isAttendeeVerified) return
  if (!silent) loading.value = true
  try {
    questions.value = await fetchQuestions(program.event?.id)
  } catch {
    if (!silent) ui.showToast('sorular yüklenemedi', 'warn')
  } finally {
    if (!silent) loading.value = false
  }
}

async function handleSubmit() {
  if (!session.isAttendeeVerified) {
    ui.showToast('soru göndermek için önce yaka kartı kodunuzla giriş yapın', 'warn')
    return
  }
  const clean = bodyInput.value.trim()
  if (clean.length < 3) {
    ui.showToast('lütfen en az 3 karakterlik bir soru yazın', 'warn')
    return
  }

  const authorLabel = isAnonymous.value
    ? 'Anonim'
    : session.registration?.full_name || 'Katılımcı'

  submitting.value = true

  if (!queue.isOnline) {
    queue.enqueue('qa_submit', `Soru: ${clean.slice(0, 36)}`, {
      eventId: program.event?.id,
      body: clean,
      authorLabel
    })
    bodyInput.value = ''
    submitting.value = false
    ui.showToast('çevrimdışı mod: sorunuz kuyruğa alındı', 'warn')
    return
  }

  try {
    await submitQuestion(program.event?.id, { body: clean, authorLabel })
    bodyInput.value = ''
    ui.showToast('Sorunuz iletildi. Görevli onayından sonra listede görünecektir.', 'success')
    await load({ silent: true })
  } catch (err) {
    const isNetworkErr = !navigator.onLine || /network|fetch|timeout/i.test(err?.message || '')
    if (isNetworkErr) {
      queue.enqueue('qa_submit', `Soru: ${clean.slice(0, 36)}`, {
        eventId: program.event?.id,
        body: clean,
        authorLabel
      })
      bodyInput.value = ''
      ui.showToast('Bağlantı yok: Sorunuz kuyruğa alındı, bağlantı gelince gönderilecek.', 'warn')
    } else {
      ui.showToast(err?.message || 'Sorunuz şu an gönderilemedi, lütfen tekrar deneyin.', 'error')
    }
  } finally {
    submitting.value = false
  }
}

async function handleUpvote(msg) {
  if (!session.isAttendeeVerified) {
    ui.showToast('oy vermek için önce yaka kartı kodunuzla giriş yapın', 'warn')
    return
  }
  if (upvotedIds.value.includes(msg.id)) {
    ui.showToast('bu soruyu zaten desteklediniz', 'info', 2000)
    return
  }

  const voterToken = session.effectiveVoterToken

  if (!queue.isOnline) {
    queue.enqueue('qa_upvote', 'Soru oyu', { messageId: msg.id, voterToken })
    msg.vote_count += 1
    markUpvoted(msg.id)
    ui.showToast('oy çevrimdışı kuyruğa eklendi', 'warn', 2200)
    return
  }

  try {
    const res = await upvoteQuestion(msg.id, voterToken)
    if (res?.ok) {
      markUpvoted(msg.id)
      msg.vote_count = res.message_row?.vote_count ?? msg.vote_count + 1
    } else {
      if (res?.status === 'already_voted') markUpvoted(msg.id)
      ui.showToast(res?.message || 'oy kaydedilemedi', 'warn')
    }
  } catch {
    queue.enqueue('qa_upvote', 'Soru oyu', { messageId: msg.id, voterToken })
    msg.vote_count += 1
    markUpvoted(msg.id)
    ui.showToast('bağlantı kesik: oy kuyruğa eklendi', 'warn')
  }
}

function startSubscription() {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  if (!session.isAttendeeVerified) return
  unsubscribe = subscribeQuestions(program.event?.id, () => load({ silent: true }))
}

watch(
  () => session.isAttendeeVerified,
  (verified) => {
    if (verified) {
      load()
      startSubscription()
    } else {
      questions.value = []
      if (unsubscribe) {
        unsubscribe()
        unsubscribe = null
      }
    }
  }
)

onMounted(async () => {
  if (session.isAttendeeVerified) {
    await load()
    startSubscription()
  }
})

onUnmounted(() => {
  if (unsubscribe) unsubscribe()
})
</script>

<template>
  <section class="qa-pivot">
    <div v-if="!session.isAttendeeVerified" class="zune-gate">
      <h2 class="zune-heading">önce giriş yapın</h2>
      <p class="zune-gate__desc">
        Konuşmacılara soru göndermek ve diğer soruları oylamak için önce yaka kartı kodunuzu girmeniz gerekiyor.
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
    <form class="qa-form" @submit.prevent="handleSubmit">
      <textarea
        v-model="bodyInput"
        class="zune-textarea"
        maxlength="500"
        placeholder="Konuşmacıya sormak istediğiniz soruyu buraya yazın..."
      />

      <div class="qa-form__foot">
        <button
          type="button"
          class="zune-action"
          :class="{ 'zune-action--muted': !isAnonymous }"
          @click="isAnonymous = !isAnonymous"
        >
          {{ isAnonymous ? 'anonim: açık' : 'anonim: kapalı' }}
        </button>

        <div class="qa-form__right">
          <span class="zune-label zune-num">{{ bodyInput.length }}/500</span>
          <button
            type="submit"
            class="zune-btn zune-btn--primary zune-btn--sm"
            :disabled="submitting"
          >
            {{ submitting ? 'iletiliyor...' : 'gönder' }}
          </button>
        </div>
      </div>
    </form>

    <div class="zune-rule" />

    <div class="qa-bar">
      <div class="zune-tabs">
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': sortBy === 'popular' }"
          @click="sortBy = 'popular'"
        >
          popüler
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': sortBy === 'newest' }"
          @click="sortBy = 'newest'"
        >
          en yeni
        </button>
      </div>
      <span class="zune-label zune-num">{{ sortedQuestions.length }} soru</span>
    </div>

    <div v-if="loading && sortedQuestions.length === 0" class="zune-empty">
      <strong>sorular yükleniyor</strong>
    </div>

    <div v-else-if="sortedQuestions.length === 0" class="zune-empty">
      <strong>henüz soru paylaşılmadı</strong>
      İlk soruyu yukarıdan gönderebilirsiniz. Görevli onayından sonra burada görünür.
    </div>

    <div v-else class="qa-list">
      <article v-for="msg in sortedQuestions" :key="msg.id" class="qa-row">
        <button
          type="button"
          class="qa-vote"
          :class="{ 'is-voted': upvotedIds.includes(msg.id) }"
          title="Bu soruyu destekle"
          @click="handleUpvote(msg)"
        >
          <span class="qa-vote__num zune-num">{{ msg.vote_count }}</span>
          <span class="qa-vote__lbl">oy</span>
        </button>

        <div class="qa-row__body">
          <p class="qa-row__text">{{ msg.body }}</p>
          <div class="qa-row__meta">
            <span>{{ msg.author_label || 'Anonim' }}</span>
            <span v-if="msg.status === 'answered'" class="zune-tag zune-tag--ok">
              yanıtlandı
            </span>
          </div>
        </div>
      </article>
    </div>
    </template>
  </section>
</template>

<style scoped lang="scss">
.qa-pivot {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.qa-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.qa-form__foot,
.qa-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.qa-form__right {
  display: inline-flex;
  align-items: center;
  gap: 0.85rem;
}

.qa-list {
  display: flex;
  flex-direction: column;
}

.qa-row {
  display: grid;
  grid-template-columns: 52px 1fr;
  gap: 1rem;
  align-items: start;
  padding: 0.95rem 0;
  border-bottom: 1px solid var(--hairline-soft);
}

.qa-vote {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 0.15rem 0;
  color: var(--text-secondary);
  transition: color 0.14s ease;

  &:hover,
  &.is-voted {
    color: var(--accent-bright);
  }
}

.qa-vote__num {
  font-size: 1.45rem;
  font-weight: 300;
  line-height: 1;
}

.qa-vote__lbl {
  font-size: 0.75rem;
  text-transform: lowercase;
  margin-top: 0.12rem;
}

.qa-row__text {
  margin: 0 0 0.45rem;
  font-size: 0.98rem;
  color: var(--text-primary);
  line-height: 1.45;
}

.qa-row__meta {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  font-size: 0.82rem;
  color: var(--text-secondary);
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
