import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { NOMBRE_APP } from './marca'

test('el título de index.html usa el nombre de la app', () => {
  expect(readFileSync('index.html', 'utf8')).toContain(`<title>${NOMBRE_APP}</title>`)
})
