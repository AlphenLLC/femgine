import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import {
  fetchActiveEvent,
  fetchProgramSlots,
  subscribeProgramSlots,
  toggleEventModule,
  updateEventEnabledModules,
  updateEventPulseConfig
} from '@/services/programService'
import { reconnectRealtimeBusIfNeeded } from '@/services/realtimeBus'
import { DEFAULT_ENABLED_MODULES, DEFAULT_PULSE_CONFIG } from '@/services/supabaseClient'

const CACHE_KEY = 'medab_program_cache_v1'
const BOOKMARKS_KEY = 'medab_program_bookmarks_v1'

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function parseSlotTimeRange(timeLabel) {
  const text = String(timeLabel || '').trim()
  const match = text.match(/(\d{1,2})\s*([:.])\s*(\d{2})\s*[–—-]\s*(\d{1,2})\s*[:.]\s*(\d{2})/)
  if (!match) return null
  const startH = Number(match[1])
  const sep = match[2]
  const startM = Number(match[3])
  const endH = Number(match[4])
  const endM = Number(match[5])
  if (startH > 23 || startM > 59 || endH > 23 || endM > 59) return null
  return {
    start: startH * 60 + startM,
    end: endH * 60 + endM,
    sep
  }
}

function formatMinutesLabel(totalMinutes, sep = '.') {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440
  const h = String(Math.floor(normalized / 60)).padStart(2, '0')
  const m = String(normalized % 60).padStart(2, '0')
  return `${h}${sep}${m}`
}

function getLocalDayKey(dateObj) {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return null
  return dateObj.getFullYear() * 10000 + (dateObj.getMonth() + 1) * 100 + dateObj.getDate()
}

export const useProgramStore = defineStore('program', () => {
  const cached = loadJson(CACHE_KEY, { event: null, slots: [] })

  const event = ref(cached.event)
  const slots = ref(cached.slots || [])
  const bookmarkedIds = ref(loadJson(BOOKMARKS_KEY, []))
  const loading = ref(false)
  const error = ref(null)
  const lastUpdatedAt = ref(null)
  const nowTick = ref(Date.now())

  let unsubscribe = null
  let clockTimer = null

  const pulseConfig = computed(() => ({
    ...DEFAULT_PULSE_CONFIG,
    ...(event.value?.pulse_config || {})
  }))

  const autoScheduleEnabled = computed(() => pulseConfig.value.auto_schedule !== false)
  const scheduleOffsetMin = computed(() => Number(pulseConfig.value.schedule_offset_min || 0))

  const sortedSlots = computed(() => {
    const ordered = [...slots.value].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    const offset = scheduleOffsetMin.value
    const autoOn = autoScheduleEnabled.value
    const nowDate = new Date(nowTick.value)
    const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes()
    const todayKey = getLocalDayKey(nowDate)
    const eventDayKey = event.value?.starts_at
      ? getLocalDayKey(new Date(event.value.starts_at))
      : null

    return ordered.map((slot) => {
      const range = parseSlotTimeRange(slot.time_label)
      if (!range) return { ...slot, raw_time_label: slot.time_label }

      const shiftedStart = range.start + offset
      const shiftedEnd = range.end + offset
      const displayTime =
        offset !== 0
          ? `${formatMinutesLabel(shiftedStart, range.sep)} – ${formatMinutesLabel(shiftedEnd, range.sep)}`
          : slot.time_label

      let computedStatus = slot.status
      if (autoOn) {
        if (eventDayKey !== null && todayKey !== null && todayKey < eventDayKey) {
          // Etkinlik günü henüz gelmedi: tüm oturumlar yaklaşan olarak görünür
          computedStatus = 'upcoming'
        } else if (eventDayKey !== null && todayKey !== null && todayKey > eventDayKey) {
          // Etkinlik günü geçti
          computedStatus = 'past'
        } else if (nowMinutes >= shiftedStart && nowMinutes < shiftedEnd) {
          computedStatus = 'live'
        } else if (nowMinutes >= shiftedEnd) {
          computedStatus = 'past'
        } else {
          computedStatus = 'upcoming'
        }
      }

      return {
        ...slot,
        raw_time_label: slot.time_label,
        time_label: displayTime,
        status: computedStatus
      }
    })
  })

  const liveSlot = computed(
    () => sortedSlots.value.find((slot) => slot.status === 'live') || null
  )

  const nextSlot = computed(
    () => sortedSlots.value.find((slot) => slot.status === 'upcoming') || null
  )

  const enabledModules = computed(() => {
    const raw = event.value?.enabled_modules
    if (Array.isArray(raw)) return raw
    return DEFAULT_ENABLED_MODULES
  })

  function isModuleEnabled(key) {
    if (key === 'ayarlar') return true
    return enabledModules.value.includes(key)
  }

  async function saveEnabledModules(nextList) {
    const updated = await updateEventEnabledModules(event.value?.id, nextList)
    if (updated) {
      event.value = { ...(event.value || {}), ...updated }
      persistCache()
    }
    return updated
  }

  async function setModuleEnabled(moduleKey, enabled) {
    const updated = await toggleEventModule(event.value?.id, moduleKey, enabled)
    if (updated) {
      event.value = { ...(event.value || {}), ...updated }
      persistCache()
    }
    return updated
  }

  async function savePulseConfig(nextConfig) {
    const updated = await updateEventPulseConfig(event.value?.id, nextConfig)
    if (updated) {
      event.value = { ...(event.value || {}), ...updated }
      persistCache()
    }
    return updated
  }

  function getLiveSlot() {
    return liveSlot.value
  }

  function persistCache() {
    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ event: event.value, slots: slots.value })
      )
    } catch {
      // ignore storage quota errors
    }
  }

  function isBookmarked(slotId) {
    return bookmarkedIds.value.includes(slotId)
  }

  function toggleBookmark(slotId) {
    if (isBookmarked(slotId)) {
      bookmarkedIds.value = bookmarkedIds.value.filter((id) => id !== slotId)
    } else {
      bookmarkedIds.value = [...bookmarkedIds.value, slotId]
    }
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarkedIds.value))
    } catch {
      // ignore
    }
  }

  async function loadProgram({ silent = false } = {}) {
    if (!silent) loading.value = true
    error.value = null
    try {
      const ev = await fetchActiveEvent()
      if (ev) event.value = ev
      const list = await fetchProgramSlots(ev?.id)
      slots.value = list
      lastUpdatedAt.value = new Date().toISOString()
      persistCache()
    } catch (err) {
      error.value = err?.message || 'Program verileri alınamadı.'
      // Çevrimdışı önbellek varsa onu koru
      if (slots.value.length === 0 && cached.slots?.length) {
        slots.value = cached.slots
      }
      throw err
    } finally {
      if (!silent) loading.value = false
    }
  }

  function startRealtime() {
    stopRealtime()
    nowTick.value = Date.now()
    // 0 Supabase sorgusu: yerel saat her 15 sn'de kontrol edilerek oturum durumu anında güncellenir
    clockTimer = setInterval(() => {
      nowTick.value = Date.now()
    }, 15000)

    unsubscribe = subscribeProgramSlots(event.value?.id, () => {
      // Güvenlik: genel Broadcast paketindeki veriye doğrudan güvenilmez, DB'den doğrulanmış kayıt çekilir
      loadProgram({ silent: true }).catch(() => {})
    })
  }

  function ensureLiveConnection() {
    nowTick.value = Date.now()
    reconnectRealtimeBusIfNeeded(event.value?.id)
  }

  function stopRealtime() {
    if (clockTimer) {
      clearInterval(clockTimer)
      clockTimer = null
    }
    if (typeof unsubscribe === 'function') {
      unsubscribe()
      unsubscribe = null
    }
  }

  return {
    event,
    slots,
    sortedSlots,
    liveSlot,
    nextSlot,
    enabledModules,
    pulseConfig,
    autoScheduleEnabled,
    scheduleOffsetMin,
    bookmarkedIds,
    loading,
    error,
    lastUpdatedAt,
    getLiveSlot,
    isModuleEnabled,
    saveEnabledModules,
    setModuleEnabled,
    savePulseConfig,
    isBookmarked,
    toggleBookmark,
    loadProgram,
    startRealtime,
    ensureLiveConnection,
    stopRealtime
  }
})
