import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { castPollVote } from '@/services/pollService'
import { submitQuestion, upvoteQuestion } from '@/services/qaService'
import {
  submitSupportTicket,
  submitPulseRating,
  submitPulseAnswer,
  submitEventFeedback
} from '@/services/supportService'
import { verifyQrCheckin, claimMealCoupon } from '@/services/qrService'

const QUEUE_KEY = 'medab_offline_queue_v1'

function loadQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export const useOfflineQueueStore = defineStore('offlineQueue', () => {
  const items = ref(loadQueue())
  const isOnline = ref(typeof navigator !== 'undefined' ? navigator.onLine : true)
  const isSyncing = ref(false)
  const lastSyncAt = ref(null)

  let listenersBound = false

  const pendingCount = computed(() => items.value.length)

  function persist() {
    try {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(items.value))
    } catch {
      // ignore storage limit
    }
  }

  function enqueue(type, label, payload) {
    const entry = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      label,
      payload,
      createdAt: new Date().toISOString(),
      attempts: 0,
      lastError: null
    }
    items.value.push(entry)
    persist()
    return entry
  }

  function removeItem(id) {
    items.value = items.value.filter((item) => item.id !== id)
    persist()
  }

  function clearQueue() {
    items.value = []
    persist()
  }

  async function processEntry(entry) {
    const p = entry.payload || {}
    switch (entry.type) {
      case 'poll_vote':
        return castPollVote(p.pollId, p.optionId, p.voterToken)
      case 'qa_submit':
        return submitQuestion(p.eventId, {
          body: p.body,
          authorLabel: p.authorLabel,
          isAnonymous: p.isAnonymous,
          senderToken: p.senderToken,
          senderName: p.senderName
        })
      case 'qa_upvote':
        return upvoteQuestion(p.messageId, p.voterToken)
      case 'support_ticket':
        return submitSupportTicket(p.eventId, { category: p.category, note: p.note })
      case 'pulse_rating':
        return submitPulseRating(p.eventId, p)
      case 'pulse_answer':
        return submitPulseAnswer(p.eventId, p)
      case 'event_feedback':
        return submitEventFeedback(p.eventId, p)
      case 'qr_checkin':
        return verifyQrCheckin(p.token)
      case 'meal_claim':
        return claimMealCoupon(p.token)
      default:
        throw new Error(`Bilinmeyen kuyruk işlemi: ${entry.type}`)
    }
  }

  async function syncQueue() {
    if (isSyncing.value || !isOnline.value || items.value.length === 0) {
      return { synced: 0, failed: 0 }
    }

    isSyncing.value = true
    let synced = 0
    let failed = 0
    const remaining = []

    try {
      for (const entry of items.value) {
        try {
          await processEntry(entry)
          synced += 1
        } catch (err) {
          failed += 1
          remaining.push({
            ...entry,
            attempts: (entry.attempts || 0) + 1,
            lastError: err?.message || 'Bağlantı hatası'
          })
        }
      }
      items.value = remaining
      lastSyncAt.value = new Date().toISOString()
      persist()
      return { synced, failed }
    } finally {
      isSyncing.value = false
    }
  }

  function bindNetworkListeners(onSynced) {
    if (listenersBound || typeof window === 'undefined') return
    listenersBound = true

    window.addEventListener('online', async () => {
      isOnline.value = true
      if (items.value.length > 0) {
        const result = await syncQueue()
        if (typeof onSynced === 'function' && result.synced > 0) {
          onSynced(result)
        }
      }
    })

    window.addEventListener('offline', () => {
      isOnline.value = false
    })
  }

  return {
    items,
    isOnline,
    isSyncing,
    lastSyncAt,
    pendingCount,
    enqueue,
    removeItem,
    clearQueue,
    syncQueue,
    bindNetworkListeners
  }
})
