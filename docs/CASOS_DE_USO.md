# Casos de uso

Actores: **Alumno**, **Admin**, **Sistema**. Los códigos de error y valores están en `SPEC.md`.

## Alumno
| ID | Caso | Precondición | Flujo principal | Alternativas / errores |
|---|---|---|---|---|
| A1 | Registrarse | Email nuevo | Completa datos, confirma email, queda pendiente | Email ya usado; enlace vencido (reenviar) |
| A2 | Entrar y recuperar clave | Cuenta creada | Login o enlace de recuperación | Cuenta dada de baja: no entra |
| A3 | Ver agenda | Sesión | Ve clases, lugares y su estado en cada una | Pendiente: ve, sin botones de reserva |
| A4 | Reservar suelta | Habilitado, hay lugar | Elige clase y confirma | `SIN_CUPO`, `LIMITE_SEMANAL`, `NO_HABILITADO`, `YA_RESERVADA` |
| A5 | Elegir turnos fijos | Habilitado | Marca horarios y guarda | Horario completo; más horarios que su plan (1, 2 o 3); fechas sin lugar informadas |
| A6 | Cambiar turnos fijos | Tiene fijos | Reemplaza horarios; aplica a 48 h o más | Destino completo: no cambia nada |
| A7 | Cancelar una clase | Reserva futura | Ve costo y consecuencia, confirma | Sin saldo o menos de 2 h: aviso de que pierde la clase |
| A8 | Cambiar una clase | Reserva futura | Elige destino, ve costo, confirma | `SIN_CREDITOS`, `FUERA_DE_PLAZO`, `SIN_CUPO` (queda la original) |
| A9 | Entrar o salir de lista de espera | Clase llena | Se anota y ve su posición | No habilitado; la clase ya empezó |
| A10 | Ver historial y créditos | Sesión | Lista clases y movimientos del mes | |
| A11 | Instalar la app | Navegador compatible | Agrega el ícono al inicio del celu | En iPhone se hace desde Compartir |
| A12 | Ver avisos y progreso | Sesión | Cartelera, apto por vencer y entrenamientos del mes | Sin avisos: no se muestra el bloque |

## Admin
| ID | Caso | Flujo principal | Alternativas |
|---|---|---|---|
| D1 | Registrar pago | Busca alumno, define vencimiento y plan (1, 2 o 3 por semana) | Corregir fecha; al bajar de plan elige qué turnos fijos quitar |
| D2 | Gestionar actividades | Alta, edición, desactivar | No se borra si tiene historial |
| D3 | Gestionar horarios | Día, hora, duración, cupo, profe; genera clases | Editar o desactivar avisa a los afectados |
| D4 | Editar o crear una clase puntual | Cambia hora, cupo o profe | Se avisa a los anotados |
| D5 | Cancelar clase o cerrar días | Elige clase o rango y motivo | Muestra cuántos afecta antes de confirmar |
| D6 | Anotar, mover o quitar alumnos | Desde la clase o la ficha | Sobrecupo con confirmación; sin costo para el alumno |
| D7 | Ajustar créditos | Suma o resta con motivo | No puede quedar negativo |
| D8 | Tomar asistencia | Abre la clase de hoy, marca presentes y ausentes | Corregir después |
| D9 | Dar de baja o reactivar | Confirma en la ficha | Libera reservas futuras |
| D10 | Configurar reglas y exportar | Cambia valores; baja CSV | Los cambios no son retroactivos |
| D11 | Publicar avisos | Título, texto y fecha de fin | Editar o borrar |
| D12 | Escribir por WhatsApp | Toca el botón en la ficha o en pagos vencidos y envía desde su WhatsApp | Sin teléfono cargado: botón deshabilitado |
| D13 | Cargar apto médico | Define la fecha de vencimiento | Vencido: se marca, no bloquea |
| D14 | Ver ocupación | Consulta horarios llenos y vacíos | Sin datos todavía: estado vacío |

## Sistema
| ID | Caso | Disparador | Resultado |
|---|---|---|---|
| S1 | Generar clases | Diario y al guardar horarios | 4 semanas, con reservas fijas, sin duplicar |
| S2 | Aplicar vencimientos | Diario | Libera reservas y luego turnos fijos |
| S3 | Procesar lista de espera | Se libera un lugar | Asigna o avisa según las 12 h |
| S4 | Enviar avisos | Cada 5 min | Confirmación de reserva manual, clase cancelada o modificada, movido por admin, entrada desde espera, lugar liberado |

## Criterios de aceptación clave
1. Con 1 lugar y 2 pedidos simultáneos, queda 1 reserva.
2. Cancelar a exactamente 48 h cuesta 0; a 47:59 cuesta 1; a exactamente 24 h cuesta 1; a 23:59 cuesta 2; a 1:59 no permite cambiar.
3. Plan de 2 por semana: una cancelación tardía sin saldo no permite reservar otra esa semana.
4. Un cambio fallido no descuenta créditos ni libera el lugar original.
5. Correr `generar_clases` dos veces no duplica nada ni revive canceladas.
6. El 1 del mes el saldo vuelve al total sin ningún proceso de reseteo.
7. Un alumno no puede leer ni modificar datos de otro llamando a la API directa.
8. Cada plan rechaza la reserva que excede su límite semanal (la 2.ª, 3.ª o 4.ª) con `LIMITE_SEMANAL`.
9. Al bajar de 3 a 1 no se puede guardar hasta dejar como máximo 1 turno fijo.
