import { supabase, isSupabaseConfigured, getActiveEventId } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic, withJitter } from './realtimeBus'

export async function submitSupportTicket(eventId, { category, note }) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanNote = String(note || '').trim()
  if (cleanNote.length < 2) {
    throw new Error('Lütfen kısa bir açıklama veya konum bilgisi yazın.')
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const ticket = {
      id: `sup-${Date.now()}`,
      event_id: targetEventId,
      category,
      note: cleanNote,
      status: 'open',
      created_at: new Date().toISOString()
    }
    state.supportTickets.unshift(ticket)
    writeDemoState(state, 'support')
    return ticket
  }

  const { error } = await supabase
    .from('support_tickets')
    .insert({
      event_id: targetEventId,
      category,
      note: cleanNote,
      status: 'open'
    })

  if (error) throw error
  await broadcastPing(targetEventId, 'support')
  return {
    id: `open-${Date.now()}`,
    event_id: targetEventId,
    category,
    note: cleanNote,
    status: 'open',
    created_at: new Date().toISOString()
  }
}

export async function fetchSupportTickets(eventId) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    return readDemoState().supportTickets
  }

  const { data, error } = await supabase
    .from('support_tickets')
    .select('id, event_id, category, note, status, created_at')
    .eq('event_id', targetEventId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function updateSupportTicketStatus(ticketId, status) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const ticket = state.supportTickets.find((t) => t.id === ticketId)
    if (!ticket) throw new Error('Destek kaydı bulunamadı.')
    ticket.status = status
    writeDemoState(state, 'support')
    return ticket
  }

  const { data, error } = await supabase
    .from('support_tickets')
    .update({ status })
    .eq('id', ticketId)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function submitPulseRating(eventId, { slotId, voterToken, rating, comment }) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.pulseRatings[`${slotId}:${voterToken}`] = {
      slot_id: slotId,
      rating,
      comment: comment || '',
      created_at: new Date().toISOString()
    }
    writeDemoState(state, 'pulse')
    return { ok: true, message: 'Nabız puanınız kaydedildi.' }
  }

  const { data, error } = await supabase.rpc('submit_pulse_rating', {
    p_event_id: targetEventId,
    p_slot_id: slotId,
    p_voter_token: voterToken,
    p_rating: Number(rating),
    p_comment: String(comment || '').trim()
  })

  if (error) throw error
  return data
}

// ----------------------------------------------------------------------------
// Özel Nabız Soruları (5'li puanlı, açık uçlu, seçenekli)
// ----------------------------------------------------------------------------

export async function fetchPulseQuestions(eventId, { includeAll = false } = {}) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const list = state.pulseQuestions || []
    return list.filter((q) => includeAll || q.is_active)
  }

  let query = supabase
    .from('pulse_questions')
    .select('id, event_id, prompt, question_type, options, is_required, is_active, sort_order, created_at')
    .eq('event_id', targetEventId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (!includeAll) {
    query = query.eq('is_active', true)
  }

  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function createPulseQuestion(
  eventId,
  { prompt, questionType = 'rating_5', options = [], isRequired = false }
) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanPrompt = String(prompt || '').trim()
  if (cleanPrompt.length < 2) {
    throw new Error('Lütfen en az 2 karakterlik bir soru metni yazın.')
  }

  const cleanOptions =
    questionType === 'single_choice'
      ? (options || []).map((o) => String(o || '').trim()).filter(Boolean)
      : []

  if (questionType === 'single_choice' && cleanOptions.length < 2) {
    throw new Error('Seçenekli soru için en az 2 seçenek girilmelidir.')
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    if (!Array.isArray(state.pulseQuestions)) state.pulseQuestions = []
    const created = {
      id: `pq-${Date.now()}`,
      event_id: targetEventId,
      prompt: cleanPrompt,
      question_type: questionType,
      options: cleanOptions,
      is_required: Boolean(isRequired),
      is_active: true,
      sort_order: state.pulseQuestions.length + 1,
      created_at: new Date().toISOString()
    }
    state.pulseQuestions.push(created)
    writeDemoState(state, 'pulse')
    const pingData = { action: 'created', questionId: created.id }
    await Promise.all([
      broadcastPing(targetEventId, 'pulse', pingData),
      broadcastPing(targetEventId, 'pulse_staff', pingData)
    ])
    return created
  }

  const { data, error } = await supabase
    .from('pulse_questions')
    .insert({
      event_id: targetEventId,
      prompt: cleanPrompt,
      question_type: questionType,
      options: cleanOptions,
      is_required: Boolean(isRequired),
      is_active: true
    })
    .select()
    .single()

  if (error) throw error
  const pingData = { action: 'created', questionId: data.id }
  await Promise.all([
    broadcastPing(targetEventId, 'pulse', pingData),
    broadcastPing(targetEventId, 'pulse_staff', pingData)
  ])
  return data
}

export async function updatePulseQuestion(questionId, patch) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const item = (state.pulseQuestions || []).find((q) => q.id === questionId)
    if (!item) throw new Error('Soru bulunamadı.')
    Object.assign(item, patch)
    writeDemoState(state, 'pulse')
    const pingData = { action: 'updated', questionId: item.id, is_active: item.is_active }
    await Promise.all([
      broadcastPing(state.event.id, 'pulse', pingData),
      broadcastPing(state.event.id, 'pulse_staff', pingData)
    ])
    return item
  }

  const { data, error } = await supabase
    .from('pulse_questions')
    .update(patch)
    .eq('id', questionId)
    .select()
    .single()

  if (error) throw error
  const targetEventId = data?.event_id || (await getActiveEventId())
  const pingData = { action: 'updated', questionId: data.id, is_active: data.is_active }
  await Promise.all([
    broadcastPing(targetEventId, 'pulse', pingData),
    broadcastPing(targetEventId, 'pulse_staff', pingData)
  ])
  return data
}

export async function deletePulseQuestion(questionId, eventId = null) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.pulseQuestions = (state.pulseQuestions || []).filter((q) => q.id !== questionId)
    state.pulseAnswers = (state.pulseAnswers || []).filter((a) => a.question_id !== questionId)
    writeDemoState(state, 'pulse')
    const pingData = { action: 'deleted', questionId }
    await Promise.all([
      broadcastPing(state.event.id, 'pulse', pingData),
      broadcastPing(state.event.id, 'pulse_staff', pingData)
    ])
    return true
  }

  const { error } = await supabase.from('pulse_questions').delete().eq('id', questionId)
  if (error) throw error
  const targetEventId = eventId || (await getActiveEventId())
  const pingData = { action: 'deleted', questionId }
  await Promise.all([
    broadcastPing(targetEventId, 'pulse', pingData),
    broadcastPing(targetEventId, 'pulse_staff', pingData)
  ])
  return true
}

export async function submitPulseAnswer(
  eventId,
  { questionId, voterToken, rating = null, answerText = '' }
) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    if (!Array.isArray(state.pulseAnswers)) state.pulseAnswers = []
    const existingIdx = state.pulseAnswers.findIndex(
      (a) => a.question_id === questionId && a.voter_token === voterToken
    )
    const row = {
      id: `pa-${Date.now()}`,
      event_id: targetEventId,
      question_id: questionId,
      voter_token: voterToken,
      rating: rating != null ? Number(rating) : null,
      answer_text: String(answerText || '').trim(),
      created_at: new Date().toISOString()
    }
    if (existingIdx >= 0) {
      state.pulseAnswers[existingIdx] = row
    } else {
      state.pulseAnswers.push(row)
    }
    writeDemoState(state, 'pulse')
    return { ok: true, message: 'Yanıtınız kaydedildi.', answer: row }
  }

  const { data, error } = await supabase.rpc('submit_pulse_answer', {
    p_event_id: targetEventId,
    p_question_id: questionId,
    p_voter_token: voterToken,
    p_rating: rating != null ? Number(rating) : null,
    p_answer_text: String(answerText || '').trim()
  })

  if (error) throw error
  if (data?.ok) {
    await broadcastPing(targetEventId, 'pulse_staff')
  }
  return data
}

export async function fetchPulseAnswers(eventId) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    return readDemoState().pulseAnswers || []
  }

  const { data, error } = await supabase
    .from('pulse_answers')
    .select('id, event_id, question_id, voter_token, rating, answer_text, created_at')
    .eq('event_id', targetEventId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

// ----------------------------------------------------------------------------
// Genel Etkinlik Geri Bildirimleri (Katılımcıdan Serbest Geri Bildirim)
// ----------------------------------------------------------------------------

export async function submitEventFeedback(
  eventId,
  { voterToken, body, rating = null, isAnonymous = false }
) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanBody = String(body || '').trim()
  if (cleanBody.length < 2) {
    throw new Error('Lütfen en az 2 karakterlik bir geri bildirim yazın.')
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    if (!Array.isArray(state.eventFeedback)) state.eventFeedback = []
    const item = {
      id: `fb-${Date.now()}`,
      event_id: targetEventId,
      voter_token: voterToken || 'demo',
      sender_name: 'Katılımcı',
      is_anonymous: Boolean(isAnonymous),
      rating: rating != null ? Number(rating) : null,
      body: cleanBody,
      created_at: new Date().toISOString()
    }
    state.eventFeedback.unshift(item)
    writeDemoState(state, 'pulse')
    return { ok: true, message: 'Geri bildiriminiz iletildi.', feedback: item }
  }

  const { data, error } = await supabase.rpc('submit_event_feedback', {
    p_event_id: targetEventId,
    p_voter_token: voterToken,
    p_body: cleanBody,
    p_rating: rating != null ? Number(rating) : null,
    p_is_anonymous: Boolean(isAnonymous)
  })

  if (error) throw error
  if (data?.ok) {
    await broadcastPing(targetEventId, 'pulse_staff')
  }
  return data
}

export async function fetchEventFeedback(eventId) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    return readDemoState().eventFeedback || []
  }

  const { data, error } = await supabase
    .from('event_feedback')
    .select('id, event_id, voter_token, sender_name, is_anonymous, rating, body, created_at')
    .eq('event_id', targetEventId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function deleteEventFeedback(feedbackId) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.eventFeedback = (state.eventFeedback || []).filter((f) => f.id !== feedbackId)
    writeDemoState(state, 'pulse')
    return true
  }

  const { error } = await supabase.from('event_feedback').delete().eq('id', feedbackId)
  if (error) throw error
  return true
}

export function subscribePulseQuestions(eventId, onUpdate, { forStaff = false } = {}) {
  const keyBase = eventId || 'default'

  const handlePublicPing = (payload = {}) => {
    if (payload?.action === 'deleted') {
      onUpdate(payload)
      return
    }
    if (payload?.action === 'created' || payload?.action === 'updated') {
      withJitter(() => onUpdate(payload), 80, 340, `pulse-state:${keyBase}`)
      return
    }
    withJitter(() => onUpdate(payload), 350, 1000, `pulse:${keyBase}`)
  }

  const unsubPublic = onRealtimeTopic(eventId, 'pulse', handlePublicPing)
  if (!forStaff) return unsubPublic

  const unsubStaff = onRealtimeTopic(eventId, 'pulse_staff', (payload = {}) => {
    withJitter(() => onUpdate(payload), 200, 520, `pulse_staff:${keyBase}`)
  })
  return () => {
    unsubPublic()
    unsubStaff()
  }
}

export function subscribeSupportTickets(eventId, onUpdate) {
  return onRealtimeTopic(eventId, 'support', onUpdate)
}
