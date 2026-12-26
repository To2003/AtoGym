import { expect, test } from 'vitest'
import { linkWhatsapp } from './whatsapp'

test.each([
  ['011 15-1234-5678', '5491112345678'],
  ['11 1234 5678', '5491112345678'],
  ['+54 9 11 1234-5678', '5491112345678'],
  ['54 11 1234 5678', '5491112345678'],
  ['0054 9 11 1234 5678', '5491112345678'],
  ['(0221) 15 456-7890', '5492214567890'],
  ['02314 15 40-0000', '5492314400000'],
  ['+598 99 123 456', '59899123456'],
])('%s', (telefono, numero) => {
  expect(linkWhatsapp(telefono, 'Hola, ¿todo bien?')).toBe(`https://wa.me/${numero}?text=Hola%2C%20%C2%BFtodo%20bien%3F`)
})

test.each([null, '', 'no tiene', '1234 5678', '15 1234 5678', '11 1234 567', '11 1234 56789'])('%s no sirve', (telefono) => {
  expect(linkWhatsapp(telefono, 'Hola')).toBeNull()
})
