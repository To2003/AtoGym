import { expect, test, type Page } from '@playwright/test'
import { alumno } from './ayudas'

test('sin sesión, la raíz muestra la página pública con sus dos caminos a la vista', async ({ page }) => {
  await page.goto('/')
  const hero = page.locator('.hero')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(hero.getByRole('link', { name: 'Quiero empezar' })).toBeInViewport({ ratio: 1 })
  await expect(hero.getByRole('link', { name: 'Ya entreno acá' })).toBeInViewport({ ratio: 1 })
  await hero.getByRole('link', { name: 'Quiero empezar' }).click()
  await expect(page).toHaveURL(/\/registro/)
  await page.goBack()
  await page.locator('.hero').getByRole('link', { name: 'Ya entreno acá' }).click()
  await expect(page).toHaveURL(/\/entrar/)
})

test('elegir el plan carga la barra y arma el mensaje', async ({ page }) => {
  await page.goto('/')
  const planes = page.locator('.planes')
  for (const [boton, pares, veces] of [['1 clase', 1, 'una vez'], ['3 clases', 3, 'tres veces']] as const) {
    await planes.getByRole('button', { name: boton }).click()
    await expect(planes.getByRole('button', { name: boton })).toHaveAttribute('aria-pressed', 'true')
    await expect(planes.locator('.par[data-estado="fuiste"]')).toHaveCount(pares)
    await expect(planes.getByRole('status')).toContainText(`${veces} por semana`)
    const enlace = await planes.getByRole('link', { name: 'Mandar por WhatsApp' }).getAttribute('href')
    expect(new URL(enlace!).searchParams.get('text')).toContain(`${veces} por semana`)
  }
})

test('con sesión, la raíz es el inicio del alumno y nunca muestra la página pública', async ({ page }) => {
  await alumno(page)
  await page.addInitScript(() => {
    new MutationObserver(() => { if (document.querySelector('.landing')) document.documentElement.dataset.landing = 'si' })
      .observe(document, { childList: true, subtree: true })
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await expect(page.locator('html[data-landing]')).toHaveCount(0)
})

test('la app instalada sin sesión va a entrar', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window)
    window.matchMedia = (consulta) => consulta.includes('standalone') ? { ...original(consulta), matches: true } : original(consulta)
  })
  await page.goto('/')
  await expect(page).toHaveURL(/\/entrar/)
})

test.describe('con movimiento', () => {
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'no-preference' }))

  const opacidad = (page: Page, que: string) =>
    page.locator(que).last().evaluate((e) => Number(getComputedStyle(e).opacity))

  test('al bajar, la persiana sube y los discos quedan puestos en la barra', async ({ page }) => {
    await page.goto('/')
    const persiana = page.locator('.hero .persiana')
    await expect(page.locator('.hero').getByRole('link', { name: 'Quiero empezar' })).toBeInViewport({ ratio: 1 })
    // GSAP ya tomó la persiana.
    await expect(persiana).toHaveAttribute('style', /translate/)
    expect(await opacidad(page, '.hero .solido')).toBe(0)
    await page.evaluate(() => window.scrollTo(0, document.querySelector<HTMLElement>('.pista')!.offsetHeight - window.innerHeight))
    await expect.poll(() => opacidad(page, '.hero .solido')).toBe(1)
    await expect.poll(() => opacidad(page, '.hero .traba')).toBe(1)
    await expect(persiana).not.toBeInViewport()
    await expect(page.locator('.hero').getByRole('link', { name: 'Quiero empezar' })).toBeInViewport({ ratio: 1 })
  })

  test('si las animaciones no se bajan, la página queda completa', async ({ page }) => {
    await page.route(/animar/, (ruta) => ruta.abort())
    await page.goto('/')
    await expect(page.locator('.landing')).not.toHaveAttribute('data-animada')
    await expect.poll(() => opacidad(page, '.hero .solido')).toBe(1)
  })
})

test('con movimiento reducido no se bajan las animaciones y la barra ya está cargada', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const pedidos: string[] = []
  page.on('request', (p) => pedidos.push(p.url()))
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('.landing')).not.toHaveAttribute('data-animada')
  expect(pedidos.filter((u) => /gsap|animar/.test(u))).toEqual([])
})
