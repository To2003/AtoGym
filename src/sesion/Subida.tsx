import { useEffect, useRef, useState } from 'react'
import { NOMBRE_APP } from '../lib/marca'
import { useSesion } from './Sesion'

/** Al entrar bien, la persiana sube y deja ver la app, que ya está cargando abajo. No tapa toques ni demora nada. */
export function Subida() {
  const { estado } = useSesion()
  const estuvoAfuera = useRef(false)
  const [subiendo, setSubiendo] = useState(false)

  useEffect(() => {
    if (estado.tipo === 'afuera') estuvoAfuera.current = true
    if (estado.tipo !== 'adentro' || !estuvoAfuera.current) return
    estuvoAfuera.current = false
    setSubiendo(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [estado.tipo])

  if (!subiendo) return null
  return (
    <div className="subida" aria-hidden="true" onAnimationEnd={() => setSubiendo(false)}>
      <div className="persiana"><span className="pintada">{NOMBRE_APP}</span></div>
    </div>
  )
}
