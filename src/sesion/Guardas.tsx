import { Navigate, Outlet } from 'react-router'
import { Boton, Pantalla } from '../componentes/basicos'
import { useSesion } from './Sesion'

type Quien = 'invitado' | 'cuenta' | 'admin'

/** Decide qué pantalla mostrar. La seguridad real está en la base. */
export function Guarda({ quien }: { quien: Quien }) {
  const { estado, reintentar } = useSesion()

  if (estado.tipo === 'cargando') {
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
