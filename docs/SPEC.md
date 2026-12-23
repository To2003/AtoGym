# Sistema de turnos para gimnasio: especificación v1

## 1. Objetivo
Que los alumnos reserven, cambien y cancelen clases solos, y que la dueña gestione todo desde `/admin`.

**Entra en v1:** registro y login, turno fijo semanal, reservas sueltas, créditos, lista de espera, varias actividades, asistencia, avisos por email, panel admin y los extras del punto 14.

**No entra en v1:** pagos online, rutinas y progreso de pesos (v2), WhatsApp, varias sedes, cuentas de profesores, app nativa.

## 2. Stack
| Pieza | Elección | Por qué |
|---|---|---|
| Front | Vite + React + TypeScript + Tailwind (SPA, mobile-first) | No hace falta servidor propio |
| Datos y login | Supabase (Postgres, Auth, RLS) | Las reglas viven en la base |
| Reglas | Funciones SQL (RPC) | Un solo lugar, atómico, sin carreras |
| Tareas programadas | `pg_cron` | Genera clases y envía avisos |
| Emails | Edge Function + Brevo por SMTP/API | Plan gratis |
| Hosting | Cloudflare (sitio estático) | Vercel Hobby prohíbe uso comercial |

Condiciones de producción:
- El mail integrado de Supabase permite 2 envíos por hora: hay que configurar SMTP propio antes de abrir el registro, y subir el límite de Auth.
- Para que los mails lleguen bien conviene un dominio propio (lo compra la clienta).
- El plan gratis de Supabase pausa proyectos sin actividad por una semana y no ofrece backups descargables: programar un `pg_dump` semanal cifrado.

## 3. Modelo mental (lo que evita lógica de más)
1. **Horario** = plantilla semanal ("Funcional, lunes 18:00, cupo 12").
2. **Clase** = una fecha concreta generada desde un horario.
3. **Turno fijo** = "este alumno va a este horario". Solo sirve para **crear reservas**.
4. **Reserva** = alumno + clase. Cupo, créditos, lista de espera y asistencia operan **solo sobre reservas**. Fijas y sueltas se comportan igual.
5. El saldo de créditos **se calcula**, no se guarda ni se resetea.
6. "Cambiar" es una sola operación atómica: si el destino falla, no pasa nada.

## 4. Roles y habilitación
- **Alumno** y **Admin**. El primer admin se asigna por SQL.
- El alumno se registra solo y queda **pendiente**: ve la agenda pero no reserva.
- Paga por fuera y la admin toca **Registrar pago**, que define `habilitado_hasta` (por defecto fin de mes, editable).
- Puede reservar clases con fecha hasta `habilitado_hasta + dias_gracia` (10). La gracia evita que pierda su lugar fijo por pagar el día 5.
- Vencida la gracia: se **borran** sus reservas futuras (así se regeneran si vuelve).
- A los 30 días del vencimiento: se dan de baja sus turnos fijos.
- Cada alumno tiene un **plan** obligatorio al estar habilitado. Semana = lunes a domingo.

| Plan | Clases por semana | Créditos por mes |
|---|---|---|
| 1 | 1 | 2 |
| 2 | 2 | 3 |
| 3 | 3 | 4 |

No hay pase libre. El plan se guarda como un número (1, 2 o 3): no hace falta tabla de planes ni precios, porque se paga por fuera.

**Cambio de plan** (lo hace la admin, aplica en el momento):
- Si sube: ya puede reservar o fijar las clases extra.
- Si baja y tiene más turnos fijos que el plan nuevo: la admin elige cuáles quitar antes de guardar. Esas clases futuras se borran sin costo.
- Las reservas sueltas ya hechas se mantienen.

## 5. Créditos y cambios
Valores iniciales, todos editables en `/admin`. Los créditos por mes dependen del plan (tabla del punto 4).

| Anticipación respecto del inicio de la clase | Costo |
|---|---|
| 48 h o más | 0 |
| De 24 a menos de 48 h | 1 |
| De 2 a menos de 24 h | 2 |
| Menos de 2 h | No se puede cambiar |

Se mide en horas y no en días de calendario: cancelar a las 23:59 una clase de las 7:00 no debe contar como "el día anterior".

**Qué compran los créditos:** recuperar la clase.
- **Cancelar** (siempre permitido antes del inicio):
  - Costo 0: la clase se libera y puede reservar otra.
  - Con costo y saldo suficiente: se descuenta y puede reservar otra.
  - Sin saldo, o a menos de 2 h: no se descuenta nada, pero la clase **sigue contando** en su semana (la pierde).
- **Cambiar** (A por B): mismo costo según la distancia a A. Exige saldo suficiente, B con lugar y B dentro del límite semanal.
- **Cancelación gratis y sin perder la clase** si: la canceló el gimnasio, el gimnasio modificó el horario después de la reserva, o la reserva vino de la lista de espera.
- Volver a anotarse en la misma clase reactiva la reserva. No devuelve créditos.
- El saldo del mes es `créditos del plan actual + suma de movimientos del mes` (mínimo 0, por si bajó de plan), según la fecha en que se hace la acción. No se acumulan. Nunca es negativo.

**La recuperación es dentro de la misma semana:** el límite del plan es semanal y las clases no usadas no se acumulan. Cambiar a otra semana solo se puede si en esa semana queda lugar dentro del plan.

## 6. Turnos fijos
- El alumno elige hasta tantos horarios como clases tenga su plan (puede fijar menos y reservar el resto suelto).
- Un horario no admite más turnos fijos que su cupo.
- Al crearlo se reservan las clases ya generadas con lugar; se le informa qué fechas quedaron afuera.
- **Cambiar de turno fijo no cuesta créditos:** afecta solo las clases a 48 h o más. Las más cercanas quedan como están y se manejan una por una.
- Cancelar una fecha puntual no toca el turno fijo. El generador **nunca** recrea una reserva que ya existe, en cualquier estado.

## 7. Lista de espera
- Solo se entra si la clase está llena. Salir es gratis.
- Si se libera un lugar a **12 h o más**: entra automáticamente el primero que esté habilitado y dentro de su límite semanal; recibe email.
- A menos de 12 h: no se asigna solo. Se avisa a la lista y reserva el primero que entra.
- Si la clase arranca, la lista se descarta.

## 8. Datos
Horas guardadas como `timestamptz`; todo cálculo de día, semana y mes usa `America/Argentina/Buenos_Aires`.

| Tabla | Campos principales |
|---|---|
| `perfiles` | id (auth), nombre, apellido, teléfono, rol, activo, habilitado_hasta, plan (1, 2 o 3), apto_vence |
| `avisos` | título, texto, visible_hasta, autor |
| `actividades` | nombre, color, activa |
| `horarios` | actividad, dia_semana, hora, duración, cupo, profe (texto), activo |
| `clases` | horario (null si es única), fecha_origen, actividad, inicio, fin, cupo, profe, cancelada, modificada_en |
| `turnos_fijos` | alumno, horario, desde, hasta |
| `reservas` | clase, alumno, estado (`reservada`/`cancelada`), ocupa_semana, origen (`fija`/`suelta`/`espera`/`admin`), asistencia (null/`presente`/`ausente`), creada_en, cancelada_en |
| `lista_espera` | clase, alumno, creada_en |
| `movimientos_credito` | alumno, mes, delta, motivo, reserva, autor |
| `dias_cerrados` | fecha, motivo |
| `configuracion` | una sola fila con todos los valores editables |
| `notificaciones` | destinatario, tipo, datos, enviada_en, intentos |
| `auditoria` | autor, acción, detalle, fecha |

Restricciones: `unique(clase, alumno)` en reservas y en lista de espera; `unique(horario, fecha_origen)` en clases.

Límite semanal = cantidad de reservas con `ocupa_semana = true` en la semana de la clase.

## 9. Operaciones (RPC)
Alumno: `reservar`, `cancelar`, `cambiar`, `cotizar_cambio`, `unirse_espera`, `salir_espera`, `guardar_turnos_fijos`.

Admin: `registrar_pago`, `admin_reservar`, `admin_mover`, `cancelar_clase`, `editar_clase`, `guardar_horario`, `cerrar_dias`, `ajustar_creditos`, `marcar_asistencia`, `baja_alumno`.

Sistema: `generar_clases` (diaria e idempotente, 4 semanas hacia adelante), `aplicar_vencimientos`, `procesar_espera`, `enviar_notificaciones` (cada 5 min).

Reglas de implementación:
- Toda operación que toca cupo bloquea la fila de la clase (`FOR UPDATE`). `cambiar` bloquea ambas en orden de id.
- `cotizar_cambio`, `cancelar` y `cambiar` usan **la misma** función de costo. El front no calcula costos.
- El cliente no tiene INSERT/UPDATE/DELETE directo sobre reservas, créditos ni roles.
- Funciones `security definer` con `search_path` fijo y chequeo de `auth.uid()` y rol.
- Errores con código estable: `SIN_CUPO`, `NO_HABILITADO`, `LIMITE_SEMANAL`, `SIN_CREDITOS`, `FUERA_DE_PLAZO`, `CLASE_CANCELADA`, `YA_RESERVADA`.

## 10. Casos borde decididos
| Caso | Qué pasa |
|---|---|
| Dos personas piden el último lugar | Entra una, la otra recibe `SIN_CUPO` |
| La admin baja el cupo por debajo de los anotados | No se saca a nadie; no entran nuevos |
| Cambia la hora de un horario | Se actualizan las clases futuras no editadas a mano, se avisa, cancelar es gratis |
| Se desactiva un horario | Se cancelan sus clases futuras y terminan los turnos fijos |
| Feriado o cierre | `dias_cerrados`: se cancelan las clases y no se generan nuevas activas |
| La admin mueve a un alumno | Sin costo; puede superar el cupo con confirmación |
| Baja de un alumno | Baja lógica: se liberan reservas futuras, queda el historial |
| Alumno ausente sin cancelar | Se marca `ausente`; la clase ya contó en su semana |
| Falla el envío de un email | La reserva vale igual; se reintenta hasta 3 veces |

## 11. Pantallas
**Alumno** (móvil primero)
- `/` próximas clases, créditos del mes, estado de cuota
- `/agenda` semana por día y actividad, con lugares libres (sin nombres de otros)
- `/fijos` mis horarios semanales
- `/historial` clases y movimientos de créditos
- `/perfil`

**Admin**
- `/admin` clases de hoy, asistencia, pagos vencidos o por vencer
- `/admin/agenda` ver, editar, cancelar o crear clases; anotar y mover gente
- `/admin/horarios` y `/admin/actividades`
- `/admin/alumnos` buscar, ficha, registrar pago, créditos, plan semanal
- `/admin/config` valores, días cerrados, exportar CSV

Textos en español rioplatense informal ("Reservá", "Te quedan 3 créditos"). Antes de confirmar un cambio se muestra siempre el costo.

## 12. Privacidad y v2
Guardar solo lo necesario (nombre, email, teléfono). Del apto médico se guarda **solo la fecha de vencimiento**, sin documento ni diagnóstico. Si más adelante se suma nutrición, esos datos son de salud: van aparte y con consentimiento. Cada alumno ve únicamente lo suyo (RLS).

v2: rutinas cargadas por alumno o admin, con series, repeticiones y peso por clase. **No crear tablas ni pantallas de esto ahora**: se apoyará en `perfiles` y `reservas`.

## 13. A confirmar con la clienta (hay un valor puesto para no frenar)
1. ¿Una clase cancelada se puede recuperar la semana siguiente? (Supuesto: no.)
2. ¿Le cierran 2, 3 y 4 créditos según el plan, y los tramos 48/24/2 h?
3. ¿Se pueden tomar dos clases el mismo día? (Supuesto: sí.)
4. ¿10 días de gracia para pagar?
5. ¿Nombre, logo, colores y dominio?

## 14. Extras de v1
| Extra | Cómo funciona |
|---|---|
| WhatsApp en un toque | Botón en `/admin` que abre `wa.me` con el mensaje ya escrito (cuota vencida, aviso). Lo envía ella; sin API ni automatización |
| Instalable en el celu | PWA: manifest, ícono y pantalla de inicio. Sin modo offline ni notificaciones push |
| Cartelera | La admin publica avisos con fecha de fin; se ven en `/` |
| Apto médico | La admin carga `apto_vence`; avisa a ella y al alumno 30 días antes. No bloquea reservas |
| "Este mes entrenaste N veces" | Cuenta asistencias `presente` del mes |
| Ocupación por horario | En `/admin`, promedio de anotados sobre cupo en las últimas 4 semanas |

Afuera: puntos, rankings, chat, feed social, pagos online, push.

## 15. Diseño y movimiento
**Objetivo:** que se sienta como la app de su gimnasio, no como un formulario. Reservar en 3 toques como máximo.

- **Identidad:** logo, colores y fotos reales del lugar. Sin fotos de stock.
- **Créditos:** discos de pesas en una barra; al gastar uno, el disco sale.
- **Semana:** tira de días deslizable.
- **Clases:** tarjetas con color por actividad y lugares que se van llenando. El color nunca es el único indicador: siempre va el número o el texto.
- **Estados:** vacíos, cargando y error diseñados, con texto que diga qué hacer.
- **Panel admin:** sobrio y rápido; las animaciones son para el alumno.

**Animaciones** (librería `motion`):

| Momento | Movimiento |
|---|---|
| Reserva confirmada | La tarjeta se marca y ocupa un lugar |
| Cancelación o cambio | La tarjeta se suelta; sale el disco si cuesta créditos |
| Entrar o salir de lista de espera | La posición aparece o se va |
| Cambiar de día | Transición corta entre listas |

Reglas: entre 150 y 300 ms, solo `transform` y `opacity`, interrumpibles, nunca demoran la acción y se reducen con `prefers-reduced-motion`. La confirmación se anima cuando el servidor responde bien, no antes.
