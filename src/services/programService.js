import { supabase, isSupabaseConfigured, getActiveEventId, resolveActiveEvent } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic, withJitter } from './realtimeBus'

export async function fetchActiveEvent() {
  if (!isSupabaseConfigured || !supabase) {
    return readDemoState().event
  }
  return resolveActiveEvent()
}

export async function fetchProgramSlots(eventId) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    return [...state.programSlots].sort((a, b) => a.sort_order - b.sort_order)
  }

  const { data, error } = await supabase
    .from('program_slots')
    .select('id, event_id, sort_order, time_label, title, room, speaker, status')
    .eq('event_id', targetEventId)
    .order('sort_order', { ascending: true })

  if (error) throw error
  return data || []
}

export async function createProgramSlot(payload) {
  const eventId = payload.event_id || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const maxOrder = state.programSlots.reduce((acc, s) => Math.max(acc, s.sort_order), 0)
    const created = {
      id: `slot-${Date.now()}`,
      event_id: eventId,
      sort_order: payload.sort_order ?? maxOrder + 1,
      time_label: payload.time_label,
      title: payload.title,
      room: payload.room || 'Ana Salon',
      speaker: payload.speaker || '',
      status: payload.status || 'upcoming'
    }
    state.programSlots.push(created)
    writeDemoState(state, 'program')
    await broadcastPing(eventId, 'program')
    return created
  }

  const { data, error } = await supabase
    .from('program_slots')
    .insert({
      event_id: eventId,
      sort_order: payload.sort_order,
      time_label: payload.time_label,
      title: payload.title,
      room: payload.room || 'Ana Salon',
      speaker: payload.speaker || '',
      status: payload.status || 'upcoming'
    })
    .select()
    .single()

  if (error) throw error
  await broadcastPing(eventId, 'program')
  return data
}

export async function updateProgramSlot(slotId, patch) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const idx = state.programSlots.findIndex((s) => s.id === slotId)
    if (idx === -1) throw new Error('Oturum bulunamadı.')
    state.programSlots[idx] = { ...state.programSlots[idx], ...patch }
    writeDemoState(state, 'program')
    await broadcastPing(state.event.id, 'program')
    return state.programSlots[idx]
  }

  const { data, error } = await supabase
    .from('program_slots')
    .update(patch)
    .eq('id', slotId)
    .select()
    .single()

  if (error) throw error
  await broadcastPing(data?.event_id, 'program')
  return data
}

export async function deleteProgramSlot(slotId) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.programSlots = state.programSlots.filter((s) => s.id !== slotId)
    writeDemoState(state, 'program')
    await broadcastPing(state.event.id, 'program')
    return true
  }

  const { error } = await supabase.from('program_slots').delete().eq('id', slotId)
  if (error) throw error
  const eventId = await getActiveEventId()
  await broadcastPing(eventId, 'program')
  return true
}

export async function swapProgramSlotOrder(slotA, slotB) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const a = state.programSlots.find((s) => s.id === slotA.id)
    const b = state.programSlots.find((s) => s.id === slotB.id)
    if (a && b) {
      const tmp = a.sort_order
      a.sort_order = b.sort_order
      b.sort_order = tmp
      writeDemoState(state, 'program')
      await broadcastPing(state.event.id, 'program')
    }
    return true
  }

  const [resA, resB] = await Promise.all([
    supabase.from('program_slots').update({ sort_order: slotB.sort_order }).eq('id', slotA.id),
    supabase.from('program_slots').update({ sort_order: slotA.sort_order }).eq('id', slotB.id)
  ])

  if (resA.error) throw resA.error
  if (resB.error) throw resB.error
  await broadcastPing(slotA.event_id, 'program')
  return true
}

export async function setLiveProgramSlot(slotId) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    let target = null
    state.programSlots = state.programSlots.map((slot) => {
      if (slot.id === slotId) {
        target = { ...slot, status: 'live' }
        return target
      }
      if (slot.status === 'live') {
        return { ...slot, status: 'past' }
      }
      return slot
    })
    if (!target) throw new Error('Oturum bulunamadı.')
    state.auditLogs.unshift({
      id: `log-${Date.now()}`,
      event_id: state.event.id,
      actor_id: 'staff-local',
      action: 'set_live_slot',
      target_token: target.title,
      result: 'live',
      created_at: new Date().toISOString()
    })
    writeDemoState(state, 'program')
    await broadcastPing(state.event.id, 'program')
    await broadcastPing(state.event.id, 'telemetry')
    return { ok: true, status: 'live', message: 'Oturum canlı yayına alındı.', slot: target }
  }

  const { data, error } = await supabase.rpc('set_live_program_slot', {
    p_slot_id: slotId
  })

  if (error) throw error
  const evId = data?.slot?.event_id || (await getActiveEventId())
  await broadcastPing(evId, 'program')
  await broadcastPing(evId, 'telemetry')
  return data
}

export async function toggleEventModule(eventId, moduleKey, enabled) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const current = Array.isArray(state.event.enabled_modules) ? state.event.enabled_modules : []
    state.event.enabled_modules = enabled
      ? [...new Set([...current, moduleKey])]
      : current.filter((k) => k !== moduleKey)
    writeDemoState(state, 'program')
    await broadcastPing(targetEventId, 'program', { event: state.event })
    return state.event
  }

  const { data, error } = await supabase.rpc('set_event_module_enabled', {
    p_event_id: targetEventId,
    p_module_key: moduleKey,
    p_enabled: Boolean(enabled)
  })

  if (error) throw error
  // Katılımcılara yayınlanan pakette görevli isimleri gönderilmez (yalnızca etkinlik verisi)
  const { last_change: _ignored, ...publicEvent } = data || {}
  await broadcastPing(targetEventId, 'program', { event: publicEvent })
  await broadcastPing(targetEventId, 'telemetry')
  return data
}

export async function fetchModuleAuditSummary(eventId) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    return { latest: null, by_module: {} }
  }

  const { data, error } = await supabase.rpc('get_module_audit_summary', {
    p_event_id: targetEventId
  })

  if (error) throw error
  return {
    latest: data?.latest || null,
    by_module: data?.by_module || {}
  }
}

export async function updateEventEnabledModules(eventId, enabledModules) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanList = Array.isArray(enabledModules) ? [...new Set(enabledModules)] : []

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.event.enabled_modules = cleanList
    writeDemoState(state, 'program')
    await broadcastPing(targetEventId, 'program', { event: state.event })
    return state.event
  }

  const { data, error } = await supabase
    .from('events')
    .update({ enabled_modules: cleanList })
    .eq('id', targetEventId)
    .select('id, slug, title, starts_at, venue, is_active, enabled_modules, pulse_config')
    .single()

  if (error) throw error
  await broadcastPing(targetEventId, 'program', { event: data })
  return data
}

export async function updateEventPulseConfig(eventId, pulseConfig) {
  const targetEventId = eventId || (await getActiveEventId())
  const rawOffset = Number(pulseConfig?.schedule_offset_min ?? 0) || 0
  const normalized = {
    show_certificate_card: Boolean(pulseConfig?.show_certificate_card ?? true),
    certificate_enabled: Boolean(pulseConfig?.certificate_enabled ?? false),
    feedback_enabled: Boolean(pulseConfig?.feedback_enabled ?? true),
    profile_qr_enabled: Boolean(pulseConfig?.profile_qr_enabled ?? true),
    allow_guest_interactions: Boolean(pulseConfig?.allow_guest_interactions ?? false),
    auto_schedule: Boolean(pulseConfig?.auto_schedule ?? true),
    schedule_offset_min: Math.max(-60, Math.min(180, Math.round(rawOffset))),
    require_checkin: Boolean(pulseConfig?.require_checkin ?? true),
    require_meal: Boolean(pulseConfig?.require_meal ?? false),
    min_session_ratings: Math.max(0, Math.min(20, Number(pulseConfig?.min_session_ratings ?? 0) || 0)),
    min_custom_responses: Math.max(0, Math.min(20, Number(pulseConfig?.min_custom_responses ?? 0) || 0))
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.event.pulse_config = normalized
    writeDemoState(state, 'program')
    await broadcastPing(targetEventId, 'program')
    return state.event
  }

  const { data, error } = await supabase
    .from('events')
    .update({ pulse_config: normalized })
    .eq('id', targetEventId)
    .select('id, slug, title, starts_at, venue, is_active, enabled_modules, pulse_config')
    .single()

  if (error) throw error
  await broadcastPing(targetEventId, 'program', { event: data })
  return data
}

export function subscribeProgramSlots(eventId, onUpdate) {
  return onRealtimeTopic(eventId, 'program', () => {
    withJitter(() => onUpdate(), 250, 900, `program:${eventId || 'default'}`)
  })
}
