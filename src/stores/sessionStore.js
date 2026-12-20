import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { isSupabaseConfigured } from '@/services/supabaseClient'
import { fetchRegistrationByToken } from '@/services/qrService'
import {
  getStaffSession,
  signInStaff,
  signOutStaff,
  requestStaffPasswordReset,
  updateStaffPassword,
  onAuthStateChange
} from '@/services/authService'

const TOKEN_KEY = 'medab_attendee_token_v1'
const VOTER_KEY = 'medab_voter_token_v1'
const REG_CACHE_KEY = 'medab_registration_cache_v1'

function getOrCreateVoterToken() {
  try {
    let existing = localStorage.getItem(VOTER_KEY)
    if (!existing) {
      existing = `voter-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      localStorage.setItem(VOTER_KEY, existing)
    }
    return existing
  } catch {
    return `voter-ephemeral-${Date.now()}`
  }
}

function loadCachedRegistration() {
  try {
    const raw = localStorage.getItem(REG_CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export const useSessionStore = defineStore('session', () => {
  // Katılımcı durumu (asla otomatik test kodu seçili gelmez; kullanıcı elle veya ?token= ile girer)
  const attendeeToken = ref(
    (typeof localStorage !== 'undefined' && localStorage.getItem(TOKEN_KEY)) || ''
  )
  const voterToken = ref(getOrCreateVoterToken())
  const registration = ref(loadCachedRegistration())
  const loadingRegistration = ref(false)

  // Görevli (Staff) Auth durumu — STRICTLY role === 'staff'
  const staffUser = ref(null)
  const staffProfile = ref(null)
  const role = ref('attendee')
  const isPasswordRecovery = ref(
    typeof window !== 'undefined' && window.location.hash.includes('type=recovery')
  )
  const authChecked = ref(false)
  const authLoading = ref(false)
  const supabaseReady = ref(isSupabaseConfigured)

  let unsubAuth = null

  const isStaff = computed(() => role.value === 'staff' && Boolean(staffUser.value))
  const isAttendeeVerified = computed(() => Boolean(registration.value?.checkin_token))
  const effectiveVoterToken = computed(
    () => registration.value?.checkin_token || attendeeToken.value || voterToken.value
  )

  function persistRegistration(reg) {
    try {
      if (reg) {
        localStorage.setItem(REG_CACHE_KEY, JSON.stringify(reg))
      } else {
        localStorage.removeItem(REG_CACHE_KEY)
      }
    } catch {
      // ignore
    }
  }

  async function bindAttendeeToken(token) {
    const clean = String(token || '').trim().toUpperCase()
    if (!clean) {
      throw new Error('Lütfen geçerli bir katılımcı QR kodu girin.')
    }

    loadingRegistration.value = true
    try {
      const reg = await fetchRegistrationByToken(clean)
      if (!reg) {
        throw new Error('Bu kod ile eşleşen bir katılımcı kaydı bulunamadı.')
      }
      attendeeToken.value = reg.checkin_token || clean
      registration.value = reg
      localStorage.setItem(TOKEN_KEY, attendeeToken.value)
      persistRegistration(reg)
      return reg
    } finally {
      loadingRegistration.value = false
    }
  }

  async function refreshRegistration() {
    if (!attendeeToken.value) return null
    loadingRegistration.value = true
    try {
      const reg = await fetchRegistrationByToken(attendeeToken.value)
      if (reg) {
        registration.value = reg
        persistRegistration(reg)
      }
      return reg
    } catch {
      // Çevrimdışıysa önbellekteki yaka kartını koru
      return registration.value
    } finally {
      loadingRegistration.value = false
    }
  }

  function clearAttendeeSession() {
    attendeeToken.value = ''
    registration.value = null
    try {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(REG_CACHE_KEY)
    } catch {
      // ignore
    }
  }

  // Staff QR onay ping'i geldiğinde ek veritabanı sorgusu yapmadan katılımcı kartını anında günceller
  function applyLiveRegistrationPatch(patch) {
    if (!patch || !registration.value) return null
    const matchesCheckin =
      patch.checkin_token && registration.value.checkin_token === patch.checkin_token
    const matchesMeal =
      patch.meal_token && registration.value.meal_token === patch.meal_token
    if (!matchesCheckin && !matchesMeal) return null

    const next = {
      ...registration.value,
      checked_in_at: patch.checked_in_at ?? registration.value.checked_in_at,
      meal_claimed_at: patch.meal_claimed_at ?? registration.value.meal_claimed_at
    }
    registration.value = next
    persistRegistration(next)
    return patch.kind || 'updated'
  }

  async function initStaffAuth() {
    if (authChecked.value) return isStaff.value
    authLoading.value = true
    try {
      const session = await getStaffSession()
      staffUser.value = session.isStaff ? session.user : null
      staffProfile.value = session.isStaff ? session.profile : null
      role.value = session.isStaff ? 'staff' : 'attendee'
      authChecked.value = true

      if (!unsubAuth && isSupabaseConfigured) {
        unsubAuth = onAuthStateChange((next) => {
          staffUser.value = next.isStaff ? next.user : null
          staffProfile.value = next.isStaff ? next.profile : null
          role.value = next.isStaff ? 'staff' : 'attendee'
          if (next.isRecovery) {
            isPasswordRecovery.value = true
          }
        })
      }
      return isStaff.value
    } catch {
      staffUser.value = null
      staffProfile.value = null
      role.value = 'attendee'
      authChecked.value = true
      return false
    } finally {
      authLoading.value = false
    }
  }

  async function loginStaff(email, password) {
    authLoading.value = true
    try {
      const res = await signInStaff(email, password)
      staffUser.value = res.user
      staffProfile.value = res.profile
      role.value = 'staff'
      authChecked.value = true
      return res
    } finally {
      authLoading.value = false
    }
  }

  async function logoutStaff() {
    authLoading.value = true
    try {
      await signOutStaff()
    } finally {
      staffUser.value = null
      staffProfile.value = null
      role.value = 'attendee'
      isPasswordRecovery.value = false
      authLoading.value = false
    }
  }

  async function sendPasswordReset(email) {
    authLoading.value = true
    try {
      return await requestStaffPasswordReset(email)
    } finally {
      authLoading.value = false
    }
  }

  async function completePasswordRecovery(newPassword) {
    authLoading.value = true
    try {
      const res = await updateStaffPassword(newPassword)
      staffUser.value = res.isStaff ? res.user : null
      staffProfile.value = res.isStaff ? res.profile : null
      role.value = res.isStaff ? 'staff' : 'attendee'
      isPasswordRecovery.value = false
      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname)
      }
      return res
    } finally {
      authLoading.value = false
    }
  }

  return {
    attendeeToken,
    voterToken,
    effectiveVoterToken,
    registration,
    loadingRegistration,
    staffUser,
    staffProfile,
    role,
    isStaff,
    isAttendeeVerified,
    isPasswordRecovery,
    authChecked,
    authLoading,
    supabaseReady,
    bindAttendeeToken,
    refreshRegistration,
    applyLiveRegistrationPatch,
    clearAttendeeSession,
    initStaffAuth,
    loginStaff,
    logoutStaff,
    sendPasswordReset,
    completePasswordRecovery
  }
})
