import { supabase, isSupabaseConfigured } from './supabaseClient'

// Tekil WebSocket kanalı: 150-400 katılımcı için en düşük kota tüketimli, sorgusuz (polling yok) canlı yayın hattı
const LOCAL_BC_NAME = 'medab_companion_broadcast_v2'
const localChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(LOCAL_BC_NAME) : null

let activeChannel = null
let activeEventId = null
let isSubscribed = false
let idleDisconnectTimer = null
const listeners = new Map() // topic -> Set<fn>
const coalescedTimers = new Map() // key -> timeoutId

function dispatchLocal(topic, payload) {
  const set = listeners.get(topic)
  if (!set) return
  for (const fn of set) {
    try {
      fn(payload)
    } catch {
      // listener errors shouldn't break other subscribers
    }
  }
}

if (localChannel) {
  localChannel.addEventListener('message', (event) => {
    const data = event.data
    if (data?.topic) {
      dispatchLocal(data.topic, data.payload || {})
    }
  })
}

export function ensureRealtimeBus(eventId) {
  const targetId = eventId || 'default'
  if (idleDisconnectTimer) {
    clearTimeout(idleDisconnectTimer)
    idleDisconnectTimer = null
  }
  if (!isSupabaseConfigured || !supabase) {
    activeEventId = targetId
    return
  }

  if (activeChannel && activeEventId === targetId) {
    return
  }

  if (activeChannel) {
    supabase.removeChannel(activeChannel)
    activeChannel = null
    isSubscribed = false
  }

  activeEventId = targetId
  activeChannel = supabase
    .channel(`medab-live:${targetId}`, {
      config: {
        broadcast: {
          self: false,
          ack: false
        }
      }
    })
    .on('broadcast', { event: 'ping' }, ({ payload }) => {
      if (payload?.topic) {
        dispatchLocal(payload.topic, payload.data || {})
      }
    })
    .subscribe((status) => {
      isSubscribed = status === 'SUBSCRIBED'
      if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        isSubscribed = false
      }
    })
}

export function reconnectRealtimeBusIfNeeded(eventId) {
  if (idleDisconnectTimer) {
    clearTimeout(idleDisconnectTimer)
    idleDisconnectTimer = null
  }
  const targetId = eventId || activeEventId || 'default'
  if (!isSupabaseConfigured || !supabase) return
  if (!activeChannel || !isSubscribed || activeEventId !== targetId) {
    if (activeChannel) {
      supabase.removeChannel(activeChannel)
      activeChannel = null
      isSubscribed = false
    }
    ensureRealtimeBus(targetId)
  }
}

// Sekme 25 sn'den uzun süre arka planda kalırsa genel dinleyici bağlantısını kapatarak eşzamanlı bağlantı kotasını korur
export function scheduleIdleRealtimeDisconnect(delayMs = 25000) {
  if (idleDisconnectTimer) clearTimeout(idleDisconnectTimer)
  idleDisconnectTimer = setTimeout(() => {
    idleDisconnectTimer = null
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && activeChannel && supabase) {
      supabase.removeChannel(activeChannel)
      activeChannel = null
      isSubscribed = false
    }
  }, delayMs)
}

export function onRealtimeTopic(eventId, topic, handler) {
  ensureRealtimeBus(eventId)

  if (!listeners.has(topic)) {
    listeners.set(topic, new Set())
  }
  listeners.get(topic).add(handler)

  return () => {
    const set = listeners.get(topic)
    if (set) {
      set.delete(handler)
      if (set.size === 0) {
        listeners.delete(topic)
      }
    }
  }
}

// Staff veya oy işlemi sonrası tüm bağlı istemcilere tek hafif ping paketi yollar
export async function broadcastPing(eventId, topic, data = {}) {
  const targetId = eventId || activeEventId || 'default'

  // Aynı tarayıcıdaki diğer sekmeler (test/çift sekme) için yerel yayın
  if (localChannel) {
    localChannel.postMessage({ topic, payload: data })
  }

  if (!isSupabaseConfigured || !supabase) return

  ensureRealtimeBus(targetId)

  if (!isSubscribed) {
    await new Promise((r) => setTimeout(r, 250))
  }

  try {
    await activeChannel?.send({
      type: 'broadcast',
      event: 'ping',
      payload: {
        topic,
        data,
        at: Date.now()
      }
    })
  } catch {
    // Yayın hatası ana işlemi engellememeli
  }
}

// Coalesced Jitter: aynı konu için saniyeler içinde onlarca ping gelse bile (ör. anket oylama fırtınası)
// her cihazda tek bir DB yenilemesine birleştirir (%95'e varan sorgu/egress tasarrufu)
export function withJitter(fn, minMs = 250, maxMs = 950, coalesceKey = '') {
  if (coalesceKey) {
    if (coalescedTimers.has(coalesceKey)) return
    const delay = minMs + Math.floor(Math.random() * Math.max(1, maxMs - minMs))
    const id = setTimeout(() => {
      coalescedTimers.delete(coalesceKey)
      fn()
    }, delay)
    coalescedTimers.set(coalesceKey, id)
    return
  }

  const delay = minMs + Math.floor(Math.random() * Math.max(1, maxMs - minMs))
  setTimeout(fn, delay)
}
