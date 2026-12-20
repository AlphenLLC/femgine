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
    meta: { title: 'MedAB Görevli Konsolu', requiresStaff: true }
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

router.beforeEach(async (to) => {
  if (to.meta?.title) {
    document.title = to.meta.title
  }

  if (to.meta?.requiresStaff) {
    const session = useSessionStore()
    await session.initStaffAuth()
  }

  return true
})

export default router
