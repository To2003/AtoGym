import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { NOMBRE_APP } from '../lib/marca'
import { Actividades } from './Actividades'
import { Agenda } from './Agenda'
import { Alumnos } from './Alumnos'
import { ContextoAviso } from './aviso'
import { Config } from './Config'
import { Ficha } from './Ficha'
import { Horarios } from './Horarios'
import { Hoy } from './Hoy'

const SECCIONES = [
  ['/admin', 'Hoy'], ['/admin/agenda', 'Agenda'], ['/admin/alumnos', 'Alumnos'],
  ['/admin/horarios', 'Horarios'], ['/admin/actividades', 'Actividades'], ['/admin/config', 'Configuración'],
] as const

export default function Panel() {
  const { pathname } = useLocation()
  const [aviso, setAviso] = useState('')
  const reloj = useRef(0)
  const menu = useRef<HTMLElement>(null)
  const avisar = useCallback((texto: string) => {
    window.clearTimeout(reloj.current)
    setAviso(texto)
    reloj.current = window.setTimeout(() => setAviso(''), 4000)
  }, [])
  useEffect(() => {
    void window.scrollTo(0, 0)
    // En el celular el menú se desliza: que se vea dónde está.
    const actual = menu.current?.querySelector<HTMLElement>('[aria-current]')
    if (menu.current && actual) menu.current.scrollLeft = actual.offsetLeft - (menu.current.clientWidth - actual.offsetWidth) / 2
  }, [pathname])

  return (
    <ContextoAviso value={avisar}>
      <div className="admin">
        <header className="menu">
          <div className="centro">
            <div className="flex items-center justify-between"><span className="logo">{NOMBRE_APP}</span><Link to="/">Ir a la app</Link></div>
            <nav ref={menu} aria-label="Panel">
              {SECCIONES.map(([ruta, nombre]) => <NavLink key={ruta} to={ruta} end={ruta === '/admin'}>{nombre}</NavLink>)}
            </nav>
          </div>
        </header>
        <main className="centro piso">
          <Routes>
            <Route index element={<Hoy />} />
            <Route path="agenda" element={<Agenda />} />
            <Route path="alumnos" element={<Alumnos />} />
            <Route path="alumnos/:id" element={<Ficha />} />
            <Route path="horarios" element={<Horarios />} />
            <Route path="actividades" element={<Actividades />} />
            <Route path="config" element={<Config />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
        <p role="status" className="aviso-corto" data-visible={aviso ? true : undefined}>{aviso}</p>
      </div>
    </ContextoAviso>
  )
}
