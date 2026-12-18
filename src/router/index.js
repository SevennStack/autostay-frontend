import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { ALL_ROLES } from '@/config/roles'
import { SCREENS, homeFor } from '@/config/navigation'
import AppLayout from '@/layouts/AppLayout.vue'

const PlaceholderView = () => import('@/views/PlaceholderView.vue')

// Pantallas ya construidas; las demás muestran el aviso de pendiente
const VIEWS = {
  habitaciones: () => import('@/views/RoomsBoardView.vue'),
  'entradas-salidas': () => import('@/views/StaysView.vue'),
  reservas: () => import('@/views/ReservationsView.vue'),
  pedidos: () => import('@/views/OrdersView.vue'),
  caja: () => import('@/views/CashView.vue'),
  cobros: () => import('@/views/ChargesView.vue'),
  'supervision-limpieza': () => import('@/views/SupervisionView.vue'),
  reportes: () => import('@/views/ReportsView.vue'),
  bitacora: () => import('@/views/AuditLogView.vue'),
  limpieza: () => import('@/views/HousekeepingView.vue'),
  fallas: () => import('@/views/FaultReportView.vue'),
  'admin-sucursales': () => import('@/views/admin/RoomsAdminView.vue'),
  'admin-usuarios': () => import('@/views/admin/UsersAdminView.vue'),
  'admin-turnos': () => import('@/views/admin/ShiftsAdminView.vue'),
  'admin-productos': () => import('@/views/admin/ProductsAdminView.vue'),
  'admin-inventario': () => import('@/views/admin/InventoryAdminView.vue'),
  'admin-reglas': () => import('@/views/admin/RulesAdminView.vue'),
}

const screenRoutes = SCREENS.map(({ path, name, title, roles }) => ({
  path,
  name,
  component: VIEWS[name] ?? PlaceholderView,
  meta: { title, roles },
}))

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { public: true } },
    {
      path: '/',
      component: AppLayout,
      children: [
        { path: '', name: 'inicio', component: PlaceholderView },
        ...screenRoutes,
        {
          path: 'cuenta/contrasena',
          name: 'cambiar-contrasena',
          component: () => import('@/views/ChangePasswordView.vue'),
          meta: { title: 'Cambiar contraseña', roles: ALL_ROLES },
        },
        {
          path: 'sin-acceso',
          name: 'sin-acceso',
          component: () => import('@/views/ForbiddenView.vue'),
          meta: { title: 'Sin acceso' },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'no-encontrado',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { public: true },
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  if (auth.isLoggedIn && !auth.user) {
    try {
      await auth.loadUser()
    } catch {
      auth.clear()
    }
  }

  if (to.meta.public) {
    return to.name === 'login' && auth.user ? homeFor(auth.role) : true
  }

  if (!auth.user) {
    return { name: 'login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
  }

  if (to.name === 'inicio') return homeFor(auth.role)

  // Solo es comodidad visual: el control real lo hace el backend con 403
  if (to.meta.roles && !to.meta.roles.includes(auth.role)) {
    return { name: 'sin-acceso' }
  }

  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · AutoStay` : 'AutoStay'
})

export default router
