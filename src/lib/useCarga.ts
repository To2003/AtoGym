import { useCallback, useEffect, useRef, useState } from 'react'
import { codigoDe, type Codigo } from './pedidos'

export type Carga<T> = { tipo: 'cargando' } | { tipo: 'error'; codigo: Codigo } | { tipo: 'listo'; datos: T }

/** Carga al montar. `traer` tiene que ser estable (definida afuera o con useCallback). */
export function useCarga<T>(traer: () => Promise<T>) {
  const [carga, setCarga] = useState<Carga<T>>({ tipo: 'cargando' })
  const pedido = useRef(0)
  const recargar = useCallback(async () => {
    const n = ++pedido.current
    let nueva: Carga<T>
    try {
      nueva = { tipo: 'listo', datos: await traer() }
    } catch (error) {
      nueva = { tipo: 'error', codigo: codigoDe(error) }
    }
    if (n === pedido.current) setCarga(nueva)
  }, [traer])
  const reintentar = useCallback(() => {
    setCarga({ tipo: 'cargando' })
    void recargar()
  }, [recargar])
  useEffect(() => void recargar(), [recargar])
  return { carga, recargar, reintentar }
}
