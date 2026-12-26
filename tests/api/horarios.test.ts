import { afterAll, beforeAll, expect, test } from 'vitest'
import { anonimo, crearUsuario, db, type Cliente, type Usuario } from './usuarios'

let admin: Usuario, alumno: Usuario, actividad: string

beforeAll(async () => {
  ;[admin, alumno] = await Promise.all([crearUsuario('admin'), crearUsuario('alumno')])
  await db.query(`update public.perfiles set rol = 'admin' where id = $1`, [admin.id])
  const { data } = await admin.api.from('actividades').insert({ nombre: `Prueba ${crypto.randomUUID()}`, color: '#112233' }).select().single()
  actividad = data!.id
})

afterAll(async () => {
  await db.query('delete from public.clases where actividad = $1', [actividad])
  await db.query('delete from public.horarios where actividad = $1', [actividad])
  await db.query('delete from public.actividades where id = $1', [actividad])
  await db.query('delete from public.auditoria where autor = $1', [admin.id])
  await db.query('delete from auth.users where id = any($1)', [[admin.id, alumno.id]])
  await db.end()
})

const guardar = (api: Cliente) =>
  api.rpc('guardar_horario', {
    p_id: null as unknown as string, // null = nuevo; los tipos generados no lo contemplan
    p_actividad: actividad, p_dia_semana: 1, p_hora: '18:00', p_duracion: 60, p_cupo: 10, p_profe: '', p_activo: true,
  })

test('la admin crea un horario y todos ven sus clases; los demás no pueden crear', async () => {
  const { data, error } = await guardar(admin.api)
  expect(error).toBeNull()
  const clases = await alumno.api.from('clases').select('id').eq('horario', data!)
  expect(clases.data!.length).toBeGreaterThanOrEqual(3)

  expect((await guardar(alumno.api)).error).toMatchObject({ message: 'NO_AUTORIZADO' })
  expect((await guardar(anonimo())).error).toMatchObject({ code: '42501' })
})

test('dos generaciones a la vez no duplican ni fallan', async () => {
  const { data: horario } = await guardar(admin.api)
  await db.query('delete from public.clases where horario = $1', [horario])
  const creadas = await Promise.all(
    [1, 2].map(async () => (await db.query('select privado.generar_clases($1) as n', [horario])).rows[0].n as number),
  )
  const { rows } = await db.query('select count(*)::int as n from public.clases where horario = $1', [horario])
  expect(rows[0].n).toBeGreaterThanOrEqual(3)
  expect(creadas[0]! + creadas[1]!).toBe(rows[0].n)
})
