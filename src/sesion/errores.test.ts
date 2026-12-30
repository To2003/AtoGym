import { expect, test } from 'vitest'
import { campoDelError, mensajeDeAuth } from './errores'

test('traduce los errores conocidos', () => {
  expect(mensajeDeAuth({ code: 'invalid_credentials' })).toContain('no coinciden')
})
test('sin conexión lo dice', () => {
  expect(mensajeDeAuth({ name: 'AuthRetryableFetchError' })).toContain('internet')
})
test('un error desconocido no muestra texto técnico', () => {
  expect(mensajeDeAuth({ code: 'raro' })).toBe('Algo falló de nuestro lado. Probá de nuevo en un rato.')
})
test('dice en qué campo va el error, y los generales no van en ninguno', () => {
  expect(campoDelError({ code: 'invalid_credentials' })).toBe('clave')
  expect(campoDelError({ code: 'user_already_exists' })).toBe('email')
  expect(campoDelError({ code: 'over_request_rate_limit' })).toBeUndefined()
  expect(campoDelError(null)).toBeUndefined()
})
