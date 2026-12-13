// Los nombres de rol vienen del backend en inglés (enum Role)
export const ROLE_LABELS = {
  ADMINISTRATOR: 'Administración',
  MANAGER: 'Gerencia',
  RECEPTIONIST: 'Recepción',
  HOUSEKEEPER: 'Limpieza',
  KITCHEN: 'Cocina',
}

export const ALL_ROLES = Object.keys(ROLE_LABELS)

export function roleLabel(role) {
  return ROLE_LABELS[role] ?? role
}
