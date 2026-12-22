import { supabase, isSupabaseConfigured } from './supabaseClient'
import { getStaffPasswordResetRedirectUrl } from '@/config/domains'
import { normalizeAttendeeIdentifier } from './qrService'

const STAFF_PROFILE_CACHE_KEY = 'medab_staff_profile_cache_v1'
const STAFF_PHONE_DOMAIN = 'staff.imumedab.com'

export function resolveStaffLoginEmail(rawIdentifier) {
  const trimmed = String(rawIdentifier || '').trim()
  if (!trimmed) return ''
  if (trimmed.includes('@')) return trimmed.toLowerCase()
  const norm = normalizeAttendeeIdentifier(trimmed)
  if (!norm) return ''
  return `${norm.toLowerCase()}@${STAFF_PHONE_DOMAIN}`
}

function loadCachedStaffProfile(userId) {
  if (!userId || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(STAFF_PROFILE_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && parsed.user_id === userId && parsed.role === 'staff') {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

function saveCachedStaffProfile(profile) {
  if (typeof localStorage === 'undefined') return
  try {
    if (profile) {
      localStorage.setItem(STAFF_PROFILE_CACHE_KEY, JSON.stringify(profile))
    } else {
      localStorage.removeItem(STAFF_PROFILE_CACHE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

async function verifyStaffRole(user) {
  if (!user) return { isStaff: false, profile: null }

  const jwtRole = user.app_metadata?.role || user.role

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('staff_profiles')
        .select('user_id, full_name, role, can_manage_menus')
        .eq('user_id', user.id)
        .eq('role', 'staff')
        .maybeSingle()

      if (!error && data) {
        const normalized = {
          ...data,
          can_manage_menus: Boolean(data.can_manage_menus)
        }
        saveCachedStaffProfile(normalized)
        return { isStaff: true, profile: normalized }
      }

      // Geçici ağ / çevrimdışı hatasında görevliyi oturumdan düşürme; doğrulanmış yerel önbelleği koru
      if (error) {
        const cached = loadCachedStaffProfile(user.id)
        if (cached) {
          return { isStaff: true, profile: cached }
        }
      }
    } catch {
      const cached = loadCachedStaffProfile(user.id)
      if (cached) {
        return { isStaff: true, profile: cached }
      }
    }
  }

  if (jwtRole === 'staff') {
    const cached = loadCachedStaffProfile(user.id)
    const fallback = cached || {
      user_id: user.id,
      full_name: user.user_metadata?.full_name || user.email || 'MedAB Görevlisi',
      role: 'staff',
      can_manage_menus: false
    }
    saveCachedStaffProfile(fallback)
    return { isStaff: true, profile: fallback }
  }

  return { isStaff: false, profile: null }
}

export async function getStaffSession() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      authenticated: false,
      isStaff: false,
      user: null,
      profile: null,
      configured: false
    }
  }

  const { data, error } = await supabase.auth.getSession()
  if (error) throw error

  const user = data?.session?.user || null
  if (!user) {
    return {
      authenticated: false,
      isStaff: false,
      user: null,
      profile: null,
      configured: true
    }
  }

  const { isStaff, profile } = await verifyStaffRole(user)
  return {
    authenticated: true,
    isStaff,
    user,
    profile,
    configured: true
  }
}

// Mobil tarayıcı arka plandan döndüğünde Supabase sessiz token yenilemesini canlı tutar
export async function keepStaffSessionAlive() {
  if (!isSupabaseConfigured || !supabase) return null
  try {
    supabase.auth.startAutoRefresh()
    const { data } = await supabase.auth.getSession()
    const user = data?.session?.user || null
    if (!user) return null
    return await verifyStaffRole(user)
  } catch {
    return null
  }
}

export async function signInStaff(identifier, password) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase bağlantısı yapılandırılmadı. Görevli girişi için VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ortam değişkenlerini tanımlayın.'
    )
  }

  const loginEmail = resolveStaffLoginEmail(identifier)
  if (!loginEmail || !password) {
    throw new Error('Telefon numarası ve şifre alanları zorunludur.')
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: loginEmail,
    password
  })

  if (error) {
    throw new Error('Giriş başarısız. Telefon numaranızı veya şifrenizi kontrol edin.')
  }

  const user = data?.user
  const { isStaff, profile } = await verifyStaffRole(user)

  if (!isStaff) {
    saveCachedStaffProfile(null)
    await supabase.auth.signOut()
    throw new Error('Bu hesabın görevli (staff) yetkisi bulunmuyor.')
  }

  supabase.auth.startAutoRefresh()

  return {
    authenticated: true,
    isStaff: true,
    user,
    profile
  }
}

export async function signOutStaff() {
  saveCachedStaffProfile(null)
  if (!isSupabaseConfigured || !supabase) return
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function requestStaffPasswordReset(email) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmadı.')
  }
  const cleanEmail = String(email || '').trim()
  if (!cleanEmail) {
    throw new Error('Şifre sıfırlama bağlantısı için e-posta adresinizi yazın.')
  }
  const redirectTo = getStaffPasswordResetRedirectUrl()
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo
  })
  if (error) throw new Error(error.message || 'Şifre sıfırlama e-postası gönderilemedi.')
  return true
}

export async function updateStaffPassword(newPassword) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase bağlantısı yapılandırılmadı.')
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Yeni şifre en az 6 karakter olmalıdır.')
  }
  const { data, error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) throw new Error(error.message || 'Şifre güncellenemedi.')
  const user = data?.user || null
  const { isStaff, profile } = await verifyStaffRole(user)
  return { authenticated: Boolean(user), isStaff, user, profile }
}

export function onAuthStateChange(callback) {
  if (!isSupabaseConfigured || !supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
    const user = session?.user || null
    const isRecovery = event === 'PASSWORD_RECOVERY'

    if (event === 'SIGNED_OUT') {
      saveCachedStaffProfile(null)
      callback({
        event,
        authenticated: false,
        isStaff: false,
        user: null,
        profile: null,
        isRecovery: false
      })
      return
    }

    if (!user) {
      // Geçici boş durumlarda yalnızca gerçekten oturum yoksa düşür
      callback({
        event,
        authenticated: false,
        isStaff: false,
        user: null,
        profile: null,
        isRecovery: false
      })
      return
    }

    const { isStaff, profile } = await verifyStaffRole(user)
    callback({ event, authenticated: true, isStaff, user, profile, isRecovery })
  })
  return () => data?.subscription?.unsubscribe()
}
