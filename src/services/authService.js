import { supabase, isSupabaseConfigured } from './supabaseClient'

async function verifyStaffRole(user) {
  if (!user) return { isStaff: false, profile: null }

  const jwtRole = user.app_metadata?.role || user.role
  if (jwtRole === 'staff') {
    return {
      isStaff: true,
      profile: {
        user_id: user.id,
        full_name: user.user_metadata?.full_name || user.email || 'MedAB Görevlisi',
        role: 'staff'
      }
    }
  }

  if (!supabase) return { isStaff: false, profile: null }

  const { data, error } = await supabase
    .from('staff_profiles')
    .select('user_id, full_name, role')
    .eq('user_id', user.id)
    .eq('role', 'staff')
    .maybeSingle()

  if (error || !data) {
    return { isStaff: false, profile: null }
  }

  return { isStaff: true, profile: data }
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

export async function signInStaff(email, password) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase bağlantısı yapılandırılmadı. Görevli girişi için VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY ortam değişkenlerini tanımlayın.'
    )
  }

  const cleanEmail = String(email || '').trim()
  if (!cleanEmail || !password) {
    throw new Error('E-posta ve şifre alanları zorunludur.')
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password
  })

  if (error) {
    throw new Error('Giriş başarısız. E-posta veya şifrenizi kontrol edin.')
  }

  const user = data?.user
  const { isStaff, profile } = await verifyStaffRole(user)

  if (!isStaff) {
    await supabase.auth.signOut()
    throw new Error('Bu hesabın görevli (staff) yetkisi bulunmuyor.')
  }

  return {
    authenticated: true,
    isStaff: true,
    user,
    profile
  }
}

export async function signOutStaff() {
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
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}${base}staff` : undefined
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
    if (!user) {
      callback({ authenticated: false, isStaff: false, user: null, profile: null, isRecovery: false })
      return
    }
    const { isStaff, profile } = await verifyStaffRole(user)
    callback({ authenticated: true, isStaff, user, profile, isRecovery })
  })
  return () => data?.subscription?.unsubscribe()
}
