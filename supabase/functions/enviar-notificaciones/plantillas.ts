/** Nombre provisorio: el mismo de src/lib/marca.ts. */
export const NOMBRE_APP = 'Ato'

type Clase = { actividad: string; inicio: string; inicio_anterior?: string; profe?: string | null }
export type Aviso = { id: string; tipo: string; datos: { clases: Clase[]; motivo?: string; anterior?: Clase }; nombre: string; email: string }

const FECHA = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long' })
const HORA = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const cuando = (instante: string) => `${FECHA.format(new Date(instante)).replace(',', '')} a las ${HORA.format(new Date(instante))}`
const linea = (c: Clase) => `${c.actividad}, ${cuando(c.inicio)}${c.profe ? `, con ${c.profe}` : ''}`

type Texto = { asunto: string; antes: string; despues?: string; boton: string; ruta: string }

function textoDe({ tipo, datos }: Aviso): Texto {
  const varias = datos.clases.length > 1
  switch (tipo) {
    case 'reserva_confirmada':
      return datos.anterior
        ? { asunto: 'Cambiaste de clase', antes: 'Listo, tenés tu lugar en:', despues: `Dejaste ${linea(datos.anterior)}.`, boton: 'Ver mis clases', ruta: '/' }
        : { asunto: 'Tenés tu lugar', antes: 'Listo, tenés tu lugar en:', despues: 'Si no podés venir, cancelá con tiempo así entra otra persona.', boton: 'Ver mis clases', ruta: '/' }
    case 'clase_cancelada':
      return {
        asunto: varias ? 'Se cancelaron clases tuyas' : 'Se canceló tu clase',
        antes: `El gimnasio canceló ${varias ? 'estas clases' : 'esta clase'}. Motivo: ${datos.motivo}.`,
        despues: 'No te cuenta en la semana: podés reservar otra en su lugar.', boton: 'Buscar otra clase', ruta: '/agenda',
      }
    case 'clase_modificada':
      return {
        asunto: varias ? 'Cambiaron clases tuyas' : 'Cambió tu clase', antes: varias ? 'Así quedaron tus clases:' : 'Así quedó tu clase:',
        despues: datos.clases.some(movida) ? 'Tu lugar sigue guardado. Si el horario nuevo no te sirve, cancelar no te cuesta nada.' : 'Tu lugar sigue guardado.',
        boton: 'Ver mis clases', ruta: '/',
      }
    case 'movido_por_admin':
      return {
        asunto: 'El gimnasio te cambió de clase', antes: 'Ahora tenés tu lugar en:',
        despues: `${datos.anterior ? `Antes tenías ${linea(datos.anterior)}. ` : ''}El cambio no te cuesta créditos.`, boton: 'Ver mis clases', ruta: '/',
      }
    case 'entro_desde_espera':
      return { asunto: '¡Entraste a la clase!', antes: 'Se liberó un lugar y te lo guardamos. Ya tenés tu lugar en:', despues: 'Si no podés venir, cancelá desde la app.', boton: 'Ver mi clase', ruta: '/' }
    case 'lugar_liberado':
      return { asunto: 'Se liberó un lugar', antes: 'Se liberó un lugar en una clase que estabas esperando:', despues: 'El primero que reserva se lo queda.', boton: 'Reservar', ruta: '/agenda' }
    default:
      throw new Error(`Tipo de aviso desconocido: ${tipo}`)
  }
}

const movida = (c: Clase) => !!c.inicio_anterior && Date.parse(c.inicio_anterior) !== Date.parse(c.inicio)
const escapar = (texto: string) => texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Asunto, HTML y texto plano del email. Todo lo que viene de la base se escapa. */
export function redactar(aviso: Aviso, sitio: string) {
  const t = textoDe(aviso)
  const hola = aviso.nombre ? `Hola, ${aviso.nombre}` : 'Hola'
  const clases = aviso.datos.clases.map((c) => linea(c) + (movida(c) ? ` (antes era ${cuando(c.inicio_anterior!)})` : ''))
  const enlace = sitio.replace(/\/$/, '') + t.ruta
  const p = (texto: string) => `<p style="margin:0 0 16px">${escapar(texto)}</p>`
  return {
    asunto: t.asunto,
    texto: [`${hola}:`, t.antes, clases.map((c) => `- ${c}`).join('\n'), t.despues, `${t.boton}: ${enlace}`, NOMBRE_APP].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapar(t.asunto)}</title></head>
<body style="margin:0;background:#ffffff;color:#17130f;font:16px/1.5 Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="background:#ff7a3d;padding:20px 24px;font-size:22px;font-weight:bold">${escapar(NOMBRE_APP)}</td></tr>
<tr><td style="padding:24px;max-width:560px">${p(`${hola}:`)}${p(t.antes)}
<ul style="margin:0 0 16px;padding-left:20px;font-weight:bold">${clases.map((c) => `<li>${escapar(c)}</li>`).join('')}</ul>
${t.despues ? p(t.despues) : ''}<p style="margin:24px 0"><a href="${escapar(enlace)}" style="display:inline-block;background:#17130f;color:#ffffff;padding:14px 22px;border-radius:12px;font-weight:bold;text-decoration:none">${escapar(t.boton)}</a></p>
</td></tr></table></body></html>`,
  }
}
