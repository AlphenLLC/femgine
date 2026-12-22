import { supabase, isSupabaseConfigured } from './supabaseClient'
import nudgeSoundUrl from '@/assets/nudge.mp3'

// Görevlilere özel izole iletişim + akıllı arka plan Web Push servisi:
// - Ping geçmişi veritabanına yazılmaz (0 DB satırı / 0 polling)
// - Aktif sekmedeki görevliler Realtime Broadcast ile anında uyarılır (0 Edge Function çağrısı)
// - Edge Function yalnızca çevrimdışı veya ekranı kilitli/arka plandaki görevliler için çağrılır
const LOCAL_BC_NAME = 'medab_staff_comms_local_v1'
const HISTORY_STORAGE_KEY = 'medab_staff_ping_history_v1'
const VAPID_CACHE_KEY = 'medab_staff_vapid_pub_v1'
const MAX_HISTORY = 30

const localBc =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(LOCAL_BC_NAME) : null

let staffChannel = null
let activeEventId = null
let isSubscribed = false
let currentPresenceState = null
let cachedVapidConfig = null
let audioUnlocked = false
let nudgeAudio = null
let sharedAudioCtx = null

let listeners = {
  onPing: null,
  onAck: null,
  onPresence: null
}

function getNudgeAudio() {
  if (typeof Audio === 'undefined') return null
  if (!nudgeAudio) {
    nudgeAudio = new Audio(nudgeSoundUrl)
    nudgeAudio.preload = 'auto'
  }
  return nudgeAudio
}

function readLocalHistory() {
  try {
    const raw = sessionStorage.getItem(HISTORY_STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function writeLocalHistory(list) {
  try {
    sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)))
  } catch {
    // ignore quota
  }
}

export function loadPingHistory() {
  return readLocalHistory()
}

export function savePingHistory(list) {
  writeLocalHistory(list)
}

export function clearPingHistory() {
  try {
    sessionStorage.removeItem(HISTORY_STORAGE_KEY)
  } catch {
    // ignore
  }
}

function normalizePresence(stateObj) {
  const byUser = new Map()
  if (!stateObj || typeof stateObj !== 'object') return []

  for (const entries of Object.values(stateObj)) {
    if (!Array.isArray(entries)) continue
    for (const item of entries) {
      if (!item?.user_id) continue
      const existing = byUser.get(item.user_id)
      // Aynı görevlinin birden fazla sekmesi varsa, en az biri ön plandaysa visible = true kabul et
      byUser.set(item.user_id, {
        user_id: item.user_id,
        name: item.name || existing?.name || 'Staff',
        station: item.station || existing?.station || 'genel',
        visible: Boolean(item.visible) || Boolean(existing?.visible),
        online_at: item.online_at || ''
      })
    }
  }
  return Array.from(byUser.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr'))
}

function handleLocalMessage(event) {
  const msg = event.data
  if (!msg || msg.eventId !== activeEventId) return
  if (msg.type === 'staff_ping' && listeners.onPing) {
    listeners.onPing(msg.payload)
  } else if (msg.type === 'staff_ack' && listeners.onAck) {
    listeners.onAck(msg.payload)
  }
}

if (localBc) {
  localBc.addEventListener('message', handleLocalMessage)
}

export function connectStaffComms(eventId, selfInfo, callbacks = {}) {
  const targetId = eventId || 'default'
  listeners = {
    onPing: callbacks.onPing || null,
    onAck: callbacks.onAck || null,
    onPresence: callbacks.onPresence || null
  }

  currentPresenceState = {
    user_id: selfInfo.user_id,
    name: selfInfo.name || 'Staff',
    station: selfInfo.station || 'genel',
    visible: typeof document === 'undefined' ? true : !document.hidden,
    online_at: new Date().toISOString()
  }

  if (!isSupabaseConfigured || !supabase) {
    activeEventId = targetId
    if (listeners.onPresence) {
      listeners.onPresence([currentPresenceState])
    }
    return
  }

  if (staffChannel && activeEventId === targetId) {
    staffChannel.track(currentPresenceState).catch(() => {})
    return
  }

  disconnectStaffComms()
  activeEventId = targetId

  // Özel staff telsiz kanalı: realtime.messages RLS ile yalnızca doğrulanmış staff erişebilir
  const channel = supabase
    .channel(`medab-staff-comms:${targetId}`, {
      config: {
        private: true,
        broadcast: {
          self: false,
          ack: false
        },
        presence: {
          key: selfInfo.user_id
        }
      }
    })
    .on('broadcast', { event: 'staff_ping' }, ({ payload }) => {
      if (payload && listeners.onPing) {
        listeners.onPing(payload)
      }
    })
    .on('broadcast', { event: 'staff_ack' }, ({ payload }) => {
      if (payload && listeners.onAck) {
        listeners.onAck(payload)
      }
    })
    .on('presence', { event: 'sync' }, () => {
      if (!staffChannel || !listeners.onPresence) return
      const online = normalizePresence(staffChannel.presenceState())
      listeners.onPresence(online)
    })

  staffChannel = channel

  ;(async () => {
    try {
      await supabase.realtime.setAuth()
    } catch {
      // ignore auth sync failure
    }
    if (staffChannel !== channel) return
    channel.subscribe(async (status) => {
      isSubscribed = status === 'SUBSCRIBED'
      if (isSubscribed && currentPresenceState && staffChannel === channel) {
        try {
          await channel.track(currentPresenceState)
        } catch {
          // ignore presence track failure
        }
      }
    })
  })()
}

export async function updateStaffStation(station) {
  if (!currentPresenceState) return
  currentPresenceState = {
    ...currentPresenceState,
    station: station || 'genel',
    online_at: new Date().toISOString()
  }

  if (staffChannel && isSubscribed) {
    try {
      await staffChannel.track(currentPresenceState)
    } catch {
      // ignore
    }
  } else if (listeners.onPresence) {
    listeners.onPresence([currentPresenceState])
  }
}

export async function updateStaffVisibility(isVisible) {
  if (!currentPresenceState) return
  if (currentPresenceState.visible === Boolean(isVisible)) return
  currentPresenceState = {
    ...currentPresenceState,
    visible: Boolean(isVisible),
    online_at: new Date().toISOString()
  }

  if (staffChannel && isSubscribed) {
    try {
      await staffChannel.track(currentPresenceState)
    } catch {
      // ignore
    }
  }
}

export async function sendStaffPing(payload) {
  const packet = {
    id: `ping-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fromId: payload.fromId,
    fromName: payload.fromName || 'Staff',
    fromStation: payload.fromStation || 'genel',
    targetId: payload.targetId || 'all',
    targetName: payload.targetName || '',
    preset: payload.preset || 'custom',
    urgency: payload.urgency === 'urgent' ? 'urgent' : 'normal',
    note: String(payload.note || '').trim().slice(0, 220),
    at: new Date().toISOString(),
    acks: []
  }

  if (localBc) {
    localBc.postMessage({ type: 'staff_ping', eventId: activeEventId, payload: packet })
  }

  if (isSupabaseConfigured && supabase && staffChannel) {
    if (!isSubscribed) {
      await new Promise((r) => setTimeout(r, 250))
    }
    await staffChannel.send({
      type: 'broadcast',
      event: 'staff_ping',
      payload: packet
    })
  }

  return packet
}

export async function sendStaffAck({ pingId, byId, byName, byStation }) {
  const ack = {
    pingId,
    byId,
    byName: byName || 'Staff',
    byStation: byStation || 'genel',
    at: new Date().toISOString()
  }

  if (localBc) {
    localBc.postMessage({ type: 'staff_ack', eventId: activeEventId, payload: ack })
  }

  if (isSupabaseConfigured && supabase && staffChannel) {
    if (!isSubscribed) {
      await new Promise((r) => setTimeout(r, 200))
    }
    await staffChannel.send({
      type: 'broadcast',
      event: 'staff_ack',
      payload: ack
    })
  }

  return ack
}

export function disconnectStaffComms() {
  if (staffChannel && supabase) {
    supabase.removeChannel(staffChannel)
  }
  staffChannel = null
  activeEventId = null
  isSubscribed = false
}

// ============================================================================
// ARKA PLAN WEB PUSH (SADECE ÇEVRİMDIŞI / EKRANI KAPALI GÖREVLİLERE)
// ============================================================================

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function fetchVapidPublicKey({ force = false } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return { configured: false, publicKey: null }
  }

  if (!force && cachedVapidConfig) {
    return cachedVapidConfig
  }

  if (!force) {
    try {
      const cached = sessionStorage.getItem(VAPID_CACHE_KEY)
      if (cached) {
        cachedVapidConfig = { configured: true, publicKey: cached }
        return cachedVapidConfig
      }
    } catch {
      // ignore
    }
  }

  const { data, error } = await supabase.functions.invoke('send-staff-push', {
    method: 'GET'
  })

  if (error || !data) {
    return { configured: false, publicKey: null }
  }

  if (data.configured && data.publicKey) {
    cachedVapidConfig = { configured: true, publicKey: data.publicKey }
    try {
      sessionStorage.setItem(VAPID_CACHE_KEY, data.publicKey)
    } catch {
      // ignore
    }
    return cachedVapidConfig
  }

  return { configured: false, publicKey: null }
}

export async function getStaffPushState() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.navigator?.standalone === true ||
      window.matchMedia?.('(display-mode: standalone)').matches === true)

  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window

  const iosNeedsHomeScreen = isIos && !isStandalone && !supported

  if (!supported) {
    return {
      supported: false,
      iosNeedsHomeScreen,
      permission: 'unsupported',
      subscribed: false,
      endpoint: ''
    }
  }

  const permission = Notification.permission
  let subscribed = false
  let endpoint = ''

  try {
    const reg = await navigator.serviceWorker.getRegistration()
    if (reg) {
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        subscribed = true
        endpoint = sub.endpoint || ''
      }
    }
  } catch {
    // ignore
  }

  return {
    supported: true,
    iosNeedsHomeScreen: false,
    permission,
    subscribed,
    endpoint
  }
}

export async function subscribeStaffPush({ userId, station = 'genel' }) {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    throw new Error('PUSH_UNSUPPORTED')
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('PERMISSION_DENIED')
  }

  const vapid = await fetchVapidPublicKey({ force: true })
  if (!vapid.configured || !vapid.publicKey) {
    // VAPID sunucu anahtarı henüz girilmemişse bile sekme açıkken yerel sistem bildirimi çalışır
    return {
      mode: 'local-only',
      subscribed: false,
      permission: 'granted'
    }
  }

  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid.publicKey)
    })
  }

  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('PUSH_KEYS_MISSING')
  }

  if (isSupabaseConfigured && supabase && userId) {
    const { error } = await supabase.from('staff_push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        station,
        user_agent: (navigator.userAgent || '').slice(0, 180),
        updated_at: new Date().toISOString()
      },
      { onConflict: 'endpoint' }
    )
    if (error) throw error
  }

  return {
    mode: 'web-push',
    subscribed: true,
    permission: 'granted',
    endpoint: json.endpoint
  }
}

export async function unsubscribeStaffPush() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) return
  const sub = await reg.pushManager.getSubscription()
  if (!sub) return

  const endpoint = sub.endpoint
  try {
    await sub.unsubscribe()
  } catch {
    // ignore
  }

  if (isSupabaseConfigured && supabase && endpoint) {
    await supabase.from('staff_push_subscriptions').delete().eq('endpoint', endpoint)
  }
}

// Güvenilir Arka Plan Push (iOS APNs & Android FCM):
// - Stale presence yüzünden bildirim kaybını önlemek için yalnızca göndereni (fromId) hariç tutar
// - 7 görevli x ~50 çağrı/gün = Supabase Free Tier'ın %0.01'inden azı
export async function dispatchStaffBackgroundPush({
  packet,
  title,
  body
}) {
  if (!isSupabaseConfigured || !supabase || !packet) {
    return { skipped: true }
  }

  const excludeUserIds = [packet.fromId].filter(Boolean)

  try {
    const { data, error } = await supabase.functions.invoke('send-staff-push', {
      method: 'POST',
      body: {
        id: packet.id,
        title,
        body,
        urgency: packet.urgency,
        targetId: packet.targetId,
        excludeUserIds,
        url: './staff'
      }
    })
    if (error) return { skipped: false, error }
    return data || { ok: true }
  } catch {
    return { skipped: false }
  }
}

// Kendi cihazında uçtan uca bildirim testi (Web Push abonesiyse gerçek APNs/FCM push, değilse SW bildirimi)
export async function sendSelfTestPush({ title, body, isWebPushSubscribed = false }) {
  const testId = `ping-test-${Date.now()}`

  if (isWebPushSubscribed && isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('send-staff-push', {
        method: 'POST',
        body: {
          id: testId,
          title,
          body,
          urgency: 'normal',
          testSelf: true,
          url: './staff'
        }
      })
      if (!error && data?.sent > 0) {
        return { ok: true, mode: 'web-push' }
      }
    } catch {
      // Yerel SW bildirimine düş
    }
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    const iconUrl = new URL('icon-192.png', window.location.origin + import.meta.env.BASE_URL).href
    const options = {
      body: body || '',
      tag: testId,
      renotify: true,
      silent: false,
      icon: iconUrl,
      badge: iconUrl,
      vibrate: [160, 70, 160],
      data: { id: testId }
    }
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready
        if (reg?.showNotification) {
          await reg.showNotification(title, options)
          return { ok: true, mode: 'local-sw' }
        }
      }
      new Notification(title, options)
      return { ok: true, mode: 'local' }
    } catch {
      return { ok: false, mode: 'none' }
    }
  }

  return { ok: false, mode: 'no-permission' }
}

// Sekme arka plandayken (ve Web Push kurulu değilse) Realtime üzerinden gelen pingi OS bildirimine düşürür
export async function showLocalStaffNotification(
  packet,
  { title, body },
  { skipIfWebPush = false } = {}
) {
  if (skipIfWebPush) return
  if (
    typeof document === 'undefined' ||
    !document.hidden ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return
  }

  const isUrgent = packet?.urgency === 'urgent'
  const iconUrl = new URL('icon-192.png', window.location.origin + import.meta.env.BASE_URL).href
  const options = {
    body: body || '',
    tag: packet?.id || 'medab-staff-ping',
    renotify: true,
    silent: false,
    icon: iconUrl,
    badge: iconUrl,
    vibrate: isUrgent ? [240, 80, 240, 80, 300] : [160, 70, 160],
    requireInteraction: isUrgent,
    data: { id: packet?.id || '' }
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration()
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options)
        return
      }
    }
    new Notification(title, options)
  } catch {
    // ignore
  }
}

// ============================================================================
// SES & TİTREŞİM (src/assets/nudge.mp3 + Web Audio fallback + bağımsız titreşim)
// ============================================================================

export function triggerPingVibration(urgent = false) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(urgent ? [240, 80, 240, 80, 300] : [140, 60, 140])
      return true
    }
  } catch {
    // ignore vibrate error
  }
  return false
}

export function unlockPingAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (AudioCtx) {
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx()
      }
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {})
      }
    }
  } catch {
    // ignore
  }

  if (audioUnlocked) return
  const audio = getNudgeAudio()
  if (!audio) return
  audioUnlocked = true
  try {
    const prevVol = audio.volume
    audio.volume = 0
    const p = audio.play()
    if (p && typeof p.then === 'function') {
      p.then(() => {
        audio.pause()
        audio.currentTime = 0
        audio.volume = prevVol
      }).catch(() => {
        audio.volume = prevVol
        audioUnlocked = false
      })
    }
  } catch {
    audioUnlocked = false
  }
}

function playSynthFallback(urgent = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = sharedAudioCtx || new AudioCtx()
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    const now = ctx.currentTime

    const notes = urgent ? [880, 1174.66, 880] : [587.33, 880]
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.11)
      gain.gain.setValueAtTime(0.001, now + i * 0.11)
      gain.gain.exponentialRampToValueAtTime(urgent ? 0.14 : 0.1, now + i * 0.11 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.16)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + i * 0.11)
      osc.stop(now + i * 0.11 + 0.18)
    })
  } catch {
    // ignore
  }
}

export function playZunePingTone(urgent = false, { playSound = true, vibrate = true } = {}) {
  if (vibrate) {
    triggerPingVibration(urgent)
  }

  if (!playSound) return

  const audio = getNudgeAudio()
  if (audio) {
    try {
      audio.pause()
      audio.currentTime = 0
      audio.volume = urgent ? 1.0 : 0.9
      const playPromise = audio.play()
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => playSynthFallback(urgent))
      }
      return
    } catch {
      // fall through
    }
  }

  playSynthFallback(urgent)
}
