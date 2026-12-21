import { createRouter, createWebHistory } from 'vue-router'
import AttendeeShell from '@/modules/attendee/AttendeeShell.vue'
import { useSessionStore } from '@/stores/sessionStore'

const routes = [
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
    component: () => import('@/modules/staff/StaffShell.vue'),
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

// /staff rotasında ana ekrana eklendiğinde doğrudan /staff (?entry=staff) açılması için manifest'i dinamik değiştir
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
  // Ana ekrana eklenen MedAB Staff kısayolu (start_url: ./?entry=staff) doğrudan /staff açar
  if (to.path === '/' && to.query?.entry === 'staff') {
    return { path: '/staff', replace: true }
  }

  const isStaffRoute = Boolean(to.meta?.requiresStaff)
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
