import { execFileSync } from 'node:child_process'
import { expect, type Page } from '@playwright/test'
import pg from 'pg'

const estado = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' }))
const CASILLA = 'http://127.0.0.1:54324/api/v1'
export const db = new pg.Pool({ connectionString: estado.DB_URL, allowExitOnIdle: true })
export const CLAVE = 'clave-segura-1'

export const emailNuevo = () => `e2e-${crypto.randomUUID()}@test.local`

/** Espera el email número `cantidad` para esa dirección y devuelve el enlace del más nuevo. */
export async function enlaceDelEmail(email: string, cantidad = 1): Promise<string> {
  let mensajes: { ID: string }[] = []
  await expect
    .poll(async () => {
      const r = await fetch(`${CASILLA}/search?query=${encodeURIComponent(`to:"${email}"`)}`)
      mensajes = (await r.json()).messages
      return mensajes.length
    })
    .toBe(cantidad)
  const { HTML } = await (await fetch(`${CASILLA}/message/${mensajes[0]!.ID}`)).json()
  return HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&')
}

export async function registrar(page: Page, email: string) {
  await page.goto('/registro')
  await page.getByLabel('Nombre').fill('Ana')
  await page.getByLabel('Apellido').fill('Paz')
  await page.getByLabel('Teléfono').fill('11 1234 5678')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Clave').fill(CLAVE)
  await page.getByRole('button', { name: 'Registrarme' }).click()
}

export async function entrar(page: Page, email: string, clave = CLAVE) {
  await page.goto('/entrar')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Clave').fill(clave)
  await page.getByRole('button', { name: 'Entrar' }).click()
}

/** Cuenta ya confirmada, con la sesión cerrada. */
export async function cuentaLista(page: Page): Promise<string> {
  const email = emailNuevo()
  await registrar(page, email)
  await page.goto(await enlaceDelEmail(email))
  await salir(page)
  return email
}

export async function salir(page: Page) {
  await page.getByRole('link', { name: 'Tu perfil' }).click()
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page).toHaveURL(/\/entrar/)
}

export const enPerfil = (email: string, cambio: string) =>
  db.query(`update public.perfiles set ${cambio} where id = (select id from auth.users where email = $1)`, [email])

const HABILITADO = 'plan = 3, habilitado_hasta = privado.hoy() + 40'

async function crear(apellido: string, cambio: string) {
  const email = `alumno-${crypto.randomUUID()}@test.local`
  const r = await fetch(`${estado.API_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: estado.SECRET_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: CLAVE, email_confirm: true, user_metadata: { nombre: 'Ana', apellido } }),
  })
  const { id } = await r.json()
  if (cambio) await enPerfil(email, cambio)
  return { id: id as string, email }
}

/** Alumno que existe, sin entrar. */
export const nuevoAlumno = async (apellido: string, cambio = HABILITADO) => (await crear(apellido, cambio)).id

/** Alumno habilitado (o lo que diga `cambio`), ya adentro. No pasa por el registro ni por el email. */
export async function alumno(page: Page, cambio = HABILITADO) {
  const { id, email } = await crear('Paz', cambio)
  await entrar(page, email)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  return id
}

type Clase = { id: string; inicio: string; actividad: string }

/** Clase con una actividad propia (así cada test encuentra la suya), que empieza dentro de `falta`. */
export async function clase(falta: string, cupo = 10): Promise<Clase> {
  const actividad = `E2E ${crypto.randomUUID().slice(0, 8)}`
  const { rows } = await db.query(
    `with a as (insert into public.actividades (nombre, color) values ($1, '#2456e6') returning id)
     insert into public.clases (actividad, inicio, fin, cupo, profe)
     select id, now() + $2::interval, now() + $2::interval + interval '1 hour', $3, 'Leo' from a returning id, inicio`,
    [actividad, falta, cupo])
  return { id: rows[0].id, inicio: rows[0].inicio.toISOString(), actividad }
}

export const reservada = async (c: Clase, alumno: string) =>
  (await db.query(`insert into public.reservas (clase, alumno, origen) values ($1, $2, 'suelta') returning id`, [c.id, alumno])).rows[0].id as string

/** Alguien más ocupa un lugar. */
export const ocupar = (c: Clase) => db.query(
  `with u as (insert into auth.users (id, email) values (gen_random_uuid(), 'alumno-' || gen_random_uuid() || '@test.local') returning id)
   select id from u`).then(({ rows }) => reservada(c, rows[0].id))

/** Al final de toda la corrida: los tests van en paralelo y comparten la base. */
export default async function limpiar() {
  await db.query(`
    create temp table ids as select id from auth.users where email like any (array['alumno-%@test.local', 'e2e-%@test.local']);
    delete from public.movimientos_credito where alumno in (select id from ids);
    delete from public.lista_espera where alumno in (select id from ids);
    delete from public.reservas where alumno in (select id from ids);
    delete from public.turnos_fijos where alumno in (select id from ids);
    delete from public.avisos where autor in (select id from ids);
    delete from public.dias_cerrados where motivo like 'E2E %';
    update public.auditoria set autor = null where autor in (select id from ids);
    delete from public.clases c using public.actividades a where a.id = c.actividad and a.nombre like 'E2E %';
    delete from public.horarios h using public.actividades a where a.id = h.actividad and a.nombre like 'E2E %';
    delete from public.actividades where nombre like 'E2E %';
    delete from auth.users where id in (select id from ids);
    drop table ids`)
  await db.end()
}
