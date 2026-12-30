import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { Boton, Pantalla } from '../componentes/basicos'
import { Landing } from '../landing/Landing'
import { instalada } from '../lib/instalar'
import { haySesionGuardada } from '../lib/supabase'
import { Portal } from './Portal'
import { useSesion } from './Sesion'

type Quien = 'invitado' | 'cuenta' | 'admin'

/** Decide qué pantalla mostrar. La seguridad real está en la base. */
export function Guarda({ quien }: { quien: Quien }) {
  const { estado, reintentar } = useSesion()

  // Mientras entra, el formulario queda donde estaba: no parpadea ni se pierde.
  const mostro = useRef(false)
  useEffect(() => { if (estado.tipo === 'afuera') mostro.current = true }, [estado.tipo])

  // La raíz es la página pública, salvo con sesión o en la app instalada.
  const publica = useLocation().pathname === '/' && !instalada()
  if (publica && (estado.tipo === 'afuera' || (estado.tipo === 'cargando' && !haySesionGuardada()))) return <Landing />

  if (estado.tipo === 'cargando') {
    if (quien === 'invitado') {
      return mostro.current ? <Outlet /> : <Portal titulo="Un segundo…"><p role="status">Estamos cargando tus datos.</p></Portal>
    }
    return <Pantalla titulo="Un segundo…"><p role="status">Estamos cargando tus datos.</p></Pantalla>
  }
  if (estado.tipo === 'error') return <SinDatos reintentar={reintentar} />
  const adentro = estado.tipo === 'adentro'
  if (quien === 'invitado') return adentro ? <Navigate to="/" replace /> : <Outlet />
  if (!adentro) return <Navigate to="/entrar" replace />
  if (quien === 'admin' && estado.perfil.rol !== 'admin') return <Navigate to="/" replace />
  return <Outlet />
}

export function SinDatos({ reintentar }: { reintentar: () => void }) {
  return (
    <Pantalla titulo="No pudimos cargar tus datos">
      <p role="alert">Revisá tu conexión y probá de nuevo.</p>
      <Boton onClick={reintentar}>Reintentar</Boton>
    </Pantalla>
  )
}
