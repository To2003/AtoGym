import { expect, test } from '@playwright/test'
import { CLAVE, cuentaLista, db, emailNuevo, enPerfil, enlaceDelEmail, entrar, registrar } from './ayudas'

test.afterAll(async () => {
  await db.query(`delete from auth.users where email like 'e2e-%@test.local'`)
  await db.end()
})

test('registro, confirmación y cuenta pendiente', async ({ page }) => {
  const email = emailNuevo()
  await registrar(page, email)
  await expect(page.getByRole('heading', { name: 'Revisá tu email' })).toBeVisible()
  await page.goto(await enlaceDelEmail(email))
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await expect(page.getByText('Tu cuenta está pendiente')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  const { rows } = await db.query(
    'select nombre, apellido, telefono, rol from public.perfiles p join auth.users u using (id) where u.email = $1', [email])
  expect(rows).toEqual([{ nombre: 'Ana', apellido: 'Paz', telefono: '11 1234 5678', rol: 'alumno' }])
})

test('entrar sin confirmar ofrece otro email, y el enlace nuevo sirve', async ({ page }) => {
  const email = emailNuevo()
  await registrar(page, email)
  await enlaceDelEmail(email)
  await entrar(page, email)
  await expect(page.getByRole('alert')).toContainText('Todavía no confirmaste')
  await page.waitForTimeout(1100) // Auth pide 1 s entre emails en local
  await page.getByRole('button', { name: 'Mandame otro email' }).click()
  await expect(page.getByRole('status')).toContainText('Listo')
  await page.goto(await enlaceDelEmail(email, 2))
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
})

test('un enlace vencido lo explica y ofrece otro', async ({ page }) => {
  const email = emailNuevo()
  await registrar(page, email)
  const enlace = await enlaceDelEmail(email)
  await db.query(`update auth.users set confirmation_sent_at = now() - interval '2 days' where email = $1`, [email])
  await page.goto(enlace)
  await expect(page.getByRole('alert')).toContainText('Ese enlace venció')
  await page.getByLabel('Email para confirmar').fill(email)
  await page.getByRole('button', { name: 'Mandame otro email' }).click()
  await expect(page.getByRole('status')).toContainText('Listo')
  await page.goto(await enlaceDelEmail(email, 2))
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
})

test('email ya usado', async ({ page }) => {
  const email = await cuentaLista(page)
  await registrar(page, email)
  await expect(page.getByRole('alert')).toContainText('Ya hay una cuenta con ese email')
})

test('clave equivocada', async ({ page }) => {
  await entrar(page, emailNuevo(), 'otra-clave-1')
  await expect(page.getByRole('alert')).toContainText('no coinciden')
})

test('recuperar la clave', async ({ page }) => {
  const email = await cuentaLista(page)
  await page.goto('/recuperar')
  await page.getByLabel('Email').fill(email)
  await page.waitForTimeout(1100)
  await page.getByRole('button', { name: 'Mandame el enlace' }).click()
  await expect(page.getByRole('status')).toContainText('te mandamos un enlace')
  const enlace = await enlaceDelEmail(email, 2)
  await page.goto(enlace)
  await page.getByLabel('Clave nueva').fill('clave-distinta-2')
  await page.getByRole('button', { name: 'Guardar clave' }).click()
  await page.getByRole('button', { name: 'Salir' }).click()
  await entrar(page, email, 'clave-distinta-2')
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.getByRole('button', { name: 'Salir' }).click()
  await expect(page).toHaveURL(/\/entrar/)
  await page.goto(enlace)
  await expect(page.getByRole('heading', { name: 'Ese enlace ya no sirve' })).toBeVisible()
})

test('una cuenta dada de baja no entra', async ({ page }) => {
  const email = await cuentaLista(page)
  await enPerfil(email, 'activo = false')
  await entrar(page, email, CLAVE)
  await expect(page.getByRole('alert')).toContainText('dada de baja')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Entrá a Ato' })).toBeVisible()
})

test('/admin es solo para la admin', async ({ page }) => {
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/entrar/)
  const email = await cuentaLista(page)
  await entrar(page, email)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await enPerfil(email, `rol = 'admin'`)
  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Panel' })).toBeVisible()
})

test('si la base no responde, lo dice y deja reintentar', async ({ page }) => {
  const email = await cuentaLista(page)
  await page.route('**/rest/v1/perfiles*', (r) => r.abort())
  await entrar(page, email)
  await expect(page.getByRole('heading', { name: 'No pudimos cargar tus datos' })).toBeVisible({ timeout: 20_000 })
  await page.unroute('**/rest/v1/perfiles*')
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
})
