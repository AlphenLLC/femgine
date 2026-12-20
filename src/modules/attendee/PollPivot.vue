<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { fetchPolls, castPollVote, subscribePolls } from '@/services/pollService'
import { useProgramStore } from '@/stores/programStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useOfflineQueueStore } from '@/stores/offlineQueueStore'
import { useUiStore } from '@/stores/uiStore'

const VOTED_STORAGE_KEY = 'medab_voted_polls_v1'

const program = useProgramStore()
const session = useSessionStore()
const queue = useOfflineQueueStore()
const ui = useUiStore()

const polls = ref([])
const loading = ref(false)
const votingId = ref(null)
const votedMap = ref(loadVotedMap())

let unsubscribe = null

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

function totalVotes(poll) {
  return (poll.options || []).reduce((sum, o) => sum + (Number(o.vote_count) || 0), 0)
}

function optionPercent(poll, option) {
  const total = totalVotes(poll)
  if (!total) return 0
  return Math.round(((Number(option.vote_count) || 0) / total) * 100)
}

async function load({ silent = false } = {}) {
  if (!session.isAttendeeVerified) return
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
  if (!session.isAttendeeVerified) {
    ui.showToast('oy vermek için önce yaka kartı kodunuzla giriş yapın', 'warn')
    return
  }
  if (poll.is_closed || !poll.is_active) {
    ui.showToast('bu anket oylamaya kapalı', 'warn')
    return
  }
  if (votedMap.value[poll.id]) {
    ui.showToast('bu ankette daha önce oy kullandınız', 'info')
    return
  }

  const voterToken = session.effectiveVoterToken
  votingId.value = option.id

  if (!queue.isOnline) {
    queue.enqueue('poll_vote', `Anket oyu: ${option.label}`, {
      pollId: poll.id,
      optionId: option.id,
      voterToken
    })
    option.vote_count = (Number(option.vote_count) || 0) + 1
    saveVoted(poll.id, option.id)
    votingId.value = null
    ui.showToast('çevrimdışı mod: oyunuz kuyruğa alındı', 'warn')
    return
  }

  try {
    const res = await castPollVote(poll.id, option.id, voterToken)
    if (res?.ok) {
      saveVoted(poll.id, option.id)
      ui.showToast(res.message || 'oyunuz kaydedildi', 'success')
      await load({ silent: true })
    } else {
      if (res?.status === 'already_voted') {
        saveVoted(poll.id, option.id)
      }
      ui.showToast(res?.message || 'oy kaydedilemedi', 'warn')
    }
  } catch {
    queue.enqueue('poll_vote', `Anket oyu: ${option.label}`, {
      pollId: poll.id,
      optionId: option.id,
      voterToken
    })
    saveVoted(poll.id, option.id)
    ui.showToast('bağlantı yok: oyunuz çevrimdışı kuyruğa eklendi', 'warn')
  } finally {
    votingId.value = null
  }
}

function startSubscription() {
  if (unsubscribe) {
    unsubscribe()
    unsubscribe = null
  }
  if (!session.isAttendeeVerified) return
  unsubscribe = subscribePolls(program.event?.id, () => load({ silent: true }))
}

watch(
  () => session.isAttendeeVerified,
  (verified) => {
    if (verified) {
      load()
      startSubscription()
    } else {
      polls.value = []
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
  <section class="poll-pivot">
    <div v-if="!session.isAttendeeVerified" class="zune-gate">
      <h2 class="zune-heading">önce giriş yapın</h2>
      <p class="zune-gate__desc">
        Canlı anketleri görmek ve oy vermek için önce yaka kartı kodunuzu girmeniz gerekiyor.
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

    <div v-else-if="loading && polls.length === 0" class="zune-empty">
      <strong>anketler hazırlanıyor</strong>
    </div>

    <div v-else-if="polls.length === 0" class="zune-empty">
      <strong>şu an açık anket yok</strong>
      Yeni bir anket başlatıldığında sayfayı yenilemeden burada göreceksiniz.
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
          {{ poll.is_closed ? 'sonuçlandı' : 'canlı anket' }}
        </span>
        <span class="zune-label zune-num">{{ totalVotes(poll) }} oy</span>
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
            'is-locked': Boolean(votedMap[poll.id]) || poll.is_closed
          }"
          :disabled="Boolean(votingId)"
          @click="handleVote(poll, opt)"
        >
          <span class="poll-opt__row">
            <span class="poll-opt__label">{{ opt.label }}</span>
            <span class="poll-opt__pct zune-num">{{ optionPercent(poll, opt) }}%</span>
          </span>
          <span class="poll-opt__track">
            <span
              class="poll-opt__bar"
              :style="{ width: `${optionPercent(poll, opt)}%` }"
            />
          </span>
        </button>
      </div>

      <p v-if="votedMap[poll.id]" class="poll-item__foot">
        Oyunuz alındı. Yeni oylar geldikçe sonuçlar kendiliğinden güncellenir.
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
