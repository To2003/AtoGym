import { devices, expect, test } from '@playwright/test'
import { alumno } from './ayudas'

test('el manifest y sus íconos existen', async ({ request }) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ display: 'standalone', id: '/', start_url: '/entrar' })
  for (const { src } of [...manifest.icons, { src: '/apple-touch-icon.png' }]) {
    expect((await request.get(src)).headers()['content-type']).toBe('image/png')
  }
})

test.describe('en iPhone', () => {
  test.use({ userAgent: devices['iPhone 15'].userAgent })
  test('el perfil explica cómo agregarla a inicio', async ({ page }) => {
    await alumno(page)
    await page.goto('/perfil')
    await expect(page.getByRole('heading', { name: 'Tené la app a mano' })).toBeVisible()
    await expect(page.getByText('Agregar a inicio')).toBeVisible()
  })
})

test('si el navegador deja instalar, ofrece el botón', async ({ page }) => {
  await alumno(page)
  await page.goto('/perfil')
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible()
  await expect(page.getByText('Tené la app a mano')).toHaveCount(0)
  await page.evaluate(() => {
    const evento = Object.assign(new Event('beforeinstallprompt'), { prompt: async () => { document.title = 'instalando' } })
    window.dispatchEvent(evento)
  })
  await page.getByRole('button', { name: 'Instalar en este dispositivo' }).click()
  await expect(page).toHaveTitle('instalando')
  await expect(page.getByText('Tené la app a mano')).toHaveCount(0)
})
