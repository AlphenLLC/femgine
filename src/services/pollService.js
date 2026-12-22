import { supabase, isSupabaseConfigured, getActiveEventId } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic, withJitter } from './realtimeBus'

let lastVotePingAt = 0

export async function fetchPolls(eventId, { includeAll = false } = {}) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    return state.polls.filter((p) => includeAll || p.is_active || p.is_closed)
  }

  let query = supabase
    .from('polls')
    .select(
      'id, event_id, question, is_active, is_closed, created_at, poll_options(id, poll_id, label, vote_count, sort_order)'
    )
    .eq('event_id', targetEventId)
    .order('created_at', { ascending: false })

  if (!includeAll) {
    query = query.or('is_active.eq.true,is_closed.eq.true')
  }

  const { data, error } = await query
  if (error) throw error

  return (data || []).map((poll) => ({
    ...poll,
    options: [...(poll.poll_options || [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    )
  }))
}

export async function castPollVote(pollId, optionId, voterToken) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const poll = state.polls.find((p) => p.id === pollId)
    if (!poll || !poll.is_active || poll.is_closed) {
      return {
        ok: false,
        status: 'closed',
        message: 'Bu anket şu anda oylamaya açık değil.'
      }
    }
    const opt = poll.options.find((o) => o.id === optionId)
    if (!opt) {
      return { ok: false, status: 'invalid_option', message: 'Seçenek bulunamadı.' }
    }
    const voteKey = `${pollId}:${voterToken}`
    const prevOptionId = state.pollVotes[voteKey]
    if (prevOptionId === optionId) {
      return {
        ok: true,
        status: 'same_option',
        message: 'Bu seçenek zaten seçili.',
        option: opt
      }
    }
    if (prevOptionId) {
      const prevOpt = poll.options.find((o) => o.id === prevOptionId)
      if (prevOpt) {
        prevOpt.vote_count = Math.max(0, (Number(prevOpt.vote_count) || 0) - 1)
      }
      opt.vote_count = (Number(opt.vote_count) || 0) + 1
      state.pollVotes[voteKey] = optionId
      writeDemoState(state, 'polls')
      await broadcastPing(state.event.id, 'polls')
      return {
        ok: true,
        status: 'changed',
        message: 'Oyunuz değiştirildi.',
        previous_option_id: prevOptionId,
        option: opt
      }
    }
    opt.vote_count = (Number(opt.vote_count) || 0) + 1
    state.pollVotes[voteKey] = optionId
    writeDemoState(state, 'polls')
    await broadcastPing(state.event.id, 'polls')
    return { ok: true, status: 'voted', message: 'Oyunuz kaydedildi.', option: opt }
  }

  const { data, error } = await supabase.rpc('cast_poll_vote', {
    p_poll_id: pollId,
    p_option_id: optionId,
    p_voter_token: voterToken
  })

  if (error) throw error
  if (data?.ok) {
    const now = Date.now()
    if (now - lastVotePingAt > 1200) {
      lastVotePingAt = now
      const eventId = await getActiveEventId()
      await broadcastPing(eventId, 'polls')
    }
  }
  return data
}

export async function createPoll(eventId, question, optionLabels) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanOptions = optionLabels.map((l) => l.trim()).filter(Boolean)
  if (!question.trim() || cleanOptions.length < 2) {
    throw new Error('Anket sorusu ve en az 2 seçenek girilmelidir.')
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const pollId = `poll-${Date.now()}`
    const created = {
      id: pollId,
      event_id: targetEventId,
      question: question.trim(),
      is_active: false,
      is_closed: false,
      options: cleanOptions.map((label, i) => ({
        id: `opt-${Date.now()}-${i}`,
        poll_id: pollId,
        label,
        vote_count: 0,
        sort_order: i + 1
      }))
    }
    state.polls.unshift(created)
    writeDemoState(state, 'polls')
    await broadcastPing(targetEventId, 'polls')
    return created
  }

  const { data: poll, error: pollError } = await supabase
    .from('polls')
    .insert({
      event_id: targetEventId,
      question: question.trim(),
      is_active: false,
      is_closed: false
    })
    .select()
    .single()

  if (pollError) throw pollError

  const optionRows = cleanOptions.map((label, i) => ({
    poll_id: poll.id,
    label,
    vote_count: 0,
    sort_order: i + 1
  }))

  const { data: opts, error: optError } = await supabase
    .from('poll_options')
    .insert(optionRows)
    .select()

  if (optError) throw optError
  await broadcastPing(targetEventId, 'polls')
  return { ...poll, options: opts || [] }
}

export async function updatePollState(pollId, { is_active, is_closed }) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const poll = state.polls.find((p) => p.id === pollId)
    if (!poll) throw new Error('Anket bulunamadı.')
    poll.is_active = Boolean(is_active)
    poll.is_closed = Boolean(is_closed)
    writeDemoState(state, 'polls')
    await broadcastPing(state.event.id, 'polls')
    return poll
  }

  const { data, error } = await supabase
    .from('polls')
    .update({ is_active: Boolean(is_active), is_closed: Boolean(is_closed) })
    .eq('id', pollId)
    .select()
    .single()

  if (error) throw error
  await broadcastPing(data?.event_id, 'polls')
  return data
}

export async function deletePoll(pollId) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.polls = state.polls.filter((p) => p.id !== pollId)
    writeDemoState(state, 'polls')
    await broadcastPing(state.event.id, 'polls')
    return true
  }

  const { error } = await supabase.from('polls').delete().eq('id', pollId)
  if (error) throw error
  const eventId = await getActiveEventId()
  await broadcastPing(eventId, 'polls')
  return true
}

export function subscribePolls(eventId, onUpdate) {
  return onRealtimeTopic(eventId, 'polls', () => {
    withJitter(onUpdate, 450, 1400, `polls:${eventId || 'default'}`)
  })
}
