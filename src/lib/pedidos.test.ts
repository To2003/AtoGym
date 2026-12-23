import { expect, test, vi } from 'vitest'
import { codigoDe, pedir } from './pedidos'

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
