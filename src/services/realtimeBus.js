import { supabase, isSupabaseConfigured } from './supabaseClient'

// Tekil WebSocket kanalı: 150-400 katılımcı için en düşük kota tüketimli, sorgusuz (polling yok) canlı yayın hattı
const LOCAL_BC_NAME = 'medab_companion_broadcast_v2'
const localChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(LOCAL_BC_NAME) : null

let activeChannel = null
let activeEventId = null
let isSubscribed = false
let hadPreviousConnection = false
let idleDisconnectTimer = null
let subscribeWaiters = []
const listeners = new Map() // topic -> Set<fn>
const reconnectListeners = new Set()
const coalescedEntries = new Map() // key -> { timerId, latestFn }

function flushSubscribeWaiters() {
  if (subscribeWaiters.length === 0) return
  const list = subscribeWaiters
  subscribeWaiters = []
  for (const resolve of list) {
    try {
      resolve()
    } catch {
      // ignore
    }
  }
}

function notifyReconnectListeners() {
  for (const fn of reconnectListeners) {
    try {
      fn()
    } catch {
      // ignore
    }
  }
}

function waitForSubscribed(timeoutMs = 2000) {
  if (isSubscribed) return Promise.resolve(true)
  return new Promise((resolve) => {
    let settled = false
    const done = (ok) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(ok)
    }
    const timer = setTimeout(() => done(false), timeoutMs)
    subscribeWaiters.push(() => done(true))
  })
}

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

function isChannelHealthy(channel) {
  if (!channel) return false
  const st = channel.state
  return st === 'joined' || st === 'joining'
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

  if (activeChannel && activeEventId === targetId && isChannelHealthy(activeChannel)) {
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
      if (status === 'SUBSCRIBED') {
        const wasReconnecting = hadPreviousConnection
        isSubscribed = true
        hadPreviousConnection = true
        flushSubscribeWaiters()
        if (wasReconnecting) {
          notifyReconnectListeners()
        }
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        isSubscribed = false
      }
    })
}

export function onBusReconnect(handler) {
  reconnectListeners.add(handler)
  return () => {
    reconnectListeners.delete(handler)
  }
}

export function reconnectRealtimeBusIfNeeded(eventId) {
  if (idleDisconnectTimer) {
    clearTimeout(idleDisconnectTimer)
    idleDisconnectTimer = null
  }
  const targetId = eventId || activeEventId || 'default'
  if (!isSupabaseConfigured || !supabase) return
  if (!activeChannel || !isSubscribed || !isChannelHealthy(activeChannel) || activeEventId !== targetId) {
    if (activeChannel) {
      supabase.removeChannel(activeChannel)
      activeChannel = null
      isSubscribed = false
    }
    ensureRealtimeBus(targetId)
  }
}

// Sekme uzun süre arka planda kalırsa genel dinleyici bağlantısını kapatarak eşzamanlı bağlantı kotasını korur
export function scheduleIdleRealtimeDisconnect(delayMs = 60000) {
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

  const ready = isSubscribed ? true : await waitForSubscribed(2000)
  const payload = {
    topic,
    data,
    at: Date.now()
  }

  try {
    if (ready && activeChannel) {
      const res = await activeChannel.send({
        type: 'broadcast',
        event: 'ping',
        payload
      })
      if (res === 'ok') return
    }
    // WebSocket geçici olarak hazır değilse REST Broadcast fallback'i ile teslimatı garantile
    if (activeChannel && typeof activeChannel.httpSend === 'function') {
      await activeChannel.httpSend('ping', payload)
    }
  } catch {
    // Yayın hatası ana işlemi engellememeli
  }
}

// Coalesced Jitter: aynı konu için art arda ping gelirse tek bir DB yenilemesine birleştirir
// ve her zaman EN GÜNCEL callback'i çalıştırır (yeni durum güncellemelerini asla düşürmez)
export function withJitter(fn, minMs = 250, maxMs = 950, coalesceKey = '') {
  if (coalesceKey) {
    const existing = coalescedEntries.get(coalesceKey)
    if (existing) {
      existing.latestFn = fn
      return
    }
    const entry = { latestFn: fn, timerId: null }
    const delay = minMs + Math.floor(Math.random() * Math.max(1, maxMs - minMs))
    entry.timerId = setTimeout(() => {
      coalescedEntries.delete(coalesceKey)
      entry.latestFn()
    }, delay)
    coalescedEntries.set(coalesceKey, entry)
    return
  }

  const delay = minMs + Math.floor(Math.random() * Math.max(1, maxMs - minMs))
  setTimeout(fn, delay)
}
