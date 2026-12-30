# Ato: plan de implementación v1

> **Para quien ejecute:** tarea por tarea, con tests primero. Al cerrar cada hito: tests, demo, commit y **frenar hasta el OK**.

**Objetivo:** que los alumnos reserven, cambien y cancelen clases solos, y que la dueña gestione todo desde `/admin`.

**Arquitectura:** SPA estática que habla directo con Supabase. Las reglas viven en funciones SQL; el front las llama y muestra el resultado. `pg_cron` corre lo diario y dispara la Edge Function de emails.

**Stack:** Vite, React, TypeScript, Tailwind 4, React Router, `motion`, `supabase-js`, Supabase (Postgres 17, Auth, Edge Functions), Brevo, Cloudflare. Versiones fijas en el lockfile desde H0.

**Fuente de verdad:** [SPEC.md](SPEC.md) y [CASOS_DE_USO.md](CASOS_DE_USO.md). "Ato" es nombre provisorio.

---

## 1. Decisiones que necesitan tu OK

El spec no las define o se contradice. Cada una tiene un valor propuesto: con "dale" las tomo todas.

| # | Tema | Propuesta |
|---|---|---|
| 1 | **Cambiar el día de un horario.** Mover "lunes" a "martes" choca con `unique(horario, fecha_origen)` y duplicaría clases | Se editan hora, duración, cupo y profe. Para cambiar día o actividad: desactivar y crear otro. Desactivar es definitivo: sus clases canceladas no reviven |
| 2 | **`modificada_en` tendría dos usos incompatibles:** "editada a mano" (no pisar) y "cambió el horario" (cancelar gratis) | Agregar la columna `clases.editada_a_mano`. `modificada_en` cambia solo si cambia la hora; cambiar cupo o profe avisa, pero no hace gratis la cancelación |
| 3 | **Reserva exenta** (espera o clase modificada) a menos de 2 h | Cancelar es gratis y no pierde la clase. Cambiar sigue bloqueado: `FUERA_DE_PLAZO` |
| 4 | **¿La admin puede pasar el límite semanal** al anotar o mover? El spec solo habla del cupo | Sí, con la misma confirmación que el sobrecupo. Alumno no habilitado: nunca |
| 5 | **Baja de un alumno:** el spec no menciona sus turnos fijos | También terminan. Si se reactiva, los elige de nuevo |
| 6 | **Créditos gastados en una clase que después cancela el gimnasio** | No se devuelven solos; la admin puede ajustarlos con motivo |
| 7 | **Aviso de apto médico 30 días antes:** no figura entre los emails (S4) | Se ve en pantalla (alumno en `/`, admin en `/admin`), sin email |
| 8 | **"Confirmación de reserva manual"** | Email cuando el alumno reserva o cambia, o cuando la admin lo anota. No por las generadas de turnos fijos |
| 9 | **Hasta cuándo se reserva** | Hasta que la clase empieza |
| 10 | **Qué exporta el CSV** | Dos archivos: alumnos, y reservas con asistencia por rango de fechas |

Los supuestos del punto 13 del spec quedan como están y son datos de `configuracion`, salvo los puntos 1 y 3, que son reglas: **conviene confirmarlos con la clienta antes de H3**.

### Agregados técnicos (no son funciones nuevas)
- **RPC que faltan en la lista del punto 9 pero exigen los casos de uso:** `agenda` y `mi_resumen` (RLS impide contar reservas ajenas desde el front), `crear_clase` (D4), `admin_quitar` (D6), `reactivar_alumno` (D9), `cargar_apto` (D13), `admin_alumnos` (D1, D10), `ocupacion` (D14), `horarios_para_fijar` (A5: lugares fijos libres).
- **Códigos de error extra:** `NO_AUTORIZADO`, `DATOS_INVALIDOS`, `CLASE_CON_LUGAR` (espera en clase no llena), `SOBRAN_FIJOS` (baja de plan sin elegir), `COSTO_CAMBIO` (el costo cambió mientras se confirmaba; se muestra el nuevo).
- **Columnas extra:** `clases.editada_a_mano`; `notificaciones.creada_en`, `proximo_intento` y `error`.

## 2. Restricciones globales

- Nada que no esté en el spec. Sin tablas ni pantallas de v2.
- El front no calcula costos, cupos ni saldos.
- RLS en todas las tablas desde la primera migración. La `service_role` key nunca va al front ni al repo.
- Todo cambio de base es una migración creada con `supabase migration new`.
- Horas en `timestamptz`; día, semana (lunes a domingo) y mes en `America/Argentina/Buenos_Aires`, en la base **y en pantalla**, aunque el celular tenga otra zona.
- Español rioplatense informal, mobile-first. El color nunca es el único indicador.
- Animaciones de 150 a 300 ms, solo `transform` y `opacity`, interrumpibles, con `prefers-reduced-motion`, y recién cuando el servidor confirma.

**Seguridad de funciones**
- Las RPC están en `public`, `security definer`, `set search_path = ''`, y empiezan con el chequeo de `auth.uid()` y rol.
- Postgres deja ejecutar a `anon` toda función nueva (verificado en la imagen actual). La primera migración revoca ese permiso por defecto y cada RPC se otorga explícitamente a `authenticated`.
- Las auxiliares y las de sistema viven en el esquema `privado`, que la API no expone.

**Concurrencia**
- Orden de bloqueo: horario, luego clases por id, luego perfil. El perfil se bloquea porque, si no, dos reservas simultáneas en clases distintas podrían superar el límite semanal o gastar dos veces el mismo crédito.
- Ante un deadlock (`40P01`) el front reintenta una vez.

## 3. Foco de revisión

Lo que el spec no dice y es más probable que moleste a alguien. Cada línea tiene test en la tarea indicada.

1. **Doble toque en "Reservá" o "Cancelar":** queda una reserva y se cobra una vez (T3.2, T3.3).
2. **El costo sube entre verlo y confirmarlo** (48:00 a 47:59): no se cobra algo distinto de lo mostrado (T3.3).
3. **Celular en otra zona horaria:** la clase de las 18:00 se ve a las 18:00 (T5.2).
4. **Teléfonos escritos de cualquier forma** (`011 15-1234-5678`, `+54 9 11…`): el link de WhatsApp funciona, o el botón queda deshabilitado (T6.4).
5. **Nombre que empieza con `=` en el CSV:** Excel no lo ejecuta como fórmula (T6.5).

## 4. Archivos

```
supabase/config.jsonc        auth, límites, plantillas de email
supabase/migrations/         una migración por tarea
supabase/tests/*.test.sql    pgTAP: reglas de negocio y RLS
supabase/functions/enviar-notificaciones/
supabase/seed.sql            datos de desarrollo
tests/api/                   Vitest: API como usuario real y concurrencia
e2e/                         Playwright: recorridos principales
src/lib/                     supabase.ts, rpc.ts (llamadas y errores), fechas.ts, marca.ts
src/componentes/             piezas compartidas
src/alumno/  src/admin/      una carpeta por área, un archivo por pantalla
docs/                        SPEC, CASOS_DE_USO, PLAN, GUIA_ADMIN, OPERACION
```

**Cómo se prueba el tiempo:** toda función usa `privado.ahora()`, que devuelve `now()`. Los tests la reemplazan dentro de una transacción que se revierte, así los bordes de 48:00 y 47:59 son exactos. No hay forma de cambiar la hora desde la API.

---

## H0. Proyecto base

### T0.1 Esqueleto
- [x] Vite + React + TS + Tailwind, `src/lib/marca.ts` con el nombre "Ato", `.env.example` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
- [x] `supabase init`. Scripts: `dev`, `build`, `typecheck`, `test:db`, `test:api`, `test:e2e`, `test`.
- [x] `CLAUDE.md` corto: comandos, restricciones globales y orden de bloqueo.
- [x] Un test mínimo por suite para probar que las cuatro corren.

**Listo cuando:** `npm run build` y `npm test` pasan, y la página inicial llega a Supabase local.

## H1. Esquema, RLS, auth, perfiles y roles

### T1.1 Esquema completo
**Produce:** las 13 tablas del punto 8, `privado.ahora()`, `privado.es_admin()`, `privado.config()`.
- [x] Tests: las 13 tablas tienen RLS; se rechazan `plan = 4`, `cupo = 0`, `fin <= inicio`, reserva repetida `(clase, alumno)` y clase repetida `(horario, fecha_origen)`.
- [x] `configuracion` tiene una sola fila: `horas_gratis` 48, `horas_costo_1` 24, `horas_minimas` 2, `creditos_plan_1/2/3` 2/3/4, `dias_gracia` 10, `dias_baja_fijos` 30, `horas_espera_auto` 12, `semanas_generadas` 4, `dias_aviso_apto` 30.
- [x] Índices: `reservas(alumno)`, `clases(inicio)`, `movimientos_credito(alumno, mes)`, notificaciones pendientes.

### T1.2 Permisos
| Tabla | Alumno | Admin |
|---|---|---|
| `perfiles` | lee el suyo; edita solo nombre, apellido y teléfono | lee todos; edita nombre, apellido y teléfono. `apto_vence` va por RPC, porque los permisos por columna no distinguen alumno de admin |
| `reservas`, `lista_espera`, `movimientos_credito`, `turnos_fijos` | lee lo suyo | lee todo |
| `actividades`, `horarios`, `clases`, `dias_cerrados` | lee | lee; escribe directo solo `actividades` |
| `avisos` | lee los vigentes | lee y escribe |
| `configuracion` | sin acceso | lee y edita |
| `auditoria` | sin acceso | lee |
| `notificaciones` | sin acceso | sin acceso |

- [x] Tests con la API real, como alumno A contra B (**criterio 7**): leer, insertar, editar y borrar en cada tabla no devuelve ni cambia nada.
- [x] Tests: A no puede cambiarse `rol`, `plan`, `habilitado_hasta`, `activo` ni `apto_vence`; `anon` no lee nada ni ejecuta ninguna RPC; un alumno dado de baja no lee nada.
- [x] Test que recorre `pg_proc`: ninguna función de `public` es ejecutable por `anon`, y todas tienen `search_path` fijo. Protege también las migraciones futuras.

### T1.3 Registro y sesión (A1, A2)
**Produce:** trigger que crea el perfil al registrarse; rutas `/entrar`, `/registro`, `/recuperar`, `/nueva-clave`; guardas de sesión y de admin.
- [x] Tests: el perfil nace `alumno`, activo y sin plan, aunque la metadata del registro diga `rol: admin`.
- [x] E2E con la casilla local: registro, confirmación, entrada, recuperación de clave, email ya usado, enlace vencido con reenvío, cuenta dada de baja.
- [x] `docs/OPERACION.md`: SQL para asignar el primer admin.

## H2. Actividades, horarios y `generar_clases`

### T2.1 Generación (S1, criterio 5)
**Produce:** `privado.generar_clases(p_horario uuid default null) returns int`. En H4 se le suman las reservas fijas.
- [x] Tests: 4 semanas hacia adelante; las 18:00 son 18:00 de Buenos Aires; correr dos veces no agrega nada; una clase cancelada no revive; un día cerrado no genera clases activas; horario o actividad inactivos no generan; no crea clases de hoy que ya empezaron.
- [x] Cron diario a las 03:00 de Argentina.

### T2.2 Horarios (D2, D3)
**Produce:** `guardar_horario(p_id, p_actividad, p_dia_semana, p_hora, p_duracion, p_cupo, p_profe, p_activo) returns uuid`.
- [x] Tests al cambiar la hora: actualiza las clases futuras y respeta las editadas a mano, las pasadas y las que ya empezaron; marca `modificada_en`; encola un aviso por anotado.
- [x] Tests al desactivar: cancela las clases futuras, termina los turnos fijos y avisa.
- [x] Tests: bajar el cupo no saca a nadie; intentar cambiar día o actividad da `DATOS_INVALIDOS`; un alumno recibe `NO_AUTORIZADO`.
- [x] Una actividad con historial no se borra, se desactiva.

## H3. Reservas, cambios y créditos

Tests primero. Es el hito con más riesgo: ningún criterio queda sin su test.

### T3.1 Costo, saldo y límite
**Produce:**
- `privado.costo_cambio(p_reserva uuid) returns (costo int, en_plazo boolean, exenta boolean)`: la única función de costo.
- `privado.saldo(p_alumno uuid) returns int`
- `privado.semana_ocupada(p_alumno uuid, p_fecha date, p_excluir uuid) returns int`

- [x] Tests de costo (**criterio 2**):

| Anticipación | Costo | En plazo |
|---|---|---|
| 48:00 | 0 | sí |
| 47:59 | 1 | sí |
| 24:00 | 1 | sí |
| 23:59 | 2 | sí |
| 2:00 | 2 | sí |
| 1:59 | 0 | no |

- [x] Tests de saldo: planes 1/2/3 dan 2/3/4; el 1 del mes a las 00:00 vuelve al total sin proceso (**criterio 6**); el 31 a las 23:59 sigue siendo el mes viejo; bajar de plan nunca da negativo.
- [x] Tests de exención: origen `espera` y clase modificada después de reservar. Si cancela y se reanota a mano, deja de estar exento.

### T3.2 `reservar(p_clase uuid) returns uuid`
- [x] Tests por código: `SIN_CUPO`, `NO_HABILITADO` (pendiente, dado de baja, clase posterior a la gracia), `LIMITE_SEMANAL`, `CLASE_CANCELADA`, `YA_RESERVADA`, `FUERA_DE_PLAZO` (ya empezó).
- [x] Tests: el último día de gracia se puede y el siguiente no; cada plan rechaza la 2.ª, 3.ª o 4.ª (**criterio 8**); domingo y lunes son semanas distintas.
- [x] Tests de reanotarse: reactiva la misma fila, renueva `creada_en`, no devuelve créditos, y una clase perdida no se cuenta dos veces.
- [x] Concurrencia con dos conexiones: último lugar, 1 reserva y 1 `SIN_CUPO` (**criterio 1**); el mismo alumno en dos clases con un solo lugar semanal, entra una; doble toque, una reserva.

### T3.3 `cotizar_cambio(p_reserva uuid)` y `cancelar(p_reserva uuid, p_costo_visto int, p_pierde_visto boolean)`
**Produce:** `cotizar_cambio` devuelve `(costo, saldo, puede_cambiar, pierde_clase)`; la usan cancelar y cambiar.
- [x] Tests: gratis libera la semana; con saldo descuenta y libera; sin saldo o a menos de 2 h no descuenta, sigue contando y no permite otra esa semana (**criterio 3**); exenta es siempre gratis; con la clase empezada, `FUERA_DE_PLAZO`.
- [x] Tests: si el costo real no coincide con el visto, `COSTO_CAMBIO` y no cambia nada; cancelar dos veces cobra una; una reserva ajena da `NO_AUTORIZADO`.

### T3.4 `cambiar(p_reserva uuid, p_destino uuid, p_costo_visto int) returns uuid`
- [x] Tests: dentro de la misma semana libera su propio lugar antes de medir el límite; a otra semana exige lugar en el plan.
- [x] Tests de fallo: `SIN_CREDITOS`, `FUERA_DE_PLAZO`, `SIN_CUPO`, `LIMITE_SEMANAL`, `YA_RESERVADA`. Tras cada uno, reserva original, saldo y cupos quedan idénticos (**criterio 4**).
- [x] Concurrencia: dos cambios cruzados (A por B y B por A) terminan sin deadlock.

### T3.5 Lecturas
**Produce:** `agenda(p_desde date, p_hasta date, p_cambiando uuid)`, con clase, actividad, lugares libres, mi estado, mi posición en espera y `rechazo` (por qué no puedo reservarla), **sin datos de otros**; `mi_resumen()`, con saldo, total, plan, estado de cuota y entrenamientos del mes.
- [x] Tests: ningún campo identifica a otro alumno; un pendiente ve la agenda; "entrenaste N veces" cuenta solo `presente` del mes.

## H4. Turnos fijos, vencimientos y lista de espera

### T4.1 `guardar_turnos_fijos(p_horarios uuid[])` (A5, A6)
Reemplaza la lista completa. Devuelve las fechas que quedaron afuera, con motivo.
- [x] Tests: más horarios que el plan da `LIMITE_SEMANAL`; horario con sus fijos completos da `SIN_CUPO` y no cambia nada; dos alumnos por el último lugar fijo, entra uno.
- [x] Tests al crear por primera vez: reserva las clases ya generadas con lugar e informa las demás.
- [x] Tests al cambiar: no cuesta créditos; solo toca clases a 48 h o más; una fecha cancelada a mano no se recrea; las reservas sueltas no se tocan.
- [x] `generar_clases` crea las reservas fijas respetando cupo, límite semanal y habilitación. Repetir **criterio 5** con reservas.

### T4.2 Pago, plan y vencimientos (D1, S2)
**Produce:** `registrar_pago(p_alumno uuid, p_hasta date, p_plan int, p_fijos_a_quitar uuid[])`, `privado.aplicar_vencimientos()`.
- [x] Tests de pago: al renovar completa las reservas fijas del período nuevo; bajar de 3 a 1 sin dejar como máximo 1 fijo da `SOBRAN_FIJOS` (**criterio 9**); al quitarlos borra sus clases futuras sin costo; las sueltas quedan.
- [x] Tests de vencimiento: el día 10 no pasa nada, el 11 borra las reservas futuras activas y sale de las listas de espera; a los 30 terminan los fijos. Las canceladas no se borran, para que no revivan al volver. Correr dos veces da lo mismo.
- [x] Cron diario, antes de `generar_clases`.

### T4.3 Lista de espera (A9, S3)
**Produce:** `unirse_espera(p_clase)`, `salir_espera(p_clase)`, `privado.procesar_espera(p_clase)`.
- [x] Tests: con lugar libre da `CLASE_CON_LUGAR`; no habilitado y clase empezada se rechazan.
- [x] Tests: a 12:00 entra el primero que puede, salteando a quien llegó a su límite, con origen `espera` y email; a 11:59 nadie entra y se avisa a todos; una clase empezada descarta su lista.
- [x] Test por cada camino que libera lugar: cancelar, cambiar, cambiar fijos, vencer, bajar de plan y subir el cupo. Los de dar de baja, quitar y mover van en H6, con sus RPC.
- [x] Con sobrecupo, liberar un lugar no mete a nadie mientras siga llena.

## H5. Diseño y pantallas del alumno

Hecho con nombre y color provisorios. El color se cambia en `src/estilos.css` (`--color-pared`) y en `theme-color` de `index.html`. Faltan logo y fotos reales.

### T5.1 Dirección visual, con `frontend-design`
- [x] Propuesta navegable: paleta, tipografía, tarjeta de clase, barra con discos y tira de días. Aprobada en naranja provisorio: `docs/diseno/propuesta.html`.

### T5.2 Pantallas
| Ruta | Casos | Contenido |
|---|---|---|
| `/` | A12 | próximas clases, créditos, cuota, cartelera, apto por vencer, entrenamientos del mes |
| `/agenda` | A3, A4, A7, A8, A9 | tira de días, clases por actividad, reservar, cambiar, cancelar, espera |
| `/fijos` | A5, A6 | horarios semanales y fechas que quedaron afuera |
| `/historial` | A10 | clases y movimientos |
| `/perfil` | A2 | datos y salir |

- [x] Un mapa único de código a mensaje que diga qué hacer (`SIN_CUPO`: "Se llenó recién. Anotate en la lista de espera").
- [x] Estados vacío, cargando, error y sin conexión en cada pantalla.
- [x] E2E: reservar en 3 toques o menos; cancelar y cambiar mostrando antes el costo; cancelar sin saldo avisa que pierde la clase; un pendiente no ve botones; navegador en `Europe/Madrid` muestra la hora argentina.

### T5.3 Movimiento, con `animate` y `emil-design-eng`
- [x] Los cuatro momentos del punto 15 del spec.
- [x] E2E: si el servidor rechaza, no hay animación de éxito; con `prefers-reduced-motion` no hay desplazamientos.

## H6. Panel `/admin`

Sobrio y rápido, sin animaciones.

### T6.1 RPC de clases
**Produce:** `editar_clase(p_clase, p_hora, p_duracion, p_cupo, p_profe)`, `crear_clase(p_actividad, p_fecha, p_hora, p_duracion, p_cupo, p_profe)`, `cancelar_clase(p_clase, p_motivo, p_simular)`, `cerrar_dias(p_desde, p_hasta, p_motivo, p_simular)`.
- [x] Tests: con `p_simular` devuelve a cuántos afecta y no cambia nada; cancelar libera la semana de cada anotado, descarta la espera y avisa; los días cerrados no se regeneran.

### T6.2 RPC de alumnos
**Produce:** `admin_reservar(p_alumno, p_clase, p_forzar)`, `admin_mover(p_reserva, p_destino, p_forzar)`, `admin_quitar(p_reserva)`, `ajustar_creditos(p_alumno, p_delta, p_motivo)`, `marcar_asistencia(p_reserva, p_estado)`, `baja_alumno(p_alumno)`, `reactivar_alumno(p_alumno)`, `cargar_apto(p_alumno, p_vence)`, `admin_alumnos()`, `ocupacion()`.
- [x] Tests: sin `p_forzar`, sobrecupo da `SIN_CUPO` y pasar el plan da `LIMITE_SEMANAL`; mover y quitar no cuestan; un ajuste no deja saldo negativo ni va sin motivo; la asistencia se puede corregir; la baja conserva el historial. Dar de baja, quitar y mover liberan el lugar para la lista de espera.
- [x] Tests: cada operación queda en `auditoria` con su autor, y todas dan `NO_AUTORIZADO` a un alumno.

### T6.3 Pantallas
- [x] `/admin` (hoy, asistencia, pagos vencidos y por vencer, aptos, ocupación), `/admin/agenda`, `/admin/horarios`, `/admin/actividades`, `/admin/alumnos` con ficha, `/admin/config` con valores, días cerrados, avisos y CSV.
- [x] E2E: registrar pago y bajar de plan eligiendo fijos; tomar asistencia; cerrar un feriado viendo a cuántos afecta; publicar un aviso y verlo como alumno.

### T6.4 WhatsApp (D12)
**Produce:** `linkWhatsapp(telefono: string | null, mensaje: string): string | null`.
- [x] Tests: `011 15-1234-5678`, `11 1234 5678` y `+54 9 11 1234-5678` dan `5491112345678`; vacío o inválido da `null` y el botón queda deshabilitado.

### T6.5 CSV (D10)
**Produce:** `aCsv(filas, columnas): string`.
- [x] Tests: acentos y `;` se abren bien en Excel en español; comillas y saltos de línea escapados; valores que empiezan con `=`, `+`, `-` o `@` quedan como texto.

## H7. Emails

### T7.1 Cola y envío (S4)
**Produce:** Edge Function `enviar-notificaciones`; `privado.tomar_notificaciones(p_limite int)`. La función se conecta directo a la base (`SUPABASE_DB_URL`), así `privado` sigue sin exponerse en la API.
- [x] Un cron cada 5 min la llama con `pg_net`; el secreto está en Vault y la función rechaza llamadas sin él.
- [x] Plantillas: reserva confirmada, clase cancelada, clase modificada, movido por el gimnasio, entraste desde la espera, se liberó un lugar.
- [x] Tests con Brevo simulado: dos corridas a la vez no mandan dos veces; reintenta hasta 3; una falla no afecta la reserva; un aviso de una clase ya empezada no se manda; los nombres se escapan en el HTML.

**Límite a tener en cuenta:** el plan gratis de Brevo tiene un tope de 300 envíos por día (centro de ayuda de Brevo, diciembre de 2026). Un feriado con muchos anotados puede acercarse. Al llegar al tope, la función frena y prueba en una hora sin gastar intentos.

### T7.2 Emails de cuenta
- [ ] (necesita la cuenta) Primero el SMTP de Brevo: sin SMTP propio, el plan gratis de Supabase no deja editar estas plantillas.
- [x] Confirmación y recuperación en español, por SMTP de Brevo; pasos y límite de Auth en `docs/OPERACION.md`.

## H8. Salida a producción

### T8.1 PWA (A11)
- [x] Manifest, íconos y pantalla de inicio, sin modo offline. Ayuda para iPhone (Compartir, Agregar a inicio).
- [x] Verificar que una versión nueva se vea sin reinstalar.

### T8.2 Auditoría
- [x] `impeccable` para auditar y pulir; accesibilidad (contraste, teclado, lector); rendimiento en celular.
- [x] Seguridad: `supabase db advisors`, repetir T1.2, buscar claves en repo y bundle, cabeceras CSP en Cloudflare.

### T8.3 Backup y deploy
- [x] `pg_dump` semanal cifrado con GitHub Actions. **Se prueba restaurándolo en una base vacía.**
- [x] Cloudflare con redirección de rutas a `index.html` (probado con el emulador); `docs/OPERACION.md` completo.
- [ ] (necesita las cuentas) Migraciones a producción, publicar la web, activar el respaldo y probar en un celular real.

### T8.4 Guía
- [x] `docs/GUIA_ADMIN.md`: tareas del día a día con capturas, sin tecnicismos.

---

## 5. Cobertura

| Criterio | Tarea | | Casos | Tarea |
|---|---|---|---|---|
| 1 | T3.2 | | A1, A2 | T1.3 |
| 2 | T3.1 | | A3 a A10, A12 | H3, H4, T5.2 |
| 3 | T3.3 | | A11 | T8.1 |
| 4 | T3.4 | | D1 | T4.2, T6.3 |
| 5 | T2.1, T4.1 | | D2, D3 | T2.2, T6.3 |
| 6 | T3.1 | | D4, D5 | T6.1 |
| 7 | T1.2 | | D6 a D9 | T6.2 |
| 8 | T3.2 | | D10 a D14 | T6.2 a T6.5 |
| 9 | T4.2 | | S1 a S4 | T2.1, T4.2, T4.3, T7.1 |

## 6. Qué necesito y cuándo

| Antes de | Qué |
|---|---|
| H0 | Tu OK a este plan y a las decisiones del punto 1 |
| H3 | Respuesta de la clienta: ¿se recupera la semana siguiente?, ¿dos clases el mismo día? |
| H5 | Logo, colores y fotos reales |
| H7 | Cuenta de Brevo; idealmente, dominio propio |
| H8 | Cuentas de Supabase y Cloudflare (a nombre de la clienta), nombre definitivo |

## Rediseño visual (rama `rediseno-visual`)

Solo diseño: no toca base, reglas ni autenticación. Al final de cada etapa, frenar hasta el OK.

- [x] E0. Prueba visual: `docs/diseno/prueba-e0.html`.
- [x] E1. Tokens, piezas base (`componentes/basicos.tsx`, `componentes/garage.tsx`), entrar, registro y recuperar (`sesion/Portal.tsx`).
- [x] E2. Landing completa y estática (`src/landing`, textos en `src/contenido/landing.ts`). Con datos de ejemplo hasta tener los reales.
- [ ] E3. Animaciones de la landing.
- [ ] E4. Pantallas del alumno: la barra pasa a ser la semana y los créditos se marcan con tiza.
- [ ] E5. Panel y auditoría final.
