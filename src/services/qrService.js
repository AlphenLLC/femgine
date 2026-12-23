import { supabase, isSupabaseConfigured, getActiveEventId } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic } from './realtimeBus'

// Başında 0 olmadan 10 haneli telefon numarasını veya klasik MEDAB kodunu normalize eder
export function normalizeAttendeeIdentifier(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''
  if (/^[0-9\s+\-()]+$/.test(trimmed)) {
    let digits = trimmed.replace(/[^0-9]/g, '')
    if (digits.length === 12 && digits.startsWith('90')) {
      digits = digits.slice(2)
    } else if (digits.length === 13 && digits.startsWith('090')) {
      digits = digits.slice(3)
    } else if (digits.length === 11 && digits.startsWith('0')) {
      digits = digits.slice(1)
    }
    return digits
  }
  return trimmed.toUpperCase()
}

export async function fetchRegistrationByToken(token) {
  const clean = normalizeAttendeeIdentifier(token)
  if (!clean) return null

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    return (
      state.registrations.find(
        (r) =>
          normalizeAttendeeIdentifier(r.checkin_token) === clean ||
          normalizeAttendeeIdentifier(r.meal_token) === clean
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
  const clean = normalizeAttendeeIdentifier(token)
  if (!clean) {
    return { ok: false, status: 'invalid', message: 'Geçersiz veya boş QR / telefon kodu.' }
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
  const clean = normalizeAttendeeIdentifier(token)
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

export async function createRegistrationStaff(
  eventId,
  {
    fullName,
    checkinToken,
    groupLabel = 'MedAB Katılımcısı',
    seatLabel = 'Serbest Oturma',
    markCheckedIn = false
  }
) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanName = String(fullName || '').trim()
  const cleanToken = normalizeAttendeeIdentifier(checkinToken)
  const cleanGroup = String(groupLabel || '').trim() || 'MedAB Katılımcısı'
  const cleanSeat = String(seatLabel || '').trim() || 'Serbest Oturma'

  if (cleanName.length < 2) {
    return { ok: false, status: 'invalid_name', message: 'Lütfen katılımcı adını ve soyadını girin.' }
  }
  if (cleanToken.length < 4) {
    return {
      ok: false,
      status: 'invalid_token',
      message: 'Geçerli bir telefon numarası veya katılımcı kodu girin.'
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const duplicate = state.registrations.some(
      (r) => normalizeAttendeeIdentifier(r.checkin_token) === cleanToken
    )
    if (duplicate) {
      return {
        ok: false,
        status: 'duplicate',
        message: 'Bu telefon numarası veya kod ile kayıtlı bir katılımcı zaten var.'
      }
    }
    const nowIso = new Date().toISOString()
    const created = {
      id: `reg-${Date.now()}`,
      event_id: targetEventId,
      full_name: cleanName,
      group_label: cleanGroup,
      seat_label: cleanSeat,
      checkin_token: cleanToken,
      meal_token: `MEDAB-MEAL-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
      checked_in_at: markCheckedIn ? nowIso : null,
      meal_claimed_at: null
    }
    state.registrations.push(created)
    writeDemoState(state, 'qr')
    if (markCheckedIn) {
      await broadcastPing(targetEventId, 'telemetry')
    }
    return { ok: true, status: 'created', message: 'Katılımcı eklendi.', registration: created }
  }

  const { data, error } = await supabase.rpc('create_registration_staff', {
    p_event_id: targetEventId,
    p_full_name: cleanName,
    p_checkin_token: cleanToken,
    p_group_label: cleanGroup,
    p_seat_label: cleanSeat,
    p_mark_checked_in: Boolean(markCheckedIn)
  })
  if (error) throw error
  if (data?.ok && markCheckedIn) {
    await broadcastPing(targetEventId, 'telemetry')
  }
  return data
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
