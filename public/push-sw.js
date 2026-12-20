// MedAB Companion — Staff Arka Plan Web Push Dinleyicisi
// vite-plugin-pwa tarafından üretilen sw.js içinden importScripts('push-sw.js') ile yüklenir.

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
  const iconUrl = new URL('favicon.svg', scopeUrl).href
  const staffUrl = new URL('staff', scopeUrl).href
  const isUrgent = payload.urgency === 'urgent'

  event.waitUntil(
    self.registration.showNotification(payload.title || 'MedAB Staff', {
      body: payload.body || '',
      tag: payload.id || 'medab-staff-ping',
      renotify: true,
      icon: iconUrl,
      badge: iconUrl,
      vibrate: isUrgent ? [180, 60, 180, 60, 220] : [100, 50, 100],
      requireInteraction: isUrgent,
      data: {
        url: staffUrl,
        id: payload.id || ''
      }
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const scopeUrl = self.registration?.scope || self.location.origin + '/'
  const targetUrl = event.notification.data?.url || new URL('staff', scopeUrl).href
  const pingId = event.notification.data?.id || ''

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url && client.url.includes('/staff') && 'focus' in client) {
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
