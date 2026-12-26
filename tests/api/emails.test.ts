import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { enviarLote, type Consulta } from '../../supabase/functions/enviar-notificaciones/enviar'
import { crearUsuario, db, type Usuario } from './usuarios'

type Recibido = { to: { email: string }[]; subject: string; htmlContent: string }
let ana: Usuario, clase: string, url: string
let recibidos: Recibido[] = []
let responder = () => 201
/** Hace de Brevo. */
const brevo = createServer((pedido, respuesta) => {
  let cuerpo = ''
  pedido.on('data', (x) => (cuerpo += x)).on('end', () => {
    const estado = responder()
    if (estado === 201) recibidos.push(JSON.parse(cuerpo))
    setTimeout(() => respuesta.writeHead(estado).end('{}'), 5)
  })
})
const consulta: Consulta = async (sql, valores) => (await db.query(sql, valores)).rows
const enviar = () => enviarLote(consulta, { clave: 'x', remitente: 'hola@test.local', sitio: 'https://ato.test', url })
const encolar = (n: number) => db.query(
  `insert into public.notificaciones (destinatario, tipo, datos)
   select $1, 'reserva_confirmada', jsonb_build_object('clases', jsonb_build_array(privado.datos_clase($2))) from generate_series(1, $3)`, [ana.id, clase, n])
const cola = async () => (await db.query('select enviada_en is not null as enviada, intentos, error from public.notificaciones where destinatario = $1', [ana.id])).rows

beforeAll(async () => {
  await new Promise<void>((listo) => brevo.listen(0, '127.0.0.1', listo))
  url = `http://127.0.0.1:${(brevo.address() as AddressInfo).port}`
  ana = await crearUsuario('ana')
  await db.query('delete from public.notificaciones')
  await db.query(`update public.perfiles set nombre = '<b>Ana</b>', plan = 3, habilitado_hasta = privado.hoy() + 30 where id = $1`, [ana.id])
  clase = (await db.query(`with a as (insert into public.actividades (nombre, color) values ($1, '#112233') returning id)
    insert into public.clases (actividad, inicio, fin, cupo) select id, now() + interval '3 days', now() + interval '73 hours', 5 from a returning id`, [`Emails ${crypto.randomUUID()}`])).rows[0].id
})
beforeEach(async () => {
  recibidos = []
  responder = () => 201
  await db.query('delete from public.notificaciones where destinatario = $1', [ana.id])
})
afterAll(async () => {
  brevo.close()
  await db.query('delete from public.notificaciones where destinatario = $1', [ana.id])
  await db.query('delete from public.reservas where alumno = $1', [ana.id])
  await db.query(`with c as (delete from public.clases where id = $1 returning actividad) select 1 from c`, [clase])
  await db.query(`delete from public.actividades where nombre like 'Emails %'`)
  await db.query('delete from auth.users where id = $1', [ana.id])
  await db.end()
})

test('reservar encola un email, que sale una vez y con el nombre escapado', async () => {
  expect((await ana.api.rpc('reservar', { p_clase: clase })).error).toBeNull()
  expect(await enviar()).toEqual({ tomadas: 1, enviadas: 1 })
  expect(await enviar()).toEqual({ tomadas: 0, enviadas: 0 })
  expect(recibidos).toHaveLength(1)
  expect(recibidos[0]).toMatchObject({ subject: 'Tenés tu lugar', to: [{ email: expect.stringContaining('ana-') }] })
  expect(recibidos[0]!.htmlContent).not.toContain('<b>Ana')
})

test('dos corridas a la vez no mandan dos veces', async () => {
  await encolar(60)
  const corridas = await Promise.all([enviar(), enviar(), enviar()])
  expect(corridas.reduce((n, c) => n + c.enviadas, 0)).toBe(60)
  expect(recibidos).toHaveLength(60)
})

test('una falla queda anotada, no frena a las demás ni toca la reserva', async () => {
  await encolar(2)
  let n = 0
  responder = () => (n++ === 0 ? 500 : 201)
  expect(await enviar()).toEqual({ tomadas: 2, enviadas: 1 })
  expect((await cola()).filter((x) => !x.enviada)).toEqual([{ enviada: false, intentos: 1, error: expect.stringContaining('Brevo 500') }])
  expect((await db.query('select estado from public.reservas where alumno = $1', [ana.id])).rows).toEqual([{ estado: 'reservada' }])
})

test('al llegar al límite de Brevo frena y no gasta intentos', async () => {
  await encolar(3)
  let n = 0
  responder = () => (n++ === 0 ? 201 : 429)
  expect(await enviar()).toEqual({ tomadas: 3, enviadas: 1 })
  expect(n).toBe(2)
  expect((await cola()).filter((x) => !x.enviada).map((x) => x.intentos)).toEqual([0, 0])
})
