import { createRouter, createWebHistory } from 'vue-router'
import AttendeeShell from '@/modules/attendee/AttendeeShell.vue'
import { useSessionStore } from '@/stores/sessionStore'
import { isStaffHost, isCompHost, STAFF_ORIGIN } from '@/config/domains'

const StaffShellAsync = () => import('@/modules/staff/StaffShell.vue')
const runningOnStaffHost = isStaffHost()

const routes = runningOnStaffHost
  ? [
      // staff.imumedab.com: kök adres doğrudan Görevli Konsolu olarak açılır
      {
        path: '/',
        name: 'staff',
        component: StaffShellAsync,
        meta: { title: 'MedAB Staff', requiresStaff: true }
      },
      {
        path: '/staff',
        redirect: '/'
      },
      {
        path: '/:pathMatch(.*)*',
        redirect: '/'
      }
    ]
  : [
      // comp.imumedab.com, localhost ve GitHub Pages önizleme
      {
        path: '/',
        name: 'attendee',
        component: AttendeeShell,
        meta: { title: 'MedAB Companion' }
      },
      {
        path: '/staff',
        name: 'staff',
        // Ayrı lazy-loaded chunk: katılımcı bundle'ında hiçbir görevli kodu bulunmaz
        component: StaffShellAsync,
        meta: { title: 'MedAB Staff', requiresStaff: true }
      },
      {
        path: '/:pathMatch(.*)*',
        redirect: '/'
      }
    ]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

// Staff ekranında (staff.imumedab.com veya /staff) ana ekrana ekleme manifest'ini otomatik ayarla
function syncPwaManifest(isStaffRoute) {
  if (typeof document === 'undefined') return
  const base = import.meta.env.BASE_URL || '/'
  const manifestHref = isStaffRoute
    ? `${base}staff-manifest.webmanifest`
    : `${base}manifest.webmanifest`

  let manifestLink = document.querySelector('link[rel="manifest"]')
  if (!manifestLink) {
    manifestLink = document.createElement('link')
    manifestLink.rel = 'manifest'
    document.head.appendChild(manifestLink)
  }
  if (manifestLink.getAttribute('href') !== manifestHref) {
    manifestLink.setAttribute('href', manifestHref)
  }

  const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]')
  if (appleTitle) {
    appleTitle.setAttribute('content', isStaffRoute ? 'MedAB Staff' : 'MedAB')
  }
}

router.beforeEach(async (to) => {
  // comp.imumedab.com/staff veya ?entry=staff açılırsa doğrudan staff.imumedab.com'a aktar
  if (!runningOnStaffHost && isCompHost()) {
    if (to.path === '/staff' || to.query?.entry === 'staff') {
      const hash = typeof window !== 'undefined' ? window.location.hash || '' : ''
      window.location.replace(`${STAFF_ORIGIN}/${hash}`)
      return false
    }
  }

  // Tek domainli kurulumda (localhost / GitHub Pages) ?entry=staff doğrudan /staff açar
  if (!runningOnStaffHost && to.path === '/' && to.query?.entry === 'staff') {
    return { path: '/staff', replace: true }
  }

  // staff.imumedab.com/?entry=staff açıldığında temiz URL'ye geç
  if (runningOnStaffHost && to.query?.entry === 'staff') {
    return { path: '/', replace: true }
  }

  const isStaffRoute = runningOnStaffHost || Boolean(to.meta?.requiresStaff)
  syncPwaManifest(isStaffRoute)

  if (to.meta?.title) {
    document.title = to.meta.title
  }

  if (isStaffRoute) {
    const session = useSessionStore()
    await session.initStaffAuth()
  }

  return true
})

export default router
