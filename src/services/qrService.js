import { supabase, isSupabaseConfigured, getActiveEventId } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic } from './realtimeBus'

export async function fetchRegistrationByToken(token) {
  const clean = String(token || '').trim()
  if (!clean) return null

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    return (
      state.registrations.find(
        (r) => r.checkin_token === clean || r.meal_token === clean
      ) || null
    )
  }

  const { data, error } = await supabase.rpc('get_registration_by_token', {
    p_token: clean
  })
  if (error) throw error
  return data || null
}

export async function verifyQrCheckin(token) {
  const clean = String(token || '').trim()
  if (!clean) {
    return { ok: false, status: 'invalid', message: 'Geçersiz veya boş QR kodu.' }
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const reg = state.registrations.find((r) => r.checkin_token === clean)
    if (!reg) {
      state.auditLogs.unshift({
        id: `log-${Date.now()}`,
        event_id: state.event.id,
        actor_id: 'staff-local',
        action: 'checkin_verify',
        target_token: clean,
        result: 'not_found',
        created_at: new Date().toISOString()
      })
      writeDemoState(state, 'qr')
      return { ok: false, status: 'not_found', message: 'Yaka kartı kaydı bulunamadı.' }
    }
    if (reg.checked_in_at) {
      return {
        ok: false,
        status: 'already_used',
        message: 'Bu yaka kartı ile daha önce giriş yapılmış.',
        registration: reg
      }
    }
    reg.checked_in_at = new Date().toISOString()
    state.auditLogs.unshift({
      id: `log-${Date.now()}`,
      event_id: state.event.id,
      actor_id: 'staff-local',
      action: 'checkin_verify',
      target_token: clean,
      result: 'success',
      created_at: reg.checked_in_at
    })
    writeDemoState(state, 'qr')
    await broadcastPing(reg.event_id, 'registration', {
      kind: 'checkin',
      checkin_token: reg.checkin_token,
      meal_token: reg.meal_token,
      checked_in_at: reg.checked_in_at,
      meal_claimed_at: reg.meal_claimed_at
    })
    await broadcastPing(reg.event_id, 'telemetry')
    return { ok: true, status: 'checked_in', message: 'Giriş onaylandı.', registration: reg }
  }

  const { data, error } = await supabase.rpc('verify_qr_checkin', {
    p_token: clean
  })
  if (error) throw error
  if (data?.ok && data?.registration) {
    const reg = data.registration
    await broadcastPing(reg.event_id, 'registration', {
      kind: 'checkin',
      checkin_token: reg.checkin_token,
      meal_token: reg.meal_token,
      checked_in_at: reg.checked_in_at,
      meal_claimed_at: reg.meal_claimed_at
    })
    await broadcastPing(reg.event_id, 'telemetry')
  }
  return data
}

export async function claimMealCoupon(token) {
  const clean = String(token || '').trim()
  if (!clean) {
    return { ok: false, status: 'invalid', message: 'Geçersiz veya boş yemek kuponu kodu.' }
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const reg = state.registrations.find((r) => r.meal_token === clean)
    if (!reg) {
      state.auditLogs.unshift({
        id: `log-${Date.now()}`,
        event_id: state.event.id,
        actor_id: 'staff-local',
        action: 'meal_claim',
        target_token: clean,
        result: 'not_found',
        created_at: new Date().toISOString()
      })
      writeDemoState(state, 'qr')
      return { ok: false, status: 'not_found', message: 'Yemek kuponu bulunamadı.' }
    }
    if (reg.meal_claimed_at) {
      return {
        ok: false,
        status: 'already_used',
        message: 'Bu yemek kuponu daha önce kullanılmış.',
        registration: reg
      }
    }
    reg.meal_claimed_at = new Date().toISOString()
    state.auditLogs.unshift({
      id: `log-${Date.now()}`,
      event_id: state.event.id,
      actor_id: 'staff-local',
      action: 'meal_claim',
      target_token: clean,
      result: 'success',
      created_at: reg.meal_claimed_at
    })
    writeDemoState(state, 'qr')
    await broadcastPing(reg.event_id, 'registration', {
      kind: 'meal',
      checkin_token: reg.checkin_token,
      meal_token: reg.meal_token,
      checked_in_at: reg.checked_in_at,
      meal_claimed_at: reg.meal_claimed_at
    })
    await broadcastPing(reg.event_id, 'telemetry')
    return {
      ok: true,
      status: 'claimed',
      message: 'Yemek kuponu onaylandı ve düşüldü.',
      registration: reg
    }
  }

  const { data, error } = await supabase.rpc('claim_meal_coupon', {
    p_token: clean
  })
  if (error) throw error
  if (data?.ok && data?.registration) {
    const reg = data.registration
    await broadcastPing(reg.event_id, 'registration', {
      kind: 'meal',
      checkin_token: reg.checkin_token,
      meal_token: reg.meal_token,
      checked_in_at: reg.checked_in_at,
      meal_claimed_at: reg.meal_claimed_at
    })
    await broadcastPing(reg.event_id, 'telemetry')
  }
  return data
}

export async function fetchRegistrations(eventId) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    return readDemoState().registrations
  }

  const { data, error } = await supabase
    .from('registrations')
    .select(
      'id, event_id, full_name, group_label, seat_label, checkin_token, meal_token, checked_in_at, meal_claimed_at'
    )
    .eq('event_id', targetEventId)
    .order('full_name', { ascending: true })

  if (error) throw error
  return data || []
}

export async function fetchAuditLogs(eventId, limit = 40) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    return readDemoState().auditLogs.slice(0, limit)
  }

  const { data, error } = await supabase
    .from('audit_logs')
    .select('id, event_id, actor_id, action, target_token, result, created_at')
    .or(`event_id.eq.${targetEventId},event_id.is.null`)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data || []
}

export function subscribeRegistrationUpdate(eventId, onUpdate) {
  return onRealtimeTopic(eventId, 'registration', onUpdate)
}

export function subscribeAuditLogs(eventId, onUpdate) {
  return onRealtimeTopic(eventId, 'telemetry', onUpdate)
}
