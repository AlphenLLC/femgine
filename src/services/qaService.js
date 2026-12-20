import { supabase, isSupabaseConfigured, getActiveEventId } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic, withJitter } from './realtimeBus'

export async function fetchQuestions(eventId, { includeAll = false } = {}) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    return state.qaMessages.filter(
      (q) => includeAll || q.status === 'approved' || q.status === 'answered'
    )
  }

  let query = supabase
    .from('qa_messages')
    .select('id, event_id, body, author_label, vote_count, status, created_at')
    .eq('event_id', targetEventId)
    .order('vote_count', { ascending: false })
    .order('created_at', { ascending: false })

  if (!includeAll) {
    query = query.in('status', ['approved', 'answered'])
  }

  const { data, error } = await query
  if (error) throw error
  return data || []
}

export async function submitQuestion(eventId, { body, authorLabel }) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanBody = String(body || '').trim()
  if (cleanBody.length < 3) {
    throw new Error('Sorunuz en az 3 karakter olmalıdır.')
  }
  const cleanAuthor = String(authorLabel || '').trim() || 'Anonim'

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const created = {
      id: `qa-${Date.now()}`,
      event_id: targetEventId,
      body: cleanBody,
      author_label: cleanAuthor,
      vote_count: 0,
      status: 'approved', // Yerel önizlemede anında görünür; canlı Supabase'de moderasyon için 'pending'
      created_at: new Date().toISOString()
    }
    state.qaMessages.unshift(created)
    writeDemoState(state, 'qa')
    await broadcastPing(targetEventId, 'qa')
    return created
  }

  const { error } = await supabase
    .from('qa_messages')
    .insert({
      event_id: targetEventId,
      body: cleanBody,
      author_label: cleanAuthor,
      vote_count: 0,
      status: 'pending'
    })

  if (error) throw error
  await broadcastPing(targetEventId, 'qa_staff')
  return {
    id: `pending-${Date.now()}`,
    event_id: targetEventId,
    body: cleanBody,
    author_label: cleanAuthor,
    vote_count: 0,
    status: 'pending',
    created_at: new Date().toISOString()
  }
}

export async function upvoteQuestion(messageId, voterToken) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const key = `${messageId}:${voterToken}`
    if (state.qaVotes[key]) {
      return { ok: false, status: 'already_voted', message: 'Bu soruyu zaten desteklediniz.' }
    }
    const msg = state.qaMessages.find((m) => m.id === messageId)
    if (!msg) {
      return { ok: false, status: 'not_found', message: 'Soru bulunamadı.' }
    }
    msg.vote_count += 1
    state.qaVotes[key] = true
    writeDemoState(state, 'qa')
    await broadcastPing(state.event.id, 'qa')
    return { ok: true, status: 'upvoted', message: 'Oy eklendi.', message_row: msg }
  }

  const { data, error } = await supabase.rpc('upvote_qa_message', {
    p_message_id: messageId,
    p_voter_token: voterToken
  })

  if (error) throw error
  if (data?.ok) {
    const eventId = data?.message_row?.event_id || (await getActiveEventId())
    await broadcastPing(eventId, 'qa')
  }
  return data
}

export async function moderateQuestion(messageId, status) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const msg = state.qaMessages.find((m) => m.id === messageId)
    if (!msg) throw new Error('Soru bulunamadı.')
    msg.status = status
    writeDemoState(state, 'qa')
    await broadcastPing(state.event.id, 'qa')
    return msg
  }

  const { data, error } = await supabase
    .from('qa_messages')
    .update({ status })
    .eq('id', messageId)
    .select()
    .single()

  if (error) throw error
  await broadcastPing(data?.event_id, 'qa')
  return data
}

export function subscribeQuestions(eventId, onUpdate, { forStaff = false } = {}) {
  const unsubPublic = onRealtimeTopic(eventId, 'qa', () => {
    withJitter(onUpdate)
  })
  if (!forStaff) return unsubPublic
  const unsubStaff = onRealtimeTopic(eventId, 'qa_staff', onUpdate)
  return () => {
    unsubPublic()
    unsubStaff()
  }
}
