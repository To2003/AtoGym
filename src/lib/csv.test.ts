import { expect, test } from 'vitest'
import { aCsv } from './csv'

const celda = (valor: string | number | null) => aCsv([valor], { a: (v) => v }).split('\r\n').slice(1, -1).join('\r\n')

test('títulos, marca de UTF-8, punto y coma y acentos', () => {
  expect(aCsv([{ n: 'Muñoz', c: 3 }], { Nombre: (f) => f.n, Créditos: (f) => f.c })).toBe('\uFEFFNombre;Créditos\r\nMuñoz;3\r\n')
})

test('escapa separadores, comillas y saltos de línea', () => {
  expect(celda('a;b')).toBe('"a;b"')
  expect(celda('la "Pocha"')).toBe('"la ""Pocha"""')
  expect(celda('uno\ndos')).toBe('"uno\ndos"')
  expect(celda(null)).toBe('')
})

test('lo que parece fórmula queda como texto', () => {
  for (const malo of ['=1+1', '+54 11', '-3', '@SUMA(A1)', '\t=1', ' =1']) expect(celda(malo)).toBe(`'${malo}`)
  expect(celda('=A1;"x"')).toBe(`"'=A1;""x"""`)
  expect(celda(-3)).toBe('-3')
})
