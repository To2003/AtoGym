import { expect, test, type Page } from '@playwright/test'
import { diaDe, diaSemana, fechaLarga, horaDe } from '../src/lib/fechas'
import { alumno, clase, db, ocupar, reservada } from './ayudas'

type Clase = Awaited<ReturnType<typeof clase>>


const botonDia = (page: Page, c: Clase) => {
  const dia = diaDe(c.inicio)
  return page.getByRole('button', { name: `${diaSemana(dia)} ${fechaLarga(dia)}` })
}
const tarjeta = (page: Page, c: Clase) => page.getByRole('listitem').getByRole('button').filter({ hasText: c.actividad })
const verEnAgenda = (page: Page, c: Clase) => page.goto(`/agenda?dia=${diaDe(c.inicio)}`)
const estado = async (reserva: string) =>
  (await db.query('select estado, ocupa_semana from public.reservas where id = $1', [reserva])).rows[0]

test('reserva en 3 toques desde el inicio', async ({ page }) => {
  const c = await clase('60 hours', 2)
  await alumno(page)
  await botonDia(page, c).click()
  await expect(tarjeta(page, c)).toContainText('Quedan 2 lugares')
  await tarjeta(page, c).click()
  await expect(page.getByRole('dialog')).toContainText('Llevás 0 de 3 clases')
  await page.getByRole('button', { name: 'Reservar', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Listo, tenés tu lugar')
  await expect(page.getByRole('dialog')).toBeHidden()
  // El disco entró en la barra de esa semana.
  await expect(page.locator('dialog .par[data-estado="reservada"]')).toHaveCount(1)
  await expect(page.locator('dialog .par[data-estado="libre"]')).toHaveCount(2)
  await expect(tarjeta(page, c)).toContainText('Tenés tu lugar')
  await expect(tarjeta(page, c)).toHaveAttribute('data-mia')
  await expect(tarjeta(page, c).locator('.marca')).toHaveCSS('opacity', '1')
  await expect(tarjeta(page, c).locator('.marca')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await expect(tarjeta(page, c).locator('.lugares b')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
  await page.getByRole('link', { name: 'Inicio' }).click()
  await expect(page.locator('header')).toContainText(c.actividad)
  await expect(page.getByRole('heading', { name: horaDe(c.inicio) })).toBeVisible()
})

test('cancelar muestra el costo antes, borra las rayas y queda en el historial', async ({ page }) => {
  const c = await clase('10 hours')
  const reserva = await reservada(c, await alumno(page))
  await page.reload()
  await expect(page.getByRole('img', { name: '4 de 4 créditos' })).toBeVisible()
  await page.getByRole('button', { name: 'Cambiar o cancelar' }).click()
  await expect(page.getByRole('dialog')).toContainText('Cancelar o cambiar cuesta 2 créditos')
  await expect(page.getByRole('dialog')).toContainText('Después te quedan 2 créditos')
  expect(await estado(reserva)).toEqual({ estado: 'reservada', ocupa_semana: true })
  await page.getByRole('button', { name: 'Cancelar y usar 2 créditos' }).click()
  await expect(page.getByRole('status')).toContainText('Clase cancelada. Te quedan 2 créditos.')
  await expect(page.getByRole('img', { name: '2 de 4 créditos' }).locator('[data-queda]')).toHaveCount(2)
  await expect(page.locator('dialog .par[data-estado="libre"]')).toHaveCount(3)
  expect(await estado(reserva)).toEqual({ estado: 'cancelada', ocupa_semana: false })
  await page.getByRole('link', { name: 'Historial' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Cancelación de clase' })).toContainText('−2')
  await expect(page.getByRole('listitem').filter({ hasText: c.actividad }).last()).toContainText('Cancelada')
})

test('cambiar una clase por otra', async ({ page }) => {
  const [a, b] = [await clase('30 hours'), await clase('31 hours')]
  const reserva = await reservada(a, await alumno(page))
  await verEnAgenda(page, a)
  await tarjeta(page, a).click()
  await page.getByRole('button', { name: 'Cambiar por otra clase' }).click()
  await expect(page.getByText(`¿Por cuál cambiás ${a.actividad}`)).toBeVisible()
  if (diaDe(a.inicio) !== diaDe(b.inicio)) await botonDia(page, b).click()
  await tarjeta(page, b).click()
  await expect(page.getByRole('dialog')).toContainText(`Dejás ${a.actividad}`)
  await expect(page.getByRole('dialog')).toContainText('El cambio cuesta 1 crédito')
  expect((await estado(reserva)).estado).toBe('reservada')
  await page.getByRole('button', { name: 'Cambiarme a esta' }).click()
  await expect(page.getByRole('status')).toContainText('Te quedan 3 créditos')
  await expect(tarjeta(page, b)).toContainText('Tenés tu lugar')
  await expect(page.getByText('¿Por cuál cambiás')).toBeHidden()
  expect((await estado(reserva)).estado).toBe('cancelada')
})

test('la barra de la semana muestra a qué fuiste, qué perdiste y qué te queda', async ({ page }) => {
  const [a, b] = [await clase('-2 minutes'), await clase('-1 minutes')]
  const id = await alumno(page)
  await expect(page.locator('.semana .par[data-estado="libre"]')).toHaveCount(3)
  await expect(page.locator('.semana')).toContainText('Todavía no reservaste')
  await db.query(`update public.reservas set asistencia = 'presente' where id = $1`, [await reservada(a, id)])
  await db.query(`update public.reservas set asistencia = 'ausente' where id = $1`, [await reservada(b, id)])
  await page.reload()
  await expect(page.locator('.semana')).toContainText('Fuiste a 1. Perdiste 1.')
  for (const estado of ['fuiste', 'perdida', 'libre']) {
    await expect(page.locator(`.semana .par[data-estado="${estado}"]`)).toHaveCount(1)
  }
})

test('sin créditos, avisa que pierde la clase antes de cancelar', async ({ page }) => {
  const c = await clase('10 hours')
  const id = await alumno(page)
  const reserva = await reservada(c, id)
  await db.query(`insert into public.movimientos_credito (alumno, mes, delta, motivo)
    values ($1, date_trunc('month', privado.hoy()), -3, 'Ajuste')`, [id])
  await verEnAgenda(page, c)
  await tarjeta(page, c).click()
  await expect(page.getByRole('dialog')).toContainText('no te alcanza')
  await expect(page.getByRole('dialog')).toContainText('perdés esta clase')
  await expect(page.getByRole('button', { name: 'Cambiar por otra clase' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Cancelar y perder la clase' }).click()
  await expect(tarjeta(page, c)).toContainText('cuenta en tu semana')
  expect(await estado(reserva)).toEqual({ estado: 'cancelada', ocupa_semana: true })
})

test('una cuenta pendiente ve la agenda, sin poder reservar', async ({ page }) => {
  const c = await clase('60 hours')
  await alumno(page, '')
  await expect(page.getByRole('heading', { name: 'Tu cuenta está pendiente' })).toBeVisible()
  await botonDia(page, c).click()
  await tarjeta(page, c).click()
  await expect(page.getByRole('dialog')).toContainText('Cuando el gimnasio registre tu pago')
  await expect(page.getByRole('button', { name: 'Reservar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Entendido' }).click()
  await page.getByRole('link', { name: 'Fijos' }).click()
  await expect(page.getByRole('button', { name: 'Guardar turnos fijos' }).or(page.getByText('todavía no cargó horarios'))).toBeVisible()
})

test.describe('con el celular en Madrid', () => {
  test.use({ timezoneId: 'Europe/Madrid' })
  test('muestra el día y la hora de Argentina', async ({ page }) => {
    const c = await clase('60 hours')
    await alumno(page)
    await botonDia(page, c).click()
    expect(await page.evaluate(() => new Date().getTimezoneOffset())).toBeLessThan(0)
    await expect(tarjeta(page, c)).toContainText(horaDe(c.inicio))
    const { rows } = await db.query(
      `select to_char(inicio at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') as hora from public.clases where id = $1`, [c.id])
    expect(horaDe(c.inicio)).toBe(rows[0].hora)
  })
})

test('si se llena justo antes, no festeja y ofrece la espera', async ({ page }) => {
  const c = await clase('60 hours', 1)
  await alumno(page)
  await verEnAgenda(page, c)
  await tarjeta(page, c).click()
  await ocupar(c)
  // Vigila que la tarjeta nunca se haya marcado, ni un instante.
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector('[data-mia]')) document.body.dataset.festejo = 'si'
    }).observe(document.body, { subtree: true, childList: true, attributes: true })
  })
  await page.getByRole('button', { name: 'Reservar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Se llenó recién')
  expect(await page.evaluate(() => document.body.dataset.festejo)).toBeUndefined()
  await page.getByRole('button', { name: 'Anotarme en la espera' }).click()
  await expect(tarjeta(page, c)).toContainText('En espera, puesto 1')
  await tarjeta(page, c).click()
  await page.getByRole('button', { name: 'Salir de la lista de espera' }).click()
  await expect(tarjeta(page, c)).toContainText('Llena')
})

test('turnos fijos: guarda, reserva y dice qué fechas quedaron afuera', async ({ page }) => {
  const actividad = `E2E ${crypto.randomUUID().slice(0, 8)}`
  const { rows } = await db.query(
    `with a as (insert into public.actividades (nombre, color) values ($1, '#0b8f6a') returning id)
     insert into public.horarios (actividad, dia_semana, hora, duracion_min, cupo)
     select id, extract(isodow from privado.hoy() + 3), '18:00', 60, 1 from a returning id`, [actividad])
  await db.query('select privado.generar_clases($1)', [rows[0].id])
  const { rows: clases } = await db.query('select id, inicio from public.clases where horario = $1 order by inicio', [rows[0].id])
  await ocupar({ id: clases[0].id, inicio: '', actividad })
  const id = await alumno(page)
  await page.getByRole('link', { name: 'Fijos' }).click()
  await expect(page.getByText('Elegiste 0 de 3')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar turnos fijos' })).toBeDisabled()
  await page.getByRole('button', { name: actividad }).click()
  await page.getByRole('button', { name: 'Guardar turnos fijos' }).click()
  await expect(page.getByText('en estas fechas no tenés lugar')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'fechas' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText('Elegiste 1 de 3')).toBeVisible()
  const { rows: mias } = await db.query('select 1 from public.reservas where alumno = $1', [id])
  expect(mias).toHaveLength(clases.length - 1)
})

test('sin conexión lo dice, y deja reintentar', async ({ page }) => {
  const c = await clase('60 hours')
  await alumno(page)
  await page.route('**/rest/v1/rpc/*', (r) => r.abort())
  await verEnAgenda(page, c)
  await expect(page.getByRole('alert')).toContainText('No hay conexión')
  await page.unroute('**/rest/v1/rpc/*')
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await tarjeta(page, c).click()
  await page.route('**/rest/v1/rpc/reservar', (r) => r.abort())
  await page.getByRole('button', { name: 'Reservar', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('No hay conexión')
  await expect(tarjeta(page, c)).not.toHaveAttribute('data-mia')
})

test('cartelera, cuota vencida y datos propios', async ({ page }) => {
  const id = await alumno(page, `plan = 2, habilitado_hasta = privado.hoy() - 3, apto_vence = privado.hoy() + 5`)
  await expect(page.getByText('Cartelera')).toHaveCount(0)
  await db.query(`insert into public.avisos (titulo, texto, visible_hasta, autor) values ('E2E cerramos', 'El lunes no abrimos', privado.hoy(), $1)`, [id])
  await page.reload()
  await expect(page.getByText('E2E cerramos')).toBeVisible()
  await expect(page.getByText('Tu cuota venció el')).toBeVisible()
  await expect(page.getByText('Tu apto médico vence el')).toBeVisible()
  await page.getByRole('link', { name: 'Tu perfil' }).click()
  await page.getByLabel('Nombre').fill('Anita')
  await page.getByRole('button', { name: 'Guardar datos' }).click()
  await expect(page.getByRole('status')).toContainText('Datos guardados')
  await page.getByRole('link', { name: 'Inicio' }).click()
  await expect(page.getByRole('heading', { name: 'Hola, Anita' })).toBeVisible()
})

/** Reserva y cancela anotando toda animación que mueva algo. Devuelve qué elementos se movieron. */
async function movimientos(page: Page) {
  await page.addInitScript(() => {
    const vistos = new Set<string>()
    Object.assign(window, { vistos })
    const mirar = () => {
      for (const a of document.getAnimations()) {
        const efecto = a.effect as KeyframeEffect
        const valores = efecto.getKeyframes().map((k) => String(k.transform ?? 'none'))
        if (valores.some((v) => v !== 'none')) vistos.add((efecto.target as Element).getAttribute('class') ?? '')
      }
      requestAnimationFrame(mirar)
    }
    mirar()
  })
  const [a, b] = [await clase('10 hours'), await clase('60 hours')]
  await reservada(a, await alumno(page))
  await verEnAgenda(page, b)
  await tarjeta(page, b).click()
  await page.getByRole('button', { name: 'Reservar', exact: true }).click()
  await expect(tarjeta(page, b)).toContainText('Tenés tu lugar')
  await botonDia(page, a).click()
  await tarjeta(page, a).click()
  await page.getByRole('button', { name: 'Cancelar y usar 2 créditos' }).click()
  await expect(page.getByRole('status')).toContainText('Te quedan 2 créditos')
  return page.evaluate(() => [...(window as unknown as { vistos: Set<string> }).vistos])
}

test('al confirmar, se mueven la tarjeta y los discos', async ({ page }) => {
  expect(await movimientos(page)).toEqual(expect.arrayContaining(['marca', 'contorno', 'hoja']))
})

test.describe('con movimiento reducido', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  test('nada se desplaza', async ({ page }) => {
    expect(await movimientos(page)).toEqual([])
  })
})
