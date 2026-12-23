import { domAnimation, LazyMotion } from 'motion/react'
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { ProveedorDatos } from './Datos'
import { ProveedorHoja } from './Hoja'

const SECCIONES = [
  { ruta: '/', nombre: 'Inicio', icono: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z' },
  { ruta: '/agenda', nombre: 'Agenda', icono: 'M4 6h16v14H4zM4 11h16M8 3v4M16 3v4' },
  { ruta: '/fijos', nombre: 'Fijos', icono: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 7v5l3 3' },
  { ruta: '/historial', nombre: 'Historial', icono: 'M5 6h14M5 12h14M5 18h9' },
]

export function Marco() {
  const { pathname } = useLocation()
  useEffect(() => {
    void window.scrollTo(0, 0)
  }, [pathname])
  return (
    <LazyMotion features={domAnimation} strict>
      <ProveedorDatos>
        <ProveedorHoja>
          <main className="flex-1"><Outlet /></main>
          <nav className="nav" aria-label="Secciones">
            <div>
              {SECCIONES.map((s) => (
                <NavLink key={s.ruta} to={s.ruta} end>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={s.icono} /></svg>{s.nombre}
                </NavLink>
              ))}
            </div>
          </nav>
        </ProveedorHoja>
      </ProveedorDatos>
    </LazyMotion>
  )
}
