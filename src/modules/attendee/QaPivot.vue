<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  fetchQuestions,
  fetchMyQuestions,
  deleteMyQuestion,
  submitQuestion,
  upvoteQuestion,
  subscribeQuestions
} from '@/services/qaService'
import { onBusReconnect } from '@/services/realtimeBus'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const UPVOTED_KEY = 'medab_qa_upvoted_v1'

const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()
const { t } = useI18n()

const questions = ref([])
const myQuestions = ref([])
const loading = ref(false)
const submitting = ref(false)
const sortBy = ref('popular') // 'popular' | 'newest' | 'mine'
const bodyInput = ref('')
const isAnonymous = ref(true)
const upvotedIds = ref(loadUpvoted())
const votingMsgId = ref(null)
const confirmDeleteId = ref(null)
const deletingId = ref(null)

let unsubscribe = null
let unsubReconnect = null
let hiddenAt = 0
let lastResumeLoadAt = 0

function loadUpvoted() {
  try {
    return JSON.parse(localStorage.getItem(UPVOTED_KEY) || '[]')
  } catch {
    return []
  }
}

function persistUpvoted(next) {
  upvotedIds.value = next
  try {
    localStorage.setItem(UPVOTED_KEY, JSON.stringify(next))
  } catch {
    // ignore
  }
}

function markUpvoted(id) {
  if (!upvotedIds.value.includes(id)) {
    persistUpvoted([...upvotedIds.value, id])
  }
}

function unmarkUpvoted(id) {
  if (upvotedIds.value.includes(id)) {
    persistUpvoted(upvotedIds.value.filter((item) => item !== id))
  }
}

const canAccess = computed(
  () => session.isAttendeeVerified || Boolean(program.pulseConfig?.allow_guest_interactions)
)

const currentToken = computed(
  () =>
    session.registration?.checkin_token ||
    session.attendeeToken ||
    (canAccess.value ? session.voterToken : '')
)

const sortedQuestions = computed(() => {
  const copy = [...questions.value]
  if (sortBy.value === 'newest') {
    return copy.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }
  return copy.sort(
    (a, b) => b.vote_count - a.vote_count || new Date(b.created_at) - new Date(a.created_at)
  )
})

const activeCount = computed(() =>
  sortBy.value === 'mine' ? myQuestions.value.length : sortedQuestions.value.length
)

function myStatusLabel(status) {
  if (status === 'pending') return t('qa.statusPending')
  if (status === 'approved') return t('qa.statusApproved')
  if (status === 'answered') return t('qa.answered')
  if (status === 'hidden') return t('qa.statusHidden')
  return status
}

function myStatusClass(status) {
  if (status === 'pending') return 'zune-tag--warn'
  if (status === 'approved' || status === 'answered') return 'zune-tag--ok'
  return ''
}

async function load({ silent = false } = {}) {
  if (!canAccess.value) return
  if (!silent) loading.value = true
  try {
    const [all, mine] = await Promise.all([
      fetchQuestions(program.event?.id),
      fetchMyQuestions(program.event?.id, currentToken.value).catch(() => myQuestions.value)
    ])
    questions.value = all
    myQuestions.value = mine
  } catch {
    if (!silent) ui.showToast('sorular yüklenemedi', 'warn')
  } finally {
    if (!silent) loading.value = false
  }
}

async function handleDeleteMine(msg) {
  if (confirmDeleteId.value !== msg.id) {
    confirmDeleteId.value = msg.id
    return
  }

  deletingId.value = msg.id
  try {
    const res = await deleteMyQuestion(msg.id, currentToken.value)
    if (res?.ok === false) {
      ui.showToast(res.message || t('qa.deleteErr'), 'warn')
    } else {
      confirmDeleteId.value = null
      myQuestions.value = myQuestions.value.filter((q) => q.id !== msg.id)
      questions.value = questions.value.filter((q) => q.id !== msg.id)
      ui.showToast(t('qa.toastDeleted'), 'info')
    }
  } catch (err) {
    ui.showToast(err?.message || t('qa.deleteErr'), 'error')
  } finally {
    deletingId.value = null
  }
}

async function handleSubmit() {
  if (!canAccess.value) {
    ui.showToast('soru göndermek için önce yaka kartı kodunuzla giriş yapın', 'warn')
    return
  }
  const clean = bodyInput.value.trim()
  if (clean.length < 3) {
    ui.showToast('lütfen en az 3 karakterlik bir soru yazın', 'warn')
    return
  }

  const senderName = session.registration?.full_name || 'Misafir'
  const senderToken = session.effectiveVoterToken
  const authorLabel = isAnonymous.value ? 'Anonim' : senderName
  const payload = {
    eventId: program.event?.id,
    body: clean,
    authorLabel,
    isAnonymous: isAnonymous.value,
    senderToken,
    senderName
  }

  submitting.value = true

  if (!queue.isOnline) {
    queue.enqueue('qa_submit', `Soru: ${clean.slice(0, 36)}`, payload)
    bodyInput.value = ''
    submitting.value = false
    ui.showToast('çevrimdışı mod: sorunuz kuyruğa alındı', 'warn')
    return
  }

  try {
    await submitQuestion(program.event?.id, payload)
    bodyInput.value = ''
    ui.showToast('Sorunuz iletildi. Görevli onayından sonra listede görünecektir.', 'success')
    await load({ silent: true })
  } catch (err) {
    const isNetworkErr = !navigator.onLine || /network|fetch|timeout/i.test(err?.message || '')
    if (isNetworkErr) {
      queue.enqueue('qa_submit', `Soru: ${clean.slice(0, 36)}`, payload)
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
  if (!canAccess.value) {
    ui.showToast('oy vermek için önce yaka kartı kodunuzla giriş yapın', 'warn')
    return
  }
  if (votingMsgId.value === msg.id) return

  const voterToken = session.effectiveVoterToken
  const alreadyVoted = upvotedIds.value.includes(msg.id)

  if (!queue.isOnline) {
    queue.enqueue('qa_upvote', alreadyVoted ? 'Soru oyu geri alma' : 'Soru oyu', {
      messageId: msg.id,
      voterToken
    })
    if (alreadyVoted) {
      msg.vote_count = Math.max(0, (Number(msg.vote_count) || 0) - 1)
      unmarkUpvoted(msg.id)
      ui.showToast(t('qa.toastVoteRemovedQueued'), 'warn', 2200)
    } else {
      msg.vote_count = (Number(msg.vote_count) || 0) + 1
      markUpvoted(msg.id)
      ui.showToast(t('qa.toastVoteQueued'), 'warn', 2200)
    }
    return
  }

  votingMsgId.value = msg.id
  try {
    const res = await upvoteQuestion(msg.id, voterToken)
    if (res?.ok) {
      if (res.status === 'removed') {
        unmarkUpvoted(msg.id)
        msg.vote_count =
          res.message_row?.vote_count ?? Math.max(0, (Number(msg.vote_count) || 0) - 1)
        ui.showToast(t('qa.toastVoteRemoved'), 'info', 1800)
      } else {
        markUpvoted(msg.id)
        msg.vote_count = res.message_row?.vote_count ?? (Number(msg.vote_count) || 0) + 1
      }
    } else {
      ui.showToast(res?.message || 'oy kaydedilemedi', 'warn')
    }
  } catch {
    queue.enqueue('qa_upvote', alreadyVoted ? 'Soru oyu geri alma' : 'Soru oyu', {
      messageId: msg.id,
      voterToken
    })
    if (alreadyVoted) {
      msg.vote_count = Math.max(0, (Number(msg.vote_count) || 0) - 1)
      unmarkUpvoted(msg.id)
      ui.showToast(t('qa.toastVoteRemovedQueued'), 'warn', 2200)
    } else {
      msg.vote_count = (Number(msg.vote_count) || 0) + 1
      markUpvoted(msg.id)
      ui.showToast(t('qa.toastVoteQueued'), 'warn', 2200)
    }
  } finally {
    votingMsgId.value = null
  }
}

function handleRealtimeQaPing(payload = {}) {
  // Silinen soruyu 0 DB sorgusuyla anında ekrandan kaldır
  if (payload?.action === 'deleted' && payload?.messageId) {
    questions.value = questions.value.filter((q) => q.id !== payload.messageId)
    myQuestions.value = myQuestions.value.filter((q) => q.id !== payload.messageId)
    return
  }

  // Oy sayısını 0 DB sorgusuyla anında güncelle
  if (payload?.action === 'vote' && payload?.messageId && typeof payload?.vote_count === 'number') {
    const pub = questions.value.find((q) => q.id === payload.messageId)
    if (pub) pub.vote_count = payload.vote_count
    const mine = myQuestions.value.find((q) => q.id === payload.messageId)
    if (mine) mine.vote_count = payload.vote_count
    return
  }

  // Gizlenen soruyu 0 DB sorgusuyla kaldır; onaylanan/yanıtlananı tazele
  if (payload?.action === 'moderated' && payload?.messageId) {
    const mine = myQuestions.value.find((q) => q.id === payload.messageId)
    if (mine && payload.status) {
      mine.status = payload.status
    }
    if (payload.status === 'hidden') {
      questions.value = questions.value.filter((q) => q.id !== payload.messageId)
      return
    }
    if (payload.status === 'answered') {
      const pub = questions.value.find((q) => q.id === payload.messageId)
      if (pub) {
        pub.status = 'answered'
        return
      }
    }
    load({ silent: true })
    return
  }

  load({ silent: true })
}

function startSubscription() {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  if (!canAccess.value || !program.event?.id) return
  unsubscribe = subscribeQuestions(program.event.id, handleRealtimeQaPing)
}

function handleVisibilityResume() {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now()
    return
  }
  if (!canAccess.value) return
  const now = Date.now()
  if (hiddenAt && now - hiddenAt >= 1500 && now - lastResumeLoadAt >= 2000) {
    lastResumeLoadAt = now
    load({ silent: true })
  }
  hiddenAt = 0
}

watch(
  [canAccess, () => program.event?.id],
  ([allowed, eventId], [prevAllowed, prevEventId]) => {
    if (allowed && eventId) {
      if (!prevAllowed || eventId !== prevEventId) {
        load({ silent: questions.value.length > 0 })
        startSubscription()
      }
    } else if (!allowed) {
      questions.value = []
      myQuestions.value = []
      if (unsubscribe) {
        unsubscribe()
        unsubscribe = null
      }
    }
  }
)

watch(currentToken, (nextToken, prevToken) => {
  if (nextToken && nextToken !== prevToken && canAccess.value) {
    load({ silent: true })
  }
})

onMounted(async () => {
  document.addEventListener('visibilitychange', handleVisibilityResume)
  unsubReconnect = onBusReconnect(() => {
    if (canAccess.value) {
      load({ silent: true })
    }
  })
  if (canAccess.value) {
    await load()
    startSubscription()
  }
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityResume)
  if (unsubscribe) unsubscribe()
  if (unsubReconnect) unsubReconnect()
})
</script>

<template>
  <section class="qa-pivot">
    <div v-if="!canAccess" class="zune-gate">
      <h2 class="zune-heading">{{ t('common.loginRequired') }}</h2>
      <p class="zune-gate__desc">
        {{ t('qa.gateDesc') }}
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
    <p class="qa-intro">{{ t('qa.intro') }}</p>

    <form class="qa-form" @submit.prevent="handleSubmit">
      <textarea
        v-model="bodyInput"
        class="zune-textarea"
        maxlength="500"
        :placeholder="t('qa.placeholder')"
      />

      <div class="qa-form__foot">
        <button
          type="button"
          class="zune-action"
          :class="{ 'zune-action--muted': !isAnonymous }"
          @click="isAnonymous = !isAnonymous"
        >
          {{ isAnonymous ? t('qa.anonOn') : t('qa.anonOff') }}
        </button>

        <div class="qa-form__right">
          <span class="zune-label zune-num">{{ bodyInput.length }}/500</span>
          <button
            type="submit"
            class="zune-btn zune-btn--primary zune-btn--sm"
            :disabled="submitting"
          >
            {{ submitting ? t('common.sending') : t('common.send') }}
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
          {{ t('qa.popular') }}
        </button>
        <button
          type="button"
          class="zune-tab"
          :class="{ 'is-active': sortBy === 'newest' }"
          @click="sortBy = 'newest'"
        >
          {{ t('qa.newest') }}
        </button>
        <button
          type="button"
          class="zune-tab zune-num"
          :class="{ 'is-active': sortBy === 'mine' }"
          @click="sortBy = 'mine'"
        >
          {{ t('qa.mine', { n: myQuestions.length }) }}
        </button>
      </div>
      <span class="zune-label zune-num">{{ t('qa.count', { n: activeCount }) }}</span>
    </div>

    <!-- Kendi Sorduğum Sorular (Onay Bekleyenler Dahil + Silme) -->
    <template v-if="sortBy === 'mine'">
      <div v-if="loading && myQuestions.length === 0" class="zune-empty">
        <strong>{{ t('qa.loading') }}</strong>
      </div>

      <div v-else-if="myQuestions.length === 0" class="zune-empty">
        <strong>{{ t('qa.mineEmptyTitle') }}</strong>
        {{ t('qa.mineEmptyDesc') }}
      </div>

      <div v-else class="qa-list">
        <article v-for="msg in myQuestions" :key="msg.id" class="my-qa-row">
          <div class="my-qa-row__top">
            <div class="my-qa-row__tags">
              <span class="zune-tag" :class="myStatusClass(msg.status)">
                {{ myStatusLabel(msg.status) }}
              </span>
              <span v-if="msg.is_anonymous" class="zune-tag">
                {{ t('qa.anonTag') }}
              </span>
              <span v-if="msg.status === 'approved' || msg.status === 'answered'" class="zune-label zune-num">
                {{ msg.vote_count }} {{ t('qa.voteUnit') }}
              </span>
            </div>

            <div class="my-qa-row__actions">
              <button
                type="button"
                class="zune-action zune-action--danger"
                :disabled="deletingId === msg.id"
                @click="handleDeleteMine(msg)"
              >
                {{
                  deletingId === msg.id
                    ? '...'
                    : confirmDeleteId === msg.id
                      ? t('common.confirmDelete')
                      : t('common.delete')
                }}
              </button>
              <button
                v-if="confirmDeleteId === msg.id"
                type="button"
                class="zune-action zune-action--muted"
                @click="confirmDeleteId = null"
              >
                {{ t('common.cancel') }}
              </button>
            </div>
          </div>

          <p class="qa-row__text">{{ msg.body }}</p>
        </article>
      </div>
    </template>

    <!-- Tüm Onaylı Sorular (Popüler / En Yeni) -->
    <template v-else>
      <div v-if="loading && sortedQuestions.length === 0" class="zune-empty">
        <strong>{{ t('qa.loading') }}</strong>
      </div>

      <div v-else-if="sortedQuestions.length === 0" class="zune-empty">
        <strong>{{ t('qa.emptyTitle') }}</strong>
        {{ t('qa.emptyDesc') }}
      </div>

      <div v-else class="qa-list">
        <article v-for="msg in sortedQuestions" :key="msg.id" class="qa-row">
          <button
            type="button"
            class="qa-vote"
            :class="{ 'is-voted': upvotedIds.includes(msg.id) }"
            :aria-pressed="upvotedIds.includes(msg.id)"
            :disabled="votingMsgId === msg.id"
            @click="handleUpvote(msg)"
          >
            <span class="qa-vote__num zune-num">{{ msg.vote_count }}</span>
            <span class="qa-vote__lbl">{{ t('qa.voteUnit') }}</span>
          </button>

          <div class="qa-row__body">
            <p class="qa-row__text">{{ msg.body }}</p>
            <div class="qa-row__meta">
              <span>{{ msg.author_label || 'Anonim' }}</span>
              <span v-if="msg.status === 'answered'" class="zune-tag zune-tag--ok">
                {{ t('qa.answered') }}
              </span>
            </div>
          </div>
        </article>
      </div>
    </template>
    </template>
  </section>
</template>

<style scoped lang="scss">
.qa-pivot {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.qa-intro {
  margin: 0 0 0.25rem;
  font-size: 0.88rem;
  line-height: 1.45;
  color: var(--text-secondary);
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
  flex-wrap: wrap;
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

.my-qa-row {
  padding: 0.95rem 0;
  border-bottom: 1px solid var(--hairline-soft);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.my-qa-row__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.my-qa-row__tags,
.my-qa-row__actions {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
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
