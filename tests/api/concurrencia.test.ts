import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import type { PoolClient } from 'pg'
import { crearUsuario, db, type Usuario } from './usuarios'

/** Una transacción abierta que actúa como ese alumno. Permite decidir quién llega primero. */
async function sesionDe(u: Usuario) {
  const c = await db.connect()
  await c.query('begin')
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: u.id, role: 'authenticated' })])
  return c
}
const reservar = (c: PoolClient, clase: string) => c.query('select public.reservar($1) as id', [clase])
const cerrar = async (c: PoolClient, como: 'commit' | 'rollback') => { await c.query(como); c.release() }

async function esperarBloqueo() {
  await expect.poll(async () =>
    (await db.query(`select count(*)::int n from pg_stat_activity where wait_event_type = 'Lock' and query like '%public.%'`)).rows[0].n,
  ).toBeGreaterThan(0)
}

/** Corre `a` sin confirmar, larga `b`, comprueba que espera y recién ahí confirma `a`. */
async function enCarrera(ua: Usuario, a: (c: PoolClient) => Promise<unknown>, ub: Usuario, b: (c: PoolClient) => Promise<unknown>) {
  const [ca, cb] = [await sesionDe(ua), await sesionDe(ub)]
  await a(ca)
  const segunda = b(cb).then(() => 'ok', (e: Error) => e.message)
  await esperarBloqueo()
  await cerrar(ca, 'commit')
  const resultado = await segunda
  await cerrar(cb, resultado === 'ok' ? 'commit' : 'rollback')
  return resultado
}

let ana: Usuario, beto: Usuario, actividad: string

beforeAll(async () => {
  ;[ana, beto] = await Promise.all([crearUsuario('ana'), crearUsuario('beto')])
  actividad = (await db.query(`insert into public.actividades (nombre, color) values ($1, '#112233') returning id`, [`Carrera ${crypto.randomUUID()}`])).rows[0].id
})
const limpiar = async () => {
  const ids = [ana.id, beto.id]
  await db.query('delete from public.movimientos_credito where alumno = any($1)', [ids])
  await db.query('delete from public.reservas where alumno = any($1)', [ids])
  await db.query('delete from public.clases where actividad = $1', [actividad])
}
beforeEach(async () => {
  await limpiar()
  await db.query(`update public.perfiles set plan = 1, habilitado_hasta = privado.hoy() + 60 where id = any($1)`, [[ana.id, beto.id]])
})
afterAll(async () => {
  await limpiar()
  await db.query('delete from public.actividades where id = $1', [actividad])
  await db.query('delete from auth.users where id = any($1)', [[ana.id, beto.id]])
  await db.end()
})

/** Clase en la semana que viene (o la otra), a tantos días del lunes. */
const clase = async (dia: number, cupo = 5) => (await db.query(
  `insert into public.clases (actividad, inicio, fin, cupo) select $1, i, i + interval '1 hour', $3
   from (select privado.inicio_de(date_trunc('week', privado.hoy())::date + 7 + $2::int, '18:00') i) x returning id`, [actividad, dia, cupo])).rows[0].id as string
const activas = async (u?: Usuario) => (await db.query(
  `select clase, alumno from public.reservas where estado = 'reservada' and alumno = any($1)`, [u ? [u.id] : [ana.id, beto.id]])).rows

test('criterio 1: último lugar y dos pedidos a la vez, queda una reserva', async () => {
  const c = await clase(3, 1)
  expect(await enCarrera(ana, (x) => reservar(x, c), beto, (x) => reservar(x, c))).toBe('SIN_CUPO')
  expect(await activas()).toEqual([{ clase: c, alumno: ana.id }])
})

test('criterio 1 por la API, sin ordenar los pedidos', async () => {
  const c = await clase(3, 1)
  const r = await Promise.all([ana, beto].map((u) => u.api.rpc('reservar', { p_clase: c })))
  expect(r.map((x) => x.error?.message ?? 'ok').sort()).toEqual(['SIN_CUPO', 'ok'])
  expect(await activas()).toHaveLength(1)
})

test('el mismo alumno en dos clases a la vez no pasa su límite semanal', async () => {
  const [a, b] = [await clase(2), await clase(3)]
  expect(await enCarrera(ana, (x) => reservar(x, a), ana, (x) => reservar(x, b))).toBe('LIMITE_SEMANAL')
  expect(await activas(ana)).toHaveLength(1)
})

test('doble toque en Reservá: una reserva', async () => {
  const c = await clase(3)
  expect(await enCarrera(ana, (x) => reservar(x, c), ana, (x) => reservar(x, c))).toBe('YA_RESERVADA')
  expect(await activas(ana)).toHaveLength(1)
})

test('doble toque en Cancelar: cobra una vez', async () => {
  const { rows } = await db.query(
    `insert into public.clases (actividad, inicio, fin, cupo) values ($1, now() + interval '30 hours', now() + interval '31 hours', 5) returning id`, [actividad])
  const { data: reserva } = await ana.api.rpc('reservar', { p_clase: rows[0].id })
  const cancelar = (x: PoolClient) => x.query('select public.cancelar($1, 1, false)', [reserva])
  expect(await enCarrera(ana, cancelar, ana, cancelar)).toBe('ok')
  expect((await db.query('select delta from public.movimientos_credito where alumno = $1', [ana.id])).rows).toEqual([{ delta: -1 }])
})

test('un solo crédito no paga dos cancelaciones a la vez', async () => {
  await db.query('update public.perfiles set plan = 2 where id = $1', [ana.id])
  await db.query(`insert into public.movimientos_credito (alumno, mes, delta, motivo) values ($1, date_trunc('month', privado.hoy()), -2, 'x')`, [ana.id])
  const reservas = await Promise.all([30, 32].map(async (h) => (await db.query(
    `with c as (insert into public.clases (actividad, inicio, fin, cupo) values ($1, now() + make_interval(hours => $3), now() + make_interval(hours => $3 + 1), 5) returning id)
     insert into public.reservas (clase, alumno, origen) select id, $2, 'suelta' from c returning id`, [actividad, ana.id, h])).rows[0].id as string))
  const cancelar = (id: string) => (x: PoolClient) => x.query('select public.cancelar($1, 1, false)', [id])
  expect(await enCarrera(ana, cancelar(reservas[0]!), ana, cancelar(reservas[1]!))).toBe('COSTO_CAMBIO')
  expect((await db.query('select privado.saldo($1) as s', [ana.id])).rows[0].s).toBe(0)
})

test('cambios cruzados repetidos: sin deadlock y sin superar el cupo', async () => {
  const [a, b] = [await clase(2, 2), await clase(4, 2)]
  let ra = (await ana.api.rpc('reservar', { p_clase: a })).data!
  let rb = (await beto.api.rpc('reservar', { p_clase: b })).data!
  for (let i = 0; i < 15; i++) {
    const [da, db_] = i % 2 ? [a, b] : [b, a]
    const [x, y] = await Promise.all([
      ana.api.rpc('cambiar', { p_reserva: ra, p_destino: da, p_costo_visto: 0 }),
      beto.api.rpc('cambiar', { p_reserva: rb, p_destino: db_, p_costo_visto: 0 }),
    ])
    expect([x.error, y.error]).toEqual([null, null])
    ;[ra, rb] = [x.data!, y.data!]
  }
  expect(await activas()).toHaveLength(2)
})
