import { createClient } from '@supabase/supabase-js'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const rawAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim()

export const activeEventSlug = (import.meta.env.VITE_EVENT_SLUG || 'medab-2026').trim()

function isValidHttpUrl(value) {
  if (!value) return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export const isSupabaseConfigured =
  isValidHttpUrl(rawUrl) &&
  rawAnonKey.length > 20 &&
  !rawUrl.includes('your-project-ref') &&
  !rawAnonKey.includes('your-anon-public-key')

export const supabase = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'medab-companion-auth'
      },
      realtime: {
        params: {
          eventsPerSecond: 4
        }
      }
    })
  : null

let cachedEventId = null

export const DEFAULT_ENABLED_MODULES = [
  'yaka-karti',
  'program',
  'anket',
  'soru-cevap',
  'destek',
  'nabiz'
]

export const DEFAULT_PULSE_CONFIG = {
  show_certificate_card: true,
  certificate_enabled: false,
  feedback_enabled: true,
  profile_qr_enabled: true,
  allow_guest_interactions: false,
  auto_schedule: true,
  schedule_offset_min: 0,
  require_checkin: true,
  require_meal: false,
  min_session_ratings: 0,
  min_custom_responses: 0
}

export async function resolveActiveEvent() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      id: 'demo-event-medab-2026',
      slug: activeEventSlug,
      title: 'MedAB 2026 Tıp & Bilim Sempozyumu',
      starts_at: '2026-12-20T09:00:00+03:00',
      venue: 'İMÜ Güney Yerleşke Konferans Salonu',
      is_active: true,
      enabled_modules: [...DEFAULT_ENABLED_MODULES],
      pulse_config: { ...DEFAULT_PULSE_CONFIG }
    }
  }

  const { data, error } = await supabase
    .from('events')
    .select('id, slug, title, starts_at, venue, is_active, enabled_modules, pulse_config')
    .eq('slug', activeEventSlug)
    .eq('is_active', true)
    .maybeSingle()

  if (error) throw error

  if (data) {
    cachedEventId = data.id
    return data
  }

  // Fallback: ilk aktif etkinliği getir
  const { data: fallback, error: fallbackError } = await supabase
    .from('events')
    .select('id, slug, title, starts_at, venue, is_active, enabled_modules, pulse_config')
    .eq('is_active', true)
    .order('starts_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (fallbackError) throw fallbackError
  if (fallback) {
    cachedEventId = fallback.id
    return fallback
  }

  return null
}

export async function getActiveEventId() {
  if (cachedEventId) return cachedEventId
  const event = await resolveActiveEvent()
  return event ? event.id : 'demo-event-medab-2026'
}
