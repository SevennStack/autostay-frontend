# Contrato: administración de sucursales

> **Estado:** implementado en el backend (`develop`, PR #41) con estas diferencias respecto a
> la propuesta, que el frontend ya respeta:
>
> - No hay `active`: la sucursal se **elimina** con `DELETE /api/admin/branches/{id}` y el
>   backend responde 409 `branch_in_use` si tiene habitaciones, usuarios u otros registros.
> - La respuesta es `{ id, name, address, phone }`, sin conteos. El frontend cuenta las
>   habitaciones activas con `GET /api/admin/rooms?branchId=…&active=true&size=1`.
> - El nombre es único y distingue mayúsculas; el teléfono admite hasta 20 caracteres.
>
> Lo que sigue es la propuesta original, como referencia.

Endpoints que necesita la pestaña **Sucursales** de "Sucursales y habitaciones"
(issue #4 HU-01-01, rol Administrador). El frontend ya los consume en `src/api/branches.js`;
mientras no existan, `BRANCHES_CONNECTED = false` y se usan datos simulados.

Sigue las convenciones de `docs/backend-conventions.md` del backend: listas paginadas,
errores `{ "code": "..." }` y rutas `/api/admin/**` restringidas a Administrador.

## Cambio en la base de datos

La tabla `branch` no tiene estado. Se propone una migración nueva:

```sql
ALTER TABLE branch ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
```

`GET /api/branches` (el catálogo que ya existe) debería devolver solo las activas.

## Objeto `AdminBranch`

```json
{
  "id": 1,
  "name": "Sucursal Central",
  "address": "Zona 1, Quetzaltenango",
  "phone": "77000000",
  "active": true,
  "roomCount": 10,
  "activeRoomCount": 9
}
```

`roomCount` y `activeRoomCount` se calculan con una consulta (`COUNT` sobre `room`).

## Endpoints

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `GET /api/admin/branches?q&active&page&size&sort&direction` | — | Página de `AdminBranch` | 400 `invalid_request` |
| `GET /api/admin/branches/{id}` | — | `AdminBranch` | 404 `branch_not_found` |
| `POST /api/admin/branches` | `{ name, address, phone }` | 201, `AdminBranch` activa | 409 `branch_name_taken`, 400 `invalid_request` |
| `PUT /api/admin/branches/{id}` | `{ name, address, phone }` | 200, `AdminBranch` | 404 `branch_not_found`, 409 `branch_name_taken` |
| `PATCH /api/admin/branches/{id}/active` | `{ active: true \| false }` | 200, `AdminBranch` | 409 `branch_in_use` |

Detalles:

- **Listado:** `q` busca en el nombre sin distinguir mayúsculas; `active` omitido = todas;
  orden por `name` (también `id`); `size` máximo 100.
- **Validación:** `name` obligatorio, hasta 100 caracteres y único sin distinguir mayúsculas
  (ya hay `UNIQUE` en `branch.name`); `address` obligatoria, hasta 200; `phone` de 8 a 20
  caracteres con dígitos, `+`, `-` o espacios.
- **Desactivar:** no borra nada. Se rechaza con `branch_in_use` si tiene habitaciones
  `OCCUPIED` o `RESERVED` (y, cuando exista caja, si tiene una caja abierta). Una sucursal
  inactiva no aparece en el tablero ni en los selectores, y no se le asigna personal nuevo.
- **Auditoría:** crear, editar y cambiar el estado deberían quedar en la bitácora.
