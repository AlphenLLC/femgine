import { supabase, isSupabaseConfigured, getActiveEventId } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic, withJitter } from './realtimeBus'

let lastVotePingAt = 0

export async function fetchPolls(eventId, { includeAll = false } = {}) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    return state.polls
      .filter((p) => includeAll || p.is_active || p.is_closed)
      .map((p) => {
        const hideNow = !includeAll && Boolean(p.hide_results_until_closed)
        return {
          ...p,
          hide_results_until_closed: Boolean(p.hide_results_until_closed),
          options: (p.options || []).map((o) => ({
            ...o,
            vote_count: hideNow ? null : o.vote_count
          }))
        }
      })
  }

  // Katılımcı ekranı: gizli sonuçlu anketlerde vote_count veritabanında maskelenir (tek hafif RPC çağrısı)
  if (!includeAll) {
    const { data, error } = await supabase.rpc('get_public_polls', {
      p_event_id: targetEventId
    })
    if (error) throw error
    return Array.isArray(data) ? data : []
  }

  // Görevli konsolu: taslaklar dahil tüm anketleri ve canlı oy sayılarını görür
  const { data, error } = await supabase
    .from('polls')
    .select(
      'id, event_id, question, is_active, is_closed, hide_results_until_closed, created_at, poll_options(id, poll_id, label, vote_count, sort_order)'
    )
    .eq('event_id', targetEventId)
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data || []).map((poll) => ({
    ...poll,
    hide_results_until_closed: Boolean(poll.hide_results_until_closed),
    options: [...(poll.poll_options || [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    )
  }))
}

export async function castPollVote(pollId, optionId, voterToken, { isBlind = false } = {}) {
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
    const blindPoll = Boolean(isBlind || poll.hide_results_until_closed)
    const voteKey = `${pollId}:${voterToken}`
    const prevOptionId = state.pollVotes[voteKey]
    if (prevOptionId === optionId) {
      return {
        ok: true,
        status: 'same_option',
        message: 'Bu seçenek zaten seçili.',
        option: blindPoll ? { ...opt, vote_count: null } : opt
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
      await broadcastPing(state.event.id, blindPoll ? 'polls_staff' : 'polls', {
        action: 'vote',
        pollId
      })
      return {
        ok: true,
        status: 'changed',
        message: 'Oyunuz değiştirildi.',
        previous_option_id: prevOptionId,
        option: blindPoll ? { ...opt, vote_count: null } : opt
      }
    }
    opt.vote_count = (Number(opt.vote_count) || 0) + 1
    state.pollVotes[voteKey] = optionId
    writeDemoState(state, 'polls')
    await broadcastPing(state.event.id, blindPoll ? 'polls_staff' : 'polls', {
      action: 'vote',
      pollId
    })
    return {
      ok: true,
      status: 'voted',
      message: 'Oyunuz kaydedildi.',
      option: blindPoll ? { ...opt, vote_count: null } : opt
    }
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
      // Sonuçları gizli anketlerde katılımcı cihazlarını boşuna yenileme — yalnızca görevli konsoluna ping at
      await broadcastPing(eventId, isBlind ? 'polls_staff' : 'polls', {
        action: 'vote',
        pollId
      })
    }
  }
  return data
}

export async function createPoll(
  eventId,
  question,
  optionLabels,
  { hideResultsUntilClosed = false } = {}
) {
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
      hide_results_until_closed: Boolean(hideResultsUntilClosed),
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
    await broadcastPing(targetEventId, 'polls_staff', { action: 'created', pollId })
    return created
  }

  const { data: poll, error: pollError } = await supabase
    .from('polls')
    .insert({
      event_id: targetEventId,
      question: question.trim(),
      is_active: false,
      is_closed: false,
      hide_results_until_closed: Boolean(hideResultsUntilClosed)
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
  // Taslak oluşturulduğunda katılımcıları gereksiz yere yenileme; sadece görevli ekranlarını güncelle
  await broadcastPing(targetEventId, 'polls_staff', { action: 'created', pollId: poll.id })
  return { ...poll, options: opts || [] }
}

export async function updatePollState(pollId, patch = {}) {
  const updates = {}
  if (typeof patch.is_active === 'boolean') updates.is_active = patch.is_active
  if (typeof patch.is_closed === 'boolean') updates.is_closed = patch.is_closed
  if (typeof patch.hide_results_until_closed === 'boolean') {
    updates.hide_results_until_closed = patch.hide_results_until_closed
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const poll = state.polls.find((p) => p.id === pollId)
    if (!poll) throw new Error('Anket bulunamadı.')
    Object.assign(poll, updates)
    writeDemoState(state, 'polls')
    const pingData = {
      action: 'state',
      pollId: poll.id,
      is_active: poll.is_active,
      is_closed: poll.is_closed,
      hide_results_until_closed: Boolean(poll.hide_results_until_closed)
    }
    await Promise.all([
      broadcastPing(state.event.id, 'polls', pingData),
      broadcastPing(state.event.id, 'polls_staff', pingData)
    ])
    return poll
  }

  const { data, error } = await supabase
    .from('polls')
    .update(updates)
    .eq('id', pollId)
    .select('id, event_id, question, is_active, is_closed, hide_results_until_closed')
    .single()

  if (error) throw error
  const targetEventId = data?.event_id || (await getActiveEventId())
  const pingData = {
    action: 'state',
    pollId: data.id,
    is_active: data.is_active,
    is_closed: data.is_closed,
    hide_results_until_closed: Boolean(data.hide_results_until_closed)
  }
  await Promise.all([
    broadcastPing(targetEventId, 'polls', pingData),
    broadcastPing(targetEventId, 'polls_staff', pingData)
  ])
  return data
}

export async function deletePoll(pollId, eventId = null) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    state.polls = state.polls.filter((p) => p.id !== pollId)
    writeDemoState(state, 'polls')
    const pingData = { action: 'deleted', pollId }
    await Promise.all([
      broadcastPing(state.event.id, 'polls', pingData),
      broadcastPing(state.event.id, 'polls_staff', pingData)
    ])
    return true
  }

  const { error } = await supabase.from('polls').delete().eq('id', pollId)
  if (error) throw error
  const targetEventId = eventId || (await getActiveEventId())
  const pingData = { action: 'deleted', pollId }
  await Promise.all([
    broadcastPing(targetEventId, 'polls', pingData),
    broadcastPing(targetEventId, 'polls_staff', pingData)
  ])
  return true
}

export function subscribePolls(eventId, onUpdate, { forStaff = false } = {}) {
  const keyBase = eventId || 'default'

  const handlePublicPing = (payload = {}) => {
    // Silme ve taslağa çekme işlemleri 0 DB sorgusuyla anında istemcide işlenir
    if (payload?.action === 'deleted') {
      onUpdate(payload)
      return
    }
    // Canlıya alma / kapatma / sonuçları açıklama değişikliği hızlı, tekilleştirilmiş (coalesced) güncellenir
    if (payload?.action === 'state') {
      withJitter(() => onUpdate(payload), 80, 320, `polls-state:${keyBase}`)
      return
    }
    // Yoğun oy dalgalarında 300 cihazı tek bir birleştirilmiş yenilemede toplar
    withJitter(() => onUpdate(payload), 600, 1600, `polls-vote:${keyBase}`)
  }

  const unsubPublic = onRealtimeTopic(eventId, 'polls', handlePublicPing)
  if (!forStaff) return unsubPublic

  const unsubStaff = onRealtimeTopic(eventId, 'polls_staff', (payload = {}) => {
    withJitter(() => onUpdate(payload), 220, 650, `polls-staff:${keyBase}`)
  })

  return () => {
    unsubPublic()
    unsubStaff()
  }
}
