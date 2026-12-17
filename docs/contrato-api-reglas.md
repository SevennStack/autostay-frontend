# Contrato propuesto: reglas de operación

Pantalla **Reglas** (Administrador). Muestra y edita los valores de `system_configuration` que el
enunciado exige mantener fuera del código. Servicio en `src/api/settings.js`; mientras no exista
el endpoint, `SETTINGS_CONNECTED = false` y se muestran los valores sembrados.

| Clave | Sembrada en | Valor | Regla |
|---|---|---|---|
| `pricing_grace_period_minutes` | V16 | 10 | RN-02 tolerancia |
| `pricing_overtime_interval_minutes` | V16 | 15 | RN-02 fracción |
| `reservation_deposit_percentage` | V16 | 30 | RN-04 anticipo |
| `reservation_no_show_grace_period_minutes` | V16 | 20 | RN-04 inasistencia |
| `monthly_visit_discount_min_visits` | V13 | 5 | RN-07 visita |
| `monthly_visit_discount_percentage` | V13 | 10 | RN-07 descuento |
| `shift_alert_minutes` | V18 | 15 | Alerta del tablero |

## `GET /api/admin/settings`

Solo Administrador. `[ { "key": "pricing_grace_period_minutes", "value": 10 } ]` (valor numérico).

## `PUT /api/admin/settings`

Solo las claves que cambian:

```json
{ "pricing_grace_period_minutes": 10, "reservation_deposit_percentage": 30 }
```

Valida en el servidor: enteros; porcentajes de 0 a 100; minutos de fracción, inasistencia y alerta
mayores que 0; visita mínima desde 1. Responde la lista completa actualizada.
400 `invalid_setting_value` si algo no cumple; 400 `unknown_setting` con una clave que no existe.

Los valores aplican a operaciones nuevas: una estancia ya registrada conserva su tarifa histórica.
El cambio queda en la bitácora si `system_configuration` se agrega a los triggers de V15.
