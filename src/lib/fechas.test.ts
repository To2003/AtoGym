import { expect, test } from 'vitest'
import { comienzoDe, cuando, diaDe, fechaLarga, finDeMes, horaDe, sumarDias, lunesDe } from './fechas'

test('usa la hora argentina', () => {
  expect(horaDe('2026-03-12T21:00:00Z')).toBe('18:00')
  expect(horaDe('2026-03-12T03:30:00Z')).toBe('00:30')
  expect(diaDe('2026-03-12T02:59:00Z')).toBe('2026-03-11')
})

test('nombra los días', () => {
  expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
  expect(cuando('2026-03-11', '2026-03-11')).toBe('hoy')
  expect(cuando('2026-03-12', '2026-03-11')).toBe('mañana')
  expect(cuando('2026-03-13', '2026-03-11')).toBe('viernes 13')
  expect(fechaLarga('2026-12-31')).toBe('31 de diciembre')
})

test('límites de día y de mes', () => {
  expect(diaDe(comienzoDe('2026-03-12'))).toBe('2026-03-12')
  expect(horaDe(comienzoDe('2026-03-12'))).toBe('00:00')
  expect(finDeMes('2028-02-03')).toBe('2028-02-29')
  expect(finDeMes('2026-12-31')).toBe('2026-12-31')
})

test('la semana empieza el lunes', () => {
  expect(lunesDe('2026-12-28')).toBe('2026-12-28')
  expect(lunesDe('2026-12-30')).toBe('2026-12-28')
  expect(lunesDe('2027-01-03')).toBe('2026-12-28')
  expect(lunesDe('2027-01-04')).toBe('2027-01-04')
})
