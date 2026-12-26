import { NOMBRE_APP, redactar, type Aviso } from './plantillas.ts'

export type Consulta = (sql: string, valores: unknown[]) => Promise<unknown[]>
export type Ajustes = { clave: string; remitente: string; sitio: string; url?: string }

/** Manda un lote de la cola. Si algo sale mal queda anotado en la notificación: nunca toca las reservas. */
export async function enviarLote(consulta: Consulta, { clave, remitente, sitio, url = 'https://api.brevo.com/v3/smtp/email' }: Ajustes) {
  const avisos = (await consulta('select * from privado.tomar_notificaciones(50)', [])) as Aviso[]
  const cerrar = (id: string, error: string | null) => consulta('select privado.cerrar_notificacion($1, $2)', [id, error])
  let enviadas = 0
  for (const [i, aviso] of avisos.entries()) {
    let respuesta: Response
    try {
      const { asunto, html, texto } = redactar(aviso, sitio)
      respuesta = await fetch(url, {
        method: 'POST',
        headers: { 'api-key': clave, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: NOMBRE_APP, email: remitente }, to: [{ email: aviso.email }], subject: asunto, htmlContent: html, textContent: texto }),
        signal: AbortSignal.timeout(10_000),
      })
      if (!respuesta.ok && ![402, 429].includes(respuesta.status)) throw new Error(`Brevo ${respuesta.status}: ${(await respuesta.text()).slice(0, 300)}`)
    } catch (error) {
      await cerrar(aviso.id, String(error))
      continue
    }
    if (!respuesta.ok) {
      // Se acabó el cupo de envíos: insistir con el resto no sirve.
      await consulta('select privado.postergar_notificaciones($1)', [avisos.slice(i).map((a) => a.id)])
      break
    }
    await cerrar(aviso.id, null)
    enviadas++
  }
  return { tomadas: avisos.length, enviadas }
}
