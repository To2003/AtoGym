import { expect, test } from 'vitest'
import { cuando, diaDe, fechaLarga, horaDe, sumarDias } from './fechas'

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
