import { expect, test } from 'vitest'
import { local } from './entorno'

test('Auth responde con la clave pública', async () => {
  const r = await fetch(`${local.API_URL}/auth/v1/health`, { headers: { apikey: local.PUBLISHABLE_KEY } })
  expect(r.status).toBe(200)
})

test('el registro exige confirmar el email', async () => {
  const r = await fetch(`${local.API_URL}/auth/v1/settings`, { headers: { apikey: local.PUBLISHABLE_KEY } })
  expect(await r.json()).toMatchObject({ mailer_autoconfirm: false, disable_signup: false })
})
