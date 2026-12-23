<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { fetchPolls, castPollVote, subscribePolls } from '@/services/pollService'
import { onBusReconnect } from '@/services/realtimeBus'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'
import { useI18n } from '@/i18n'

const VOTED_STORAGE_KEY = 'medab_voted_polls_v1'

const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()
const { t } = useI18n()

const polls = ref([])
const loading = ref(false)
const votingId = ref(null)
const votedMap = ref(loadVotedMap())

const canAccess = computed(
  () => session.isAttendeeVerified || Boolean(program.pulseConfig?.allow_guest_interactions)
)

let unsubscribe = null
let unsubReconnect = null
let hiddenAt = 0
let lastResumeLoadAt = 0

function loadVotedMap() {
  try {
    return JSON.parse(localStorage.getItem(VOTED_STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

function saveVoted(pollId, optionId) {
  votedMap.value = { ...votedMap.value, [pollId]: optionId }
  try {
    localStorage.setItem(VOTED_STORAGE_KEY, JSON.stringify(votedMap.value))
  } catch {
    // ignore
  }
}

function isResultsHidden(poll) {
  return Boolean(poll?.hide_results_until_closed)
}

function totalVotes(poll) {
  if (isResultsHidden(poll)) return 0
  return (poll.options || []).reduce((sum, o) => sum + (Number(o.vote_count) || 0), 0)
}

function optionPercent(poll, option) {
  if (isResultsHidden(poll)) return 0
  const total = totalVotes(poll)
  if (!total) return 0
  return Math.round(((Number(option.vote_count) || 0) / total) * 100)
}

function optionBarWidth(poll, option) {
  if (isResultsHidden(poll)) {
    return votedMap.value[poll.id] === option.id ? 100 : 0
  }
  return optionPercent(poll, option)
}

async function load({ silent = false } = {}) {
  if (!canAccess.value) return
  if (!silent) loading.value = true
  try {
    polls.value = await fetchPolls(program.event?.id)
  } catch {
    if (!silent) ui.showToast('anketler yüklenemedi', 'warn')
  } finally {
    if (!silent) loading.value = false
  }
}

async function handleVote(poll, option) {
  if (!canAccess.value) {
    ui.showToast('oy vermek için önce yaka kartı kodunuzla giriş yapın', 'warn')
    return
  }
  if (poll.is_closed || !poll.is_active) {
    ui.showToast(t('poll.toastClosed'), 'warn')
    return
  }

  const prevOptionId = votedMap.value[poll.id]
  if (prevOptionId === option.id) {
    ui.showToast(t('poll.toastSameOption'), 'info', 1800)
    return
  }

  const voterToken = session.effectiveVoterToken
  const blindPoll = isResultsHidden(poll)
  votingId.value = option.id

  if (!queue.isOnline) {
    queue.enqueue('poll_vote', `Anket oyu: ${option.label}`, {
      pollId: poll.id,
      optionId: option.id,
      voterToken
    })
    if (!blindPoll) {
      if (prevOptionId) {
        const prevOpt = (poll.options || []).find((o) => o.id === prevOptionId)
        if (prevOpt) {
          prevOpt.vote_count = Math.max(0, (Number(prevOpt.vote_count) || 0) - 1)
        }
      }
      option.vote_count = (Number(option.vote_count) || 0) + 1
    }
    saveVoted(poll.id, option.id)
    votingId.value = null
    ui.showToast(t('poll.toastQueued'), 'warn')
    return
  }

  try {
    const res = await castPollVote(poll.id, option.id, voterToken, { isBlind: blindPoll })
    if (res?.ok) {
      saveVoted(poll.id, option.id)
      if (res.status === 'changed') {
        ui.showToast(t('poll.toastChanged'), 'success')
      } else if (res.status === 'same_option') {
        ui.showToast(t('poll.toastSameOption'), 'info', 1800)
      } else {
        ui.showToast(t('poll.toastSaved'), 'success')
      }
      // Sonuçlar gizliyse boşuna tam anket listesi çekme (sıfır ekstra sorgu)
      if (!blindPoll) {
        await load({ silent: true })
      }
    } else {
      ui.showToast(res?.message || 'oy kaydedilemedi', 'warn')
    }
  } catch {
    queue.enqueue('poll_vote', `Anket oyu: ${option.label}`, {
      pollId: poll.id,
      optionId: option.id,
      voterToken
    })
    if (!blindPoll) {
      if (prevOptionId) {
        const prevOpt = (poll.options || []).find((o) => o.id === prevOptionId)
        if (prevOpt) {
          prevOpt.vote_count = Math.max(0, (Number(prevOpt.vote_count) || 0) - 1)
        }
      }
      option.vote_count = (Number(option.vote_count) || 0) + 1
    }
    saveVoted(poll.id, option.id)
    ui.showToast(t('poll.toastQueued'), 'warn')
  } finally {
    votingId.value = null
  }
}

function handleRealtimePollPing(payload = {}) {
  // Silinen anketi sıfır DB sorgusuyla anında ekrandan kaldır
  if (payload?.action === 'deleted' && payload?.pollId) {
    polls.value = polls.value.filter((p) => p.id !== payload.pollId)
    return
  }

  if (payload?.action === 'state' && payload?.pollId) {
    // Taslağa çekilen anketi sıfır DB sorgusuyla anında gizle
    if (!payload.is_active && !payload.is_closed) {
      polls.value = polls.value.filter((p) => p.id !== payload.pollId)
      return
    }
    const existing = polls.value.find((p) => p.id === payload.pollId)
    if (existing && payload.hide_results_until_closed) {
      existing.is_active = Boolean(payload.is_active)
      existing.is_closed = Boolean(payload.is_closed)
      existing.hide_results_until_closed = true
      for (const opt of existing.options || []) {
        opt.vote_count = null
      }
      return
    }
    load({ silent: true })
    return
  }

  // Oy ping'i geldiğinde ekranda yalnızca gizli sonuçlu anketler varsa gereksiz yenileme yapma
  if (payload?.action === 'vote') {
    const hasVisibleActive = polls.value.some(
      (p) => p.is_active && !p.is_closed && !isResultsHidden(p)
    )
    if (!hasVisibleActive) return
  }

  load({ silent: true })
}

function startSubscription() {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  if (!canAccess.value || !program.event?.id) return
  unsubscribe = subscribePolls(program.event.id, handleRealtimePollPing)
}

watch(
  [canAccess, () => program.event?.id],
  ([allowed, eventId], [prevAllowed, prevEventId]) => {
    if (allowed && eventId) {
      if (!prevAllowed || eventId !== prevEventId) {
        load({ silent: polls.value.length > 0 })
        startSubscription()
      }
    } else if (!allowed) {
      polls.value = []
      if (unsubscribe) {
        unsubscribe()
        unsubscribe = null
      }
    }
  }
)

function handleVisibilityResume() {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now()
    return
  }
  if (!canAccess.value) return
  const now = Date.now()
  // Sekme arka planda kaldıysa (ör. başka uygulama/sekme) dönünce tek seferlik sessiz eşitleme yap
  if (hiddenAt && now - hiddenAt >= 1500 && now - lastResumeLoadAt >= 2000) {
    lastResumeLoadAt = now
    load({ silent: true })
  }
  hiddenAt = 0
}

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
  <section class="poll-pivot">
    <div v-if="!canAccess" class="zune-gate">
      <h2 class="zune-heading">{{ t('common.loginRequired') }}</h2>
      <p class="zune-gate__desc">
        {{ t('poll.gateDesc') }}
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

    <div v-else-if="loading && polls.length === 0" class="zune-empty">
      <strong>{{ t('poll.loading') }}</strong>
    </div>

    <div v-else-if="polls.length === 0" class="zune-empty">
      <strong>{{ t('poll.emptyTitle') }}</strong>
      {{ t('poll.emptyDesc') }}
    </div>

    <article
      v-for="poll in polls"
      :key="poll.id"
      class="poll-item"
    >
      <div class="poll-item__meta">
        <span
          class="zune-tag"
          :class="poll.is_closed ? '' : 'zune-tag--live'"
        >
          <span v-if="poll.is_active && !poll.is_closed" class="zune-live-sq" />
          {{ poll.is_closed ? t('poll.closed') : t('poll.live') }}
        </span>
        <span v-if="isResultsHidden(poll)" class="zune-tag zune-tag--warn">
          {{ t('poll.blindBadge') }}
        </span>
        <span v-else class="zune-label zune-num">{{ t('poll.votes', { n: totalVotes(poll) }) }}</span>
      </div>

      <h2 class="poll-item__question">{{ poll.question }}</h2>

      <div class="poll-options">
        <button
          v-for="opt in poll.options"
          :key="opt.id"
          type="button"
          class="poll-opt"
          :class="{
            'is-selected': votedMap[poll.id] === opt.id,
            'is-locked': poll.is_closed || !poll.is_active
          }"
          :aria-pressed="votedMap[poll.id] === opt.id"
          :disabled="Boolean(votingId)"
          @click="handleVote(poll, opt)"
        >
          <span class="poll-opt__row">
            <span class="poll-opt__label">{{ opt.label }}</span>
            <span v-if="isResultsHidden(poll)" class="poll-opt__pct">
              {{ votedMap[poll.id] === opt.id ? t('poll.selectedBadge') : '' }}
            </span>
            <span v-else class="poll-opt__pct zune-num">{{ optionPercent(poll, opt) }}%</span>
          </span>
          <span class="poll-opt__track">
            <span
              class="poll-opt__bar"
              :style="{ width: `${optionBarWidth(poll, opt)}%` }"
            />
          </span>
        </button>
      </div>

      <p v-if="isResultsHidden(poll)" class="poll-item__foot">
        {{
          poll.is_closed
            ? t('poll.blindClosedFoot')
            : votedMap[poll.id]
              ? t('poll.blindVotedFoot')
              : t('poll.blindFoot')
        }}
      </p>
      <p v-else-if="votedMap[poll.id]" class="poll-item__foot">
        {{ poll.is_closed ? t('poll.votedFootClosed') : t('poll.votedFoot') }}
      </p>
    </article>
  </section>
</template>

<style scoped lang="scss">
.poll-pivot {
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.poll-item {
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--hairline-soft);

  &:last-child {
    border-bottom: 0;
  }
}

.poll-item__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.45rem;
}

.poll-item__question {
  margin: 0 0 1.25rem;
  font-size: 1.4rem;
  font-weight: 300;
  line-height: 1.28;
  color: var(--text-primary);
}

.poll-options {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.poll-opt {
  width: 100%;
  text-align: left;
  padding: 0.25rem 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;

  &:hover:not(.is-locked) .poll-opt__label {
    color: var(--accent-bright);
  }

  &.is-selected .poll-opt__label {
    color: var(--accent-bright);
  }

  &.is-selected .poll-opt__bar {
    background: var(--accent-bright);
  }
}

.poll-opt__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.85rem;
}

.poll-opt__label {
  font-size: 0.98rem;
  font-weight: 400;
  color: var(--text-primary);
  transition: color 0.14s ease;
}

.poll-opt__pct {
  flex-shrink: 0;
  font-size: 0.94rem;
  font-weight: 300;
  color: var(--text-body);
}

.poll-opt__track {
  display: block;
  width: 100%;
  height: 5px;
  background: var(--surface-1);
}

.poll-opt__bar {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.4s var(--ease-zune);
}

.poll-item__foot {
  margin: 1rem 0 0;
  font-size: 0.84rem;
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
