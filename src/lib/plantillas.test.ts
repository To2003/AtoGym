import { expect, test } from 'vitest'
import { NOMBRE_APP as EN_EMAILS, redactar, type Aviso } from '../../supabase/functions/enviar-notificaciones/plantillas'
import { NOMBRE_APP } from './marca'

const clase = { actividad: 'Yoga', inicio: '2026-03-12T21:00:00+00:00', profe: 'Caro' }
const aviso = (tipo: string, datos: Partial<Aviso['datos']> = {}): Aviso => ({ id: '1', tipo, nombre: 'Ana', email: 'a@test.local', datos: { clases: [clase], ...datos } })
const texto = (a: Aviso) => redactar(a, 'https://ato.test/').texto

test('los emails y la app usan el mismo nombre', () => expect(EN_EMAILS).toBe(NOMBRE_APP))

test('todos los tipos dicen qué clase es, en hora argentina, y enlazan a la app', () => {
  for (const tipo of ['reserva_confirmada', 'clase_cancelada', 'clase_modificada', 'movido_por_admin', 'entro_desde_espera', 'lugar_liberado']) {
    expect(texto(aviso(tipo, { motivo: 'Feriado' }))).toMatch(/Yoga, jueves 12 de marzo a las 18:00, con Caro[^]*https:\/\/ato\.test\/(agenda)?\n/)
  }
})

test('cuenta lo que cambió', () => {
  expect(texto(aviso('clase_cancelada', { motivo: 'Feriado' }))).toContain('Motivo: Feriado.')
  const movida = texto(aviso('clase_modificada', { clases: [{ ...clase, inicio_anterior: '2026-03-12T20:00:00Z' }] }))
  expect(movida).toContain('antes era jueves 12 de marzo a las 17:00')
  expect(movida).toContain('cancelar no te cuesta nada')
  expect(texto(aviso('clase_modificada', { clases: [{ ...clase, inicio_anterior: '2026-03-12T21:00:00Z' }] }))).not.toContain('cancelar no te cuesta')
  expect(redactar(aviso('reserva_confirmada', { anterior: { ...clase, actividad: 'Spinning' } }), 'x').asunto).toBe('Cambiaste de clase')
})

test('escapa todo lo que viene de afuera', () => {
  const { html } = redactar({ ...aviso('clase_cancelada', { motivo: '<script>x</script>', clases: [{ ...clase, actividad: '"><img src=x>' }] }), nombre: '<b>' }, 'https://ato.test')
  expect(html).not.toMatch(/<script|<img|<b>/)
})
