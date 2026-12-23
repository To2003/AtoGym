import { execFileSync } from 'node:child_process'
import { expect, type Page } from '@playwright/test'
import pg from 'pg'

const estado = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' }))
const CASILLA = 'http://127.0.0.1:54324/api/v1'
export const db = new pg.Pool({ connectionString: estado.DB_URL })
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
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page).toHaveURL(/\/entrar/)
  return email
}

export const enPerfil = (email: string, cambio: string) =>
  db.query(`update public.perfiles set ${cambio} where id = (select id from auth.users where email = $1)`, [email])
