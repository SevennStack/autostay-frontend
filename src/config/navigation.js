import { ROLES } from './roles'

const R = ROLES.RECEPTIONIST
const G = ROLES.MANAGER
const A = ROLES.ADMIN
const C = ROLES.HOUSEKEEPER
const K = ROLES.KITCHEN

// Pantallas por rol según la tabla del enunciado.
// El orden define el orden del menú; la primera de cada rol es su inicio.
export const SCREENS = [
  { path: 'habitaciones', name: 'habitaciones', title: 'Habitaciones', roles: [R, G] },
  { path: 'entradas-salidas', name: 'entradas-salidas', title: 'Entradas y salidas', roles: [R] },
  { path: 'reservas', name: 'reservas', title: 'Reservas', roles: [R] },
  { path: 'pedidos', name: 'pedidos', title: 'Pedidos', roles: [R, K] },
  { path: 'caja', name: 'caja', title: 'Caja', roles: [R, G] },
  { path: 'cobros', name: 'cobros', title: 'Cobros', roles: [R, G] },
  { path: 'supervision-limpieza', name: 'supervision-limpieza', title: 'Limpieza', roles: [G] },
  { path: 'reportes', name: 'reportes', title: 'Reportes', roles: [G] },
  { path: 'bitacora', name: 'bitacora', title: 'Bitácora', roles: [G] },
  { path: 'limpieza', name: 'limpieza', title: 'Mis tareas', roles: [C] },
  { path: 'fallas', name: 'fallas', title: 'Reportar falla', roles: [C] },
  { path: 'admin/sucursales', name: 'admin-sucursales', title: 'Sucursales y habitaciones', roles: [A] },
  { path: 'admin/usuarios', name: 'admin-usuarios', title: 'Usuarios', roles: [A] },
  { path: 'admin/turnos', name: 'admin-turnos', title: 'Turnos', roles: [A] },
  { path: 'admin/productos', name: 'admin-productos', title: 'Productos', roles: [A] },
  { path: 'admin/inventario', name: 'admin-inventario', title: 'Inventario', roles: [A] },
  { path: 'admin/reglas', name: 'admin-reglas', title: 'Configuración', roles: [A] },
]

export function menuFor(role) {
  return SCREENS.filter((screen) => screen.roles.includes(role))
}

export function homeFor(role) {
  const first = menuFor(role)[0]
  return first ? { name: first.name } : { name: 'sin-acceso' }
}
