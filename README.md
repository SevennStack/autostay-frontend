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

## Estructura

```text
src/
├── api/            cliente HTTP (axios) y llamadas por recurso
├── composables/    lógica reutilizable (actividad de la sesión)
├── config/         roles y pantallas por rol
├── layouts/        barra superior con el menú del rol
├── router/         rutas y guardas de navegación
├── stores/         estado global con Pinia
├── styles/         variables de color y estilos base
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
