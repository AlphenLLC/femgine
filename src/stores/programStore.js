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

export const useProgramStore = defineStore('program', () => {
  const cached = loadJson(CACHE_KEY, { event: null, slots: [] })

  const event = ref(cached.event)
  const slots = ref(cached.slots || [])
  const bookmarkedIds = ref(loadJson(BOOKMARKS_KEY, []))
  const loading = ref(false)
  const error = ref(null)
  const lastUpdatedAt = ref(null)

  let unsubscribe = null

  const sortedSlots = computed(() =>
    [...slots.value].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  )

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

  const pulseConfig = computed(() => ({
    ...DEFAULT_PULSE_CONFIG,
    ...(event.value?.pulse_config || {})
  }))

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
    unsubscribe = subscribeProgramSlots(event.value?.id, (payload) => {
      if (payload?.event && typeof payload.event === 'object') {
        event.value = { ...(event.value || {}), ...payload.event }
        lastUpdatedAt.value = new Date().toISOString()
        persistCache()
        return
      }
      loadProgram({ silent: true }).catch(() => {})
    })
  }

  function ensureLiveConnection() {
    reconnectRealtimeBusIfNeeded(event.value?.id)
  }

  function stopRealtime() {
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
