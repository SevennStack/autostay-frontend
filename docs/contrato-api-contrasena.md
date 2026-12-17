# Contrato propuesto: cambio de contraseña propio

Lo que necesita la pantalla **Cambiar contraseña**, disponible para cualquier rol desde el
nombre de usuario en la barra superior. Hoy solo el administrador puede cambiar contraseñas
(`PUT /api/admin/users/{id}`). El frontend ya lo consume en `src/api/auth.js`; mientras no
exista, `PASSWORD_CONNECTED = false` y se simula la respuesta.

## `POST /api/auth/password`

Cualquier usuario autenticado, sobre su propia cuenta.

```json
{ "currentPassword": "…", "newPassword": "…" }
```

Respuesta **204** sin cuerpo. Guarda la nueva contraseña con hash y sal, igual que al crear la
cuenta, y revoca las demás sesiones del usuario (la actual puede seguir activa).

| Estado | `code` | Cuándo |
|---|---|---|
| 400 | `invalid_current_password` | La contraseña actual no coincide (cuenta como intento fallido para el bloqueo de 5 intentos) |
| 400 | `password_too_short` | Menos de 8 caracteres |
| 400 | `password_unchanged` | La nueva es igual a la actual |
| 401 | `unauthorized` | Token ausente o vencido |
