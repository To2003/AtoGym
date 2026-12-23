import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { anonimo, crearUsuario, db, type Cliente, type Usuario } from './usuarios'

const TABLAS = [
  'perfiles', 'avisos', 'actividades', 'horarios', 'clases', 'turnos_fijos', 'reservas', 'lista_espera',
  'movimientos_credito', 'dias_cerrados', 'configuracion', 'notificaciones', 'auditoria',
] as const
type Tabla = (typeof TABLAS)[number]

/** Tablas con datos personales: columna que dice de quién es cada fila. */
const DUENIO = { perfiles: 'id', turnos_fijos: 'alumno', reservas: 'alumno', lista_espera: 'alumno', movimientos_credito: 'alumno' } as const

let ana: Usuario, beto: Usuario, baja: Usuario, admin: Usuario
let clase: string, actividad: string, horario: string, aviso: string

const leer = (api: Cliente, tabla: Tabla) => api.from(tabla).select('*')
/** Foto completa de las 13 tablas, sin pasar por RLS. */
async function foto() {
  const filas = await Promise.all(
    TABLAS.map(async (t) => [t, (await db.query(`select to_jsonb(t) as f from public.${t} t order by to_jsonb(t)::text`)).rows]),
  )
  return Object.fromEntries(filas)
}

beforeAll(async () => {
  ;[ana, beto, baja, admin] = await Promise.all([
    crearUsuario('ana'), crearUsuario('beto'), crearUsuario('baja'), crearUsuario('admin'),
  ])
  await db.query(`update public.perfiles set rol = 'admin' where id = $1`, [admin.id])
  await db.query(`update public.perfiles set activo = false where id = $1`, [baja.id])
  const id = async (sql: string, v: unknown[] = []) => (await db.query(`${sql} returning id`, v)).rows[0].id as string
  actividad = await id(`insert into public.actividades (nombre, color) values ($1, '#112233')`, [`Prueba ${crypto.randomUUID()}`])
  horario = await id(`insert into public.horarios (actividad, dia_semana, hora, duracion_min, cupo) values ($1, 1, '18:00', 60, 5)`, [actividad])
  clase = await id(`insert into public.clases (actividad, inicio, fin, cupo) values ($1, now() + interval '1 day', now() + interval '25 hours', 5)`, [actividad])
  aviso = await id(`insert into public.avisos (titulo, texto, visible_hasta, autor) values ('Hoy', 'x', privado.hoy(), $1)`, [admin.id])
  await id(`insert into public.avisos (titulo, texto, visible_hasta, autor) values ('Viejo', 'x', privado.hoy() - 1, $1)`, [admin.id])
  await db.query(`insert into public.dias_cerrados values ('2099-01-01', 'Prueba')`)
  await db.query(`insert into public.auditoria (accion) values ('prueba')`)
  for (const u of [ana, beto, baja]) {
    await db.query(`insert into public.turnos_fijos (alumno, horario, desde) values ($1, $2, privado.hoy())`, [u.id, horario])
    await db.query(`insert into public.reservas (clase, alumno, origen) values ($1, $2, 'suelta')`, [clase, u.id])
    await db.query(`insert into public.lista_espera (clase, alumno) values ($1, $2)`, [clase, u.id])
    await db.query(`insert into public.movimientos_credito (alumno, mes, delta, motivo) values ($1, '2026-01-01', -1, 'x')`, [u.id])
    await db.query(`insert into public.notificaciones (destinatario, tipo) values ($1, 'lugar_liberado')`, [u.id])
  }
})

afterAll(async () => {
  const ids = [ana, beto, baja, admin].map((u) => u.id)
  for (const t of ['movimientos_credito', 'lista_espera', 'reservas', 'turnos_fijos'] as const)
    await db.query(`delete from public.${t} where alumno = any($1)`, [ids])
  await db.query('delete from public.avisos where autor = any($1)', [ids])
  await db.query('delete from public.clases where actividad = $1', [actividad])
  await db.query('delete from public.horarios where actividad = $1', [actividad])
  await db.query('delete from public.actividades where id = $1', [actividad])
  await db.query(`delete from public.dias_cerrados where fecha = '2099-01-01'`)
  await db.query(`delete from public.auditoria where accion = 'prueba'`)
  await db.query('delete from auth.users where id = any($1)', [ids])
  await db.end()
})

describe('lectura', () => {
  test.each(Object.entries(DUENIO) as [keyof typeof DUENIO, string][])('en %s cada alumno ve solo lo suyo', async (tabla, columna) => {
    const { data, error } = await leer(ana.api, tabla)
    expect(error).toBeNull()
    expect(data!.map((f) => (f as Record<string, unknown>)[columna])).toEqual([ana.id])
  })

  test.each(['actividades', 'horarios', 'clases', 'dias_cerrados'] as const)('%s la ven todos los alumnos', async (tabla) => {
    expect((await leer(ana.api, tabla)).data!.length).toBeGreaterThan(0)
  })

  test('el alumno ve los avisos vigentes y la admin también los vencidos', async () => {
    const titulos = async (u: Usuario) => (await u.api.from('avisos').select('titulo').eq('autor', admin.id)).data!.map((a) => a.titulo).sort()
    expect(await titulos(ana)).toEqual(['Hoy'])
    expect(await titulos(admin)).toEqual(['Hoy', 'Viejo'])
  })

  test.each(['configuracion', 'auditoria', 'notificaciones'] as const)('el alumno no ve %s', async (tabla) => {
    expect((await leer(ana.api, tabla)).data ?? []).toEqual([])
  })

  test.each(TABLAS)('%s: ni anónimos ni alumnos dados de baja leen nada', async (tabla) => {
    expect((await leer(anonimo(), tabla)).data ?? []).toEqual([])
    expect((await leer(baja.api, tabla)).data ?? []).toEqual([])
  })

  test.each(TABLAS.filter((t) => t !== 'notificaciones'))('la admin lee %s', async (tabla) => {
    expect((await leer(admin.api, tabla)).data!.length).toBeGreaterThan(0)
  })
})

describe('escritura', () => {
  test('ningún intento de un alumno, un anónimo o un dado de baja cambia algo', async () => {
    const antes = await foto()
    const mes = '2026-01-01'
    for (const api of [ana.api, anonimo(), baja.api]) {
      const intentos = [
        // Datos de otro
        api.from('perfiles').update({ nombre: 'Hackeado' }).eq('id', beto.id),
        api.from('perfiles').delete().eq('id', beto.id),
        api.from('reservas').update({ estado: 'cancelada', cancelada_en: new Date().toISOString() }).eq('alumno', beto.id),
        api.from('reservas').delete().eq('alumno', beto.id),
        api.from('lista_espera').delete().eq('alumno', beto.id),
        api.from('turnos_fijos').delete().eq('alumno', beto.id),
        api.from('movimientos_credito').delete().eq('alumno', beto.id),
        // Privilegios propios
        api.from('perfiles').update({ rol: 'admin' }).eq('id', ana.id),
        api.from('perfiles').update({ plan: 3 }).eq('id', ana.id),
        api.from('perfiles').update({ plan: 3, habilitado_hasta: '2099-01-01' }).eq('id', ana.id),
        api.from('perfiles').update({ apto_vence: '2099-01-01' }).eq('id', ana.id),
        api.from('perfiles').update({ activo: true }).eq('id', baja.id),
        api.from('perfiles').update({ nombre: 'Volví' }).eq('id', baja.id),
        api.from('reservas').delete().eq('alumno', ana.id),
        api.from('reservas').insert({ clase, alumno: ana.id, origen: 'suelta' }),
        api.from('lista_espera').insert({ clase, alumno: ana.id }),
        api.from('turnos_fijos').insert({ alumno: ana.id, horario, desde: mes }),
        api.from('movimientos_credito').insert({ alumno: ana.id, mes, delta: 50, motivo: 'regalo' }),
        // Datos del gimnasio
        api.from('actividades').insert({ nombre: 'Trucha', color: '#000000' }),
        api.from('actividades').update({ nombre: 'Trucha' }).eq('id', actividad),
        api.from('actividades').delete().eq('id', actividad),
        api.from('avisos').insert({ titulo: 'Trucho', texto: 'x', visible_hasta: '2099-01-01' }),
        api.from('avisos').update({ texto: 'Trucho' }).eq('id', aviso),
        api.from('avisos').delete().eq('id', aviso),
        api.from('clases').update({ cupo: 99 }).eq('id', clase),
        api.from('horarios').update({ cupo: 99 }).eq('id', horario),
        api.from('dias_cerrados').delete().eq('fecha', '2099-01-01'),
        api.from('configuracion').update({ creditos_plan_1: 99 }).eq('id', true),
        api.from('notificaciones').insert({ destinatario: beto.id, tipo: 'lugar_liberado' }),
        api.from('auditoria').delete().gte('id', 0),
      ]
      await Promise.all(intentos)
    }
    expect(await foto()).toEqual(antes)
  })

  test('el alumno edita su nombre, apellido y teléfono', async () => {
    const { data } = await ana.api.from('perfiles').update({ nombre: 'Ana', apellido: 'Paz', telefono: '11 1234' }).eq('id', ana.id).select()
    expect(data).toMatchObject([{ nombre: 'Ana', apellido: 'Paz', telefono: '11 1234' }])
  })

  test('la admin gestiona actividades, avisos y configuración', async () => {
    const creado = await admin.api.from('avisos').insert({ titulo: 'Nuevo', texto: 'x', visible_hasta: '2099-01-01' }).select().single()
    expect(creado.data).toMatchObject({ autor: admin.id })
    expect((await admin.api.from('avisos').delete().eq('id', creado.data!.id)).error).toBeNull()
    const editada = await admin.api.from('actividades').update({ color: '#445566' }).eq('id', actividad).select()
    expect(editada.data).toHaveLength(1)
    const config = await admin.api.from('configuracion').update({ dias_gracia: 10 }).eq('id', true).select()
    expect(config.data).toHaveLength(1)
  })

  test('ni la admin escribe reservas, créditos o roles sin pasar por las funciones', async () => {
    const antes = await foto()
    await admin.api.from('reservas').delete().eq('alumno', beto.id)
    await admin.api.from('movimientos_credito').insert({ alumno: beto.id, mes: '2026-01-01', delta: 5, motivo: 'x' })
    await admin.api.from('perfiles').update({ rol: 'admin' }).eq('id', beto.id)
    expect(await foto()).toEqual(antes)
  })
})
