// MedAB Companion — Staff Arka Plan Web Push Dinleyicisi (iOS 16.4+ PWA & Android Chrome)
// vite-plugin-pwa tarafından üretilen sw.js içinden importScripts('push-sw.js') ile yüklenir.

function resolveStaffTargetUrl(scopeUrl) {
  try {
    const parsed = new URL(scopeUrl)
    if (parsed.hostname.toLowerCase().startsWith('staff.')) {
      return parsed.href
    }
  } catch {
    // ignore
  }
  return new URL('staff', scopeUrl).href
}

self.addEventListener('push', (event) => {
  let payload = {
    id: `ping-${Date.now()}`,
    title: 'MedAB Staff',
    body: 'Yeni görevli çağrısı',
    urgency: 'normal'
  }

  if (event.data) {
    try {
      const parsed = event.data.json()
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed }
      }
    } catch {
      const text = event.data.text()
      if (text) payload.body = text
    }
  }

  const scopeUrl = self.registration?.scope || self.location.origin + '/'
  // Android & iOS sistem bildirimleri SVG değil raster PNG ikon gerektirir
  const iconUrl = new URL('icon-192.png', scopeUrl).href
  const staffUrl = resolveStaffTargetUrl(scopeUrl)
  const isUrgent = payload.urgency === 'urgent'

  const notifyPromise = self.registration.showNotification(payload.title || 'MedAB Staff', {
    body: payload.body || '',
    tag: payload.id || 'medab-staff-ping',
    renotify: true,
    silent: false,
    icon: iconUrl,
    badge: iconUrl,
    timestamp: Date.now(),
    vibrate: isUrgent ? [240, 80, 240, 80, 300] : [160, 70, 160],
    requireInteraction: isUrgent,
    data: {
      url: staffUrl,
      id: payload.id || ''
    }
  })

  // Açık veya arka planda bekleyen staff sekmelerini de senkronize et
  const syncClientsPromise = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clients) => {
      for (const client of clients) {
        try {
          client.postMessage({ type: 'STAFF_PUSH_RECEIVED', payload })
        } catch {
          // ignore
        }
      }
    })
    .catch(() => {})

  event.waitUntil(Promise.all([notifyPromise, syncClientsPromise]))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const scopeUrl = self.registration?.scope || self.location.origin + '/'
  const fallbackUrl = resolveStaffTargetUrl(scopeUrl)
  let targetUrl = fallbackUrl
  const candidate = event.notification.data?.url
  if (typeof candidate === 'string' && candidate) {
    try {
      const resolved = new URL(candidate, scopeUrl)
      if (resolved.origin === self.location.origin) {
        targetUrl = resolved.href
      }
    } catch {
      targetUrl = fallbackUrl
    }
  }
  const pingId = event.notification.data?.id || ''
  const isStaffHost = self.location.hostname.toLowerCase().startsWith('staff.')

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        const matchesStaff = isStaffHost || (client.url && client.url.includes('/staff'))
        if (matchesStaff && 'focus' in client) {
          client.postMessage({ type: 'STAFF_PING_NOTIFICATION_CLICK', id: pingId })
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
      return undefined
    })
  )
})
