// La llama pg_cron cada 5 minutos con el secreto de Vault. Configuración: docs/OPERACION.md.
import postgres from 'postgres'
import { enviarLote } from './enviar.ts'

const variable = (nombre: string) => {
  const valor = Deno.env.get(nombre)
  if (!valor) throw new Error(`Falta ${nombre}`)
  return valor
}

/** Compara resúmenes de igual largo, para no revelar el secreto por el tiempo que tarda. */
async function coincide(a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map(async (t) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))))
  return x!.reduce((dif, byte, i) => dif | (byte ^ y![i]!), 0) === 0
}

Deno.serve(async (pedido) => {
  const secreto = variable('ENVIOS_SECRETO')
  if (pedido.method !== 'POST' || !(await coincide(pedido.headers.get('x-secreto') ?? '', secreto))) return new Response('No', { status: 401 })
  const ajustes = { clave: variable('BREVO_API_KEY'), remitente: variable('EMAIL_REMITENTE'), sitio: variable('SITIO_URL'), url: Deno.env.get('BREVO_URL') }
  const sql = postgres(variable('SUPABASE_DB_URL'), { max: 1, prepare: false })
  try {
    return Response.json(await enviarLote((texto, valores) => sql.unsafe(texto, valores as never[]), ajustes))
  } finally {
    await sql.end()
  }
})
