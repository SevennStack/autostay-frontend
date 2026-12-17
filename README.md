# AutoStay Frontend

Aplicación web de AutoStay para recepción, gerencia, limpieza, cocina y administración.
Consume la API REST de [autostay-backend](https://github.com/SevennStack/autostay-backend).

## Tecnologías

| Tecnología | Uso |
|---|---|
| Vue 3 | Interfaz con componentes `<script setup>` |
| Vite | Servidor de desarrollo y compilación |
| Vue Router | Rutas y control de acceso por rol |
| Pinia | Estado de la sesión |
| Axios | Llamadas a la API |

## Requisitos

- Node.js 22.18 o superior
- Backend corriendo en `http://localhost:8080` (ver su README)

## Configuración

Copiar `.env.example` a `.env` si el backend no está en la URL por defecto:

```
VITE_API_URL=http://localhost:8080
```

El backend ya permite peticiones desde `http://localhost:5173` (CORS).

Con `VITE_USE_MOCKS=true` las pantallas cuyo endpoint todavía no existe usan datos
simulados. Los contratos que esperan del backend están en `docs/`.

## Ejecutar

```bash
npm install
npm run dev
```

La aplicación abre en `http://localhost:5173`. Usuario de prueba del backend: `admin` / `admin1234`.

Compilar para producción:

```bash
npm run build
```

## Pantallas y conexión con el backend

Cada servicio de `src/api/` tiene un interruptor `*_CONNECTED`. Mientras el endpoint no exista
queda en `false`: la pantalla funciona con datos simulados (`src/api/mocks/`) y muestra un
aviso. Cuando el backend lo publique, basta con cambiarlo a `true`. Los contratos que espera
cada pantalla están en `docs/`.

| Pantalla | Roles | Servicio | Estado | Contrato |
|---|---|---|---|---|
| Login y sesión | Todos | `auth.js` | Conectada | — |
| Cambiar contraseña | Todos | `auth.js` (`PASSWORD_CONNECTED`) | Simulada | `contrato-api-contrasena.md` |
| Habitaciones (tablero) | Recepcionista, Gerente | `rooms.js` | Conectada | `contrato-api-habitaciones.md` |
| Entrada | Recepcionista | `stays.js` | Conectada (turnos simulados: `SHIFTS_CONNECTED`) | `contrato-api-entradas.md` |
| Salida, cobro y comprobante | Recepcionista | `checkout.js` (`CHECKOUT_CONNECTED`) | Simulada | `contrato-api-salida-cobro.md` |
| Cobros (historial, reimpresión y anulación) | Recepcionista, Gerente | `charges.js` (`CHARGES_CONNECTED`) | Simulada (la anulación ya existe en el backend) | `contrato-api-cobros.md` |
| Caja | Recepcionista, Gerente | `cash.js` | Conectada (turnos y resumen simulados: `STAFF_SHIFTS_CONNECTED`, `CASH_SUMMARY_CONNECTED`) | `contrato-api-caja.md` |
| Reservas | Recepcionista | `reservations.js` (`RESERVATIONS_CONNECTED`) | Simulada | `contrato-api-reservas.md` |
| Pedidos y cocina | Recepcionista, Cocina | `orders.js` (`ORDERS_CONNECTED`) | Simulada | `contrato-api-pedidos.md` |
| Limpieza (supervisión) | Gerente | `housekeeping.js` (`HOUSEKEEPING_CONNECTED`) | Simulada | `contrato-api-limpieza.md` |
| Mis tareas y fallas | Camarera | `housekeeping.js` (`HOUSEKEEPING_CONNECTED`) | Simulada | `contrato-api-limpieza.md` |
| Reportes | Gerente | `reports.js` (`REPORTS_CONNECTED`) | Simulada | `contrato-api-reportes.md` |
| Bitácora | Gerente | `audit.js` (`AUDIT_CONNECTED`) | Simulada | `contrato-api-bitacora.md` |
| Sucursales, habitaciones y tarifas | Administrador | `admin.js`, `branches.js` | Conectada | `contrato-api-admin-habitaciones.md` |
| Usuarios | Administrador | `users.js` | Conectada | — |
| Productos | Administrador | `products.js` (`PRODUCTS_CONNECTED`) | Simulada | `contrato-api-pedidos.md` |
| Reglas de operación | Administrador | `settings.js` (`SETTINGS_CONNECTED`) | Simulada | `contrato-api-reglas.md` |
| Inventario | Administrador | `inventory.js` | Conectada (ajustes simulados: `ADJUSTMENTS_CONNECTED`) | `contrato-api-inventario.md` |

Los datos simulados de salida, caja, reservas, pedidos e inventario comparten estado
(`src/api/mocks/operation.js`): un pedido entregado aparece en el cobro, un cobro en efectivo
sube el esperado de la caja y una entrega en cocina descuenta inventario. Se reinician al
recargar la página.

## Estructura

```text
src/
├── api/            cliente HTTP (axios) y llamadas por recurso
├── components/     piezas de cada módulo (cobro, caja, pedidos, reportes…)
├── composables/    lógica reutilizable (actividad de la sesión)
├── config/         roles y pantallas por rol
├── layouts/        barra superior con el menú del rol
├── router/         rutas y guardas de navegación
├── stores/         estado global con Pinia
├── styles/         variables de color, estilos comunes e impresión
├── utils/          formato de dinero y tiempo, placa/código del cliente, CSV
└── views/          pantallas
```

## Sesión

- `POST /api/auth/login` devuelve un token que se envía en `Authorization: Bearer <token>`.
- El token se guarda en `sessionStorage`, así que se pierde al cerrar la pestaña.
- La sesión expira tras 30 minutos sin actividad. Mientras el usuario usa la aplicación
  se llama a `POST /api/auth/activity` como máximo una vez por minuto para renovarla.
- Si cualquier petición responde 401, se limpia la sesión y se vuelve al login.
- Cada rol solo ve las opciones de su menú. Esto es solo visual: el backend valida
  los permisos y responde 403 si el rol no tiene acceso.

## Librerías y licencias

| Librería | Licencia |
|---|---|
| vue | MIT |
| vue-router | MIT |
| pinia | MIT |
| axios | MIT |
| vite | MIT |
| @vitejs/plugin-vue | MIT |
| @fontsource/manrope | OFL-1.1 |
| Ícono de corazón (Material Icons) | Apache-2.0 |
