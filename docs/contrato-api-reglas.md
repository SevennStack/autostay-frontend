# Contrato: configuración

Pantalla **Configuración** (Administrador). Lista, edita, crea y desactiva las reglas de `system_configuration`
que el enunciado exige mantener fuera del código. Servicio en `src/api/settings.js`, conectado al backend
(`SETTINGS_CONNECTED = true`). Con `VITE_USE_MOCKS=true` se usan datos simulados.

La pantalla se dibuja solo con lo que devuelve la API: grupo, nombre, unidad, rango y descripción de cada
regla. No hay textos de reglas fijos en el frontend.

## Reglas del sistema y reglas propias

Hay siete reglas que el sistema lee por su clave en cotización, check-out, reservas y tablero
(`system: true`). Se pueden editar (valor, nombre y descripción), pero no se desactivan ni cambian su grupo,
unidad ni rango.

| Clave | Sembrada en | Valor | Rango | Regla |
|---|---|---|---|---|
| `pricing_grace_period_minutes` | V16 | 10 | 1 a 60 | RN-02 tolerancia |
| `pricing_overtime_interval_minutes` | V16 | 15 | 1 a 60 | RN-02 fracción |
| `reservation_deposit_percentage` | V16 | 30 | 0 a 100 | RN-04 anticipo |
| `reservation_no_show_grace_period_minutes` | V16 | 20 | 1 a 240 | RN-04 inasistencia |
| `monthly_visit_discount_min_visits` | V13 | 5 | 1 a 100 | RN-07 visita |
| `monthly_visit_discount_percentage` | V13 | 10 | 0 a 100 | RN-07 descuento |
| `shift_alert_minutes` | V18 | 15 | 1 a 120 | Alerta del tablero |

La tolerancia no admite 0: la cotización y el check-out la leen como un entero positivo.

Las reglas propias (`system: false`) las crea el Administrador. Se guardan, se listan y se editan, pero
**ningún cálculo del sistema las lee** hasta que se programe su uso. No se borran: se desactivan y se pueden
reactivar.

## `GET /api/admin/settings`

Solo Administrador. Todas las reglas, activas e inactivas, en el orden de la pantalla.

```json
[ { "key": "pricing_grace_period_minutes", "value": 10,
    "description": "Minutos después del fin del turno en los que todavía no se cobra tiempo extra.",
    "name": "Tolerancia al vencer el turno", "group": "Tiempo extra", "unit": "min",
    "min": 1, "max": 60, "reference": "RN-02", "active": true, "system": true } ]
```

`description` y `reference` pueden ser `null`. La etiqueta de un grupo (RN-02…) es la `reference` de la primera
regla del grupo que tenga una.

## `PUT /api/admin/settings` (valores)

Solo las claves que cambian, con números, solo reglas activas:

```json
{ "pricing_grace_period_minutes": 12, "reservation_deposit_percentage": 40 }
```

Responde 200 con la lista completa actualizada. Valida todo antes de guardar: si un valor no cumple no se
guarda ninguno.

| Código | Cuándo |
|---|---|
| 400 `invalid_setting_value` | Valor `null`, no entero (`10.5`) o fuera del rango de su regla. |
| 400 `unknown_setting` | La clave no existe o la regla está desactivada. |
| 400 `invalid_request` | Cuerpo vacío (`{}`), ausente, que no es un objeto JSON, o con un valor que no es número. |

## `POST /api/admin/settings` (regla nueva)

```json
{ "key": "salida_tardia_minutos", "name": "Salida tardía", "description": "Minutos sin cobro.",
  "group": "Tiempo extra", "unit": "min", "min": 0, "max": 60, "value": 15 }
```

Responde 201 con la regla creada. La clave usa minúsculas, números y guion bajo, empieza con letra y tiene de
3 a 100 caracteres; no se puede cambiar después. `name` hasta 100, `group` hasta 60, `unit` hasta 20 y
`description` (opcional) hasta 255 caracteres. `min` y `max` son enteros de 0 a 1 000 000 y `value` debe
estar entre ambos.

| Código | Cuándo |
|---|---|
| 400 `invalid_request` | Falta un campo, clave mal formada, texto vacío o demasiado largo, cuerpo mal formado. |
| 400 `invalid_setting_range` | `min` o `max` no son enteros, salen de 0 a 1 000 000 o `min` es mayor que `max`. |
| 400 `invalid_setting_value` | `value` no es entero o queda fuera de `min` y `max`. |
| 409 `setting_already_exists` | La clave ya existe, aunque esa regla esté desactivada. |

## `PUT /api/admin/settings/{key}` (editar una regla)

Reemplaza `{ name, description, group, unit, min, max }`; el valor no cambia (se guarda con el `PUT` de valores).
Responde 200 con la regla. Si cambia el rango, el valor actual debe seguir dentro.

| Código | Cuándo |
|---|---|
| 400 `invalid_request` / `invalid_setting_range` | Igual que al crear. |
| 400 `invalid_setting_value` | El valor actual quedaría fuera del nuevo rango. |
| 404 `setting_not_found` | La clave no existe. |
| 409 `setting_protected` | En una regla del sistema se intentó cambiar `group`, `unit`, `min` o `max`. |

## `PATCH /api/admin/settings/{key}/active` (desactivar y reactivar)

```json
{ "active": false }
```

Responde 200 con la regla. 404 `setting_not_found`; 409 `setting_protected` al desactivar una regla del
sistema. Una regla desactivada sigue en la lista (con `active: false`) y no acepta valores.

## Notas

- 401 / 403 en todas las rutas: sin sesión / el usuario no es Administrador.
- Los valores nuevos de las reglas del sistema se usan desde que se guardan, en cada cálculo que se haga
  después: cotización, check-out, anticipo de reservas, espera por inasistencia, descuento y aviso del tablero.
  La tarifa de una estancia ya registrada no cambia, pero la tolerancia y la fracción se aplican al calcular su salida.
- Cada alta, edición, cambio de valor y desactivación queda en la bitácora (`audit_log`) con el usuario y los
  valores anterior y nuevo. Guardar el mismo valor no deja registro.
