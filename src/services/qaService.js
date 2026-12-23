import { supabase, isSupabaseConfigured, getActiveEventId } from './supabaseClient'
import { readDemoState, writeDemoState } from './demoData'
import { broadcastPing, onRealtimeTopic, withJitter } from './realtimeBus'

let lastQaVotePingAt = 0

export async function fetchQuestions(eventId, { includeAll = false } = {}) {
  const targetEventId = eventId || (await getActiveEventId())

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    return state.qaMessages
      .filter((q) => includeAll || q.status === 'approved' || q.status === 'answered')
      .map((q) => ({
        ...q,
        sender_name: q.sender_name || q.author_label || 'Anonim',
        is_anonymous:
          typeof q.is_anonymous === 'boolean' ? q.is_anonymous : q.author_label === 'Anonim'
      }))
  }

  // Görevli moderasyonu: gerçek gönderen adını ve anonim bilgisini yalnızca staff RPC'sinden çeker
  if (includeAll) {
    const { data, error } = await supabase.rpc('get_staff_qa_messages', {
      p_event_id: targetEventId
    })
    if (error) throw error
    return data || []
  }

  // Katılımcı ekranı: yalnızca genel author_label ('Anonim' veya açık isim) okunur
  const { data, error } = await supabase
    .from('qa_messages')
    .select('id, event_id, body, author_label, vote_count, status, created_at')
    .eq('event_id', targetEventId)
    .in('status', ['approved', 'answered'])
    .order('vote_count', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function fetchMyQuestions(eventId, senderToken) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanToken = String(senderToken || '').trim()
  if (!cleanToken) return []

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const upper = cleanToken.toUpperCase()
    return (state.qaMessages || [])
      .filter((q) => String(q.sender_token || '').trim().toUpperCase() === upper)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }

  const { data, error } = await supabase.rpc('get_my_qa_messages', {
    p_event_id: targetEventId,
    p_sender_token: cleanToken
  })

  if (error) throw error
  return data || []
}

export async function deleteMyQuestion(messageId, senderToken) {
  const cleanToken = String(senderToken || '').trim()
  if (!cleanToken) {
    throw new Error('Oturum doğrulanamadı.')
  }

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const upper = cleanToken.toUpperCase()
    const target = (state.qaMessages || []).find((q) => q.id === messageId)
    if (!target || String(target.sender_token || '').trim().toUpperCase() !== upper) {
      return { ok: false, message: 'Bu soruyu silme yetkiniz bulunmuyor.' }
    }
    state.qaMessages = state.qaMessages.filter((q) => q.id !== messageId)
    writeDemoState(state, 'qa')
    const pingData = { action: 'deleted', messageId }
    await Promise.all([
      broadcastPing(state.event.id, 'qa', pingData),
      broadcastPing(state.event.id, 'qa_staff', pingData)
    ])
    return { ok: true, message: 'Sorunuz silindi.' }
  }

  const { data, error } = await supabase.rpc('delete_my_qa_message', {
    p_message_id: messageId,
    p_sender_token: cleanToken
  })

  if (error) throw error
  if (data?.ok) {
    const evId = data.event_id || (await getActiveEventId())
    const pingData = { action: 'deleted', messageId }
    await Promise.all([
      broadcastPing(evId, 'qa', pingData),
      broadcastPing(evId, 'qa_staff', pingData)
    ])
  }
  return data
}

export async function submitQuestion(
  eventId,
  { body, authorLabel, isAnonymous, senderToken = '', senderName = '' }
) {
  const targetEventId = eventId || (await getActiveEventId())
  const cleanBody = String(body || '').trim()
  if (cleanBody.length < 3) {
    throw new Error('Sorunuz en az 3 karakter olmalıdır.')
  }
  const anonFlag =
    typeof isAnonymous === 'boolean' ? isAnonymous : String(authorLabel || '').trim() === 'Anonim'
  const realSender = String(senderName || '').trim() || (!anonFlag ? String(authorLabel || '').trim() : '') || 'Katılımcı'
  const cleanAuthor = anonFlag ? 'Anonim' : realSender

  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const created = {
      id: `qa-${Date.now()}`,
      event_id: targetEventId,
      body: cleanBody,
      author_label: cleanAuthor,
      sender_name: realSender,
      sender_token: String(senderToken || '').trim().toUpperCase(),
      is_anonymous: anonFlag,
      vote_count: 0,
      status: 'approved', // Yerel önizlemede anında görünür; canlı Supabase'de moderasyon için 'pending'
      created_at: new Date().toISOString()
    }
    state.qaMessages.unshift(created)
    writeDemoState(state, 'qa')
    await broadcastPing(targetEventId, 'qa')
    return created
  }

  const { data, error } = await supabase.rpc('submit_qa_question', {
    p_event_id: targetEventId,
    p_body: cleanBody,
    p_is_anonymous: anonFlag,
    p_sender_token: String(senderToken || '').trim().toUpperCase() || null,
    p_sender_name: realSender
  })

  if (error) throw error
  await broadcastPing(targetEventId, 'qa_staff')
  return (
    data || {
      id: `pending-${Date.now()}`,
      event_id: targetEventId,
      body: cleanBody,
      author_label: cleanAuthor,
      vote_count: 0,
      status: 'pending',
      created_at: new Date().toISOString()
    }
  )
}

export async function upvoteQuestion(messageId, voterToken) {
  if (!isSupabaseConfigured || !supabase) {
    const state = readDemoState()
    const msg = state.qaMessages.find((m) => m.id === messageId)
    if (!msg) {
      return { ok: false, status: 'not_found', message: 'Soru bulunamadı.' }
    }
    const key = `${messageId}:${voterToken}`
    if (state.qaVotes[key]) {
      delete state.qaVotes[key]
      msg.vote_count = Math.max(0, (Number(msg.vote_count) || 0) - 1)
      writeDemoState(state, 'qa')
      await broadcastPing(state.event.id, 'qa', {
        action: 'vote',
        messageId,
        vote_count: msg.vote_count
      })
      return { ok: true, status: 'removed', message: 'Oyunuz geri alındı.', message_row: msg }
    }
    msg.vote_count = (Number(msg.vote_count) || 0) + 1
    state.qaVotes[key] = true
    writeDemoState(state, 'qa')
    await broadcastPing(state.event.id, 'qa', {
      action: 'vote',
      messageId,
      vote_count: msg.vote_count
    })
    return { ok: true, status: 'upvoted', message: 'Oy eklendi.', message_row: msg }
  }

  const { data, error } = await supabase.rpc('upvote_qa_message', {
    p_message_id: messageId,
    p_voter_token: voterToken
  })

  if (error) throw error
  if (data?.ok) {
    const now = Date.now()
    if (now - lastQaVotePingAt > 800) {
      lastQaVotePingAt = now
      const eventId = data?.message_row?.event_id || (await getActiveEventId())
      await broadcastPing(eventId, 'qa', {
        action: 'vote',
        messageId,
        vote_count: data?.message_row?.vote_count
      })
    }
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
    const pingData = { action: 'moderated', messageId, status }
    await Promise.all([
      broadcastPing(state.event.id, 'qa', pingData),
      broadcastPing(state.event.id, 'qa_staff', pingData)
    ])
    return msg
  }

  const { data, error } = await supabase
    .from('qa_messages')
    .update({ status })
    .eq('id', messageId)
    .select()
    .single()

  if (error) throw error
  const targetEventId = data?.event_id || (await getActiveEventId())
  const pingData = { action: 'moderated', messageId: data.id, status: data.status }
  await Promise.all([
    broadcastPing(targetEventId, 'qa', pingData),
    broadcastPing(targetEventId, 'qa_staff', pingData)
  ])
  return data
}

export function subscribeQuestions(eventId, onUpdate, { forStaff = false } = {}) {
  const keyBase = eventId || 'default'

  const handlePublicPing = (payload = {}) => {
    // Silme ve oy güncellemesi istemcide 0 DB sorgusuyla anında uygulanır
    if (payload?.action === 'deleted' || (payload?.action === 'vote' && typeof payload?.vote_count === 'number')) {
      onUpdate(payload)
      return
    }
    if (payload?.action === 'moderated') {
      withJitter(() => onUpdate(payload), 80, 340, `qa-mod:${keyBase}`)
      return
    }
    withJitter(() => onUpdate(payload), 350, 1000, `qa:${keyBase}`)
  }

  const unsubPublic = onRealtimeTopic(eventId, 'qa', handlePublicPing)
  if (!forStaff) return unsubPublic

  const unsubStaff = onRealtimeTopic(eventId, 'qa_staff', (payload = {}) => {
    withJitter(() => onUpdate(payload), 180, 480, `qa_staff:${keyBase}`)
  })
  return () => {
    unsubPublic()
    unsubStaff()
  }
}
