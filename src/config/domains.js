// ============================================================================
// MedAB Companion — Dual-Domain Altyapısı
// comp.imumedab.com  -> Katılımcı Uygulaması
// staff.imumedab.com -> Görevli Konsolu
// Yerel geliştirme (localhost) ve GitHub Pages alt yolunda (/ & /staff) aynı şekilde çalışır.
// ============================================================================

export const COMP_ORIGIN = (
  import.meta.env.VITE_COMP_ORIGIN || 'https://comp.imumedab.com'
).replace(/\/+$/, '')

export const STAFF_ORIGIN = (
  import.meta.env.VITE_STAFF_ORIGIN || 'https://staff.imumedab.com'
).replace(/\/+$/, '')

function safeHostname(urlStr) {
  try {
    return new URL(urlStr).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export const COMP_HOST = safeHostname(COMP_ORIGIN)
export const STAFF_HOST = safeHostname(STAFF_ORIGIN)

export function getCurrentHostname() {
  if (typeof window === 'undefined') return ''
  return (window.location.hostname || '').toLowerCase()
}

export function isStaffHost(hostname = getCurrentHostname()) {
  if (!hostname) return false
  return hostname === STAFF_HOST || hostname.startsWith('staff.')
}

export function isCompHost(hostname = getCurrentHostname()) {
  if (!hostname) return false
  return hostname === COMP_HOST || hostname.startsWith('comp.')
}

export function isDualDomainDeployment(hostname = getCurrentHostname()) {
  return isStaffHost(hostname) || isCompHost(hostname)
}

// Görevli ekranına geçiş: comp.imumedab.com üzerinde ise doğrudan staff.imumedab.com açar
export function navigateToStaff(router) {
  if (typeof window !== 'undefined' && isCompHost()) {
    window.location.assign(`${STAFF_ORIGIN}/`)
    return
  }
  if (typeof window !== 'undefined' && isStaffHost()) {
    router?.push('/')
    return
  }
  router?.push('/staff')
}

// Katılımcı ekranına geçiş: staff.imumedab.com üzerinde ise doğrudan comp.imumedab.com açar
export function navigateToAttendee(router) {
  if (typeof window !== 'undefined' && isStaffHost()) {
    window.location.assign(`${COMP_ORIGIN}/`)
    return
  }
  router?.push('/')
}

// Şifre sıfırlama e-postası dönüş adresi (domain yapısına uyumlu)
export function getStaffPasswordResetRedirectUrl() {
  if (typeof window === 'undefined') {
    return `${STAFF_ORIGIN}/`
  }
  if (isStaffHost() || isCompHost()) {
    return `${STAFF_ORIGIN}/`
  }
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/')
  return `${window.location.origin}${base}staff`
}
