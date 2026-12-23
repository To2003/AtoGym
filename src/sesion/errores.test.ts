import { expect, test } from 'vitest'
import { mensajeDeAuth } from './errores'

test('traduce los errores conocidos', () => {
  expect(mensajeDeAuth({ code: 'invalid_credentials' })).toContain('no coinciden')
})
test('sin conexión lo dice', () => {
  expect(mensajeDeAuth({ name: 'AuthRetryableFetchError' })).toContain('internet')
})
test('un error desconocido no muestra texto técnico', () => {
  expect(mensajeDeAuth({ code: 'raro' })).toBe('Algo falló de nuestro lado. Probá de nuevo en un rato.')
})
