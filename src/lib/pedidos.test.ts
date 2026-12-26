import { expect, test, vi } from 'vitest'
import { codigoDe, pedir, pedirTodo } from './pedidos'

const bien = { data: 'ok', error: null, status: 200 }
const mal = (message: string, code = 'P0001', status = 400) => ({ data: null, error: { code, message }, status })
const codigo = (r: ReturnType<typeof mal>) => pedir(async () => r).then(() => 'bien', codigoDe)

test('traduce los errores', async () => {
  expect(await codigo(mal('SIN_CUPO'))).toBe('SIN_CUPO')
  expect(await codigo(mal('algo raro'))).toBe('DESCONOCIDO')
  expect(await codigo(mal('toString'))).toBe('DESCONOCIDO')
  expect(await codigo(mal('TypeError: Failed to fetch', '', 0))).toBe('SIN_CONEXION')
  expect(await codigo(mal('JWT expired', 'PGRST303', 401))).toBe('NO_AUTORIZADO')
})

test('ante un bloqueo cruzado repite una sola vez', async () => {
  const cruce = mal('deadlock detected', '40P01', 500)
  const sale = vi.fn().mockResolvedValueOnce(cruce).mockResolvedValueOnce(bien)
  expect(await pedir(sale)).toBe('ok')
  const noSale = vi.fn().mockResolvedValue(cruce)
  await expect(pedir(noSale)).rejects.toThrow('DESCONOCIDO')
  expect(noSale).toHaveBeenCalledTimes(2)
})

test('guarda el segundo motivo y traduce lo que rechaza la tabla', async () => {
  const r = { data: null, error: { code: 'P0001', message: 'LIMITE_SEMANAL', details: 'SIN_CUPO' }, status: 400 }
  await expect(pedir(async () => r)).rejects.toMatchObject({ codigo: 'LIMITE_SEMANAL', detalle: 'SIN_CUPO' })
  expect(await codigo(mal('duplicate key value', '23505', 409))).toBe('YA_EXISTE')
  expect(await codigo(mal('violates foreign key', '23503', 409))).toBe('TIENE_HISTORIAL')
})

test('pide de a mil hasta traer todo', async () => {
  const todas = Array.from({ length: 2300 }, (_, i) => i)
  const pagina = vi.fn(async (a: number, b: number) => ({ data: todas.slice(a, b + 1), error: null, status: 200 }))
  expect(await pedirTodo(pagina)).toEqual(todas)
  expect(pagina).toHaveBeenCalledTimes(3)
})
