import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router'
import { Boton, Pantalla } from './componentes/basicos'
import { supabase } from './lib/supabase'
import { Guarda } from './sesion/Guardas'
import { Entrar, NuevaClave, Recuperar, Registro } from './sesion/pantallas'
import { ProveedorSesion, usePerfil } from './sesion/Sesion'

export function App() {
  return (
    <BrowserRouter>
      <ProveedorSesion>
        <Routes>
          <Route element={<Guarda quien="invitado" />}>
            <Route path="/entrar" element={<Entrar />} />
            <Route path="/registro" element={<Registro />} />
            <Route path="/recuperar" element={<Recuperar />} />
          </Route>
          <Route path="/nueva-clave" element={<NuevaClave />} />
          <Route element={<Guarda quien="cuenta" />}>
            <Route index element={<Inicio />} />
          </Route>
          <Route element={<Guarda quien="admin" />}>
            <Route path="/admin" element={<Admin />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ProveedorSesion>
    </BrowserRouter>
  )
}

/** Provisoria: la pantalla real se hace en H5. */
function Inicio() {
  const perfil = usePerfil()
  return (
    <Pantalla titulo={`Hola, ${perfil.nombre || 'qué tal'}`}>
      {!perfil.habilitado_hasta && perfil.rol === 'alumno' && (
        <p>Tu cuenta está pendiente. Cuando el gimnasio registre tu pago vas a poder reservar.</p>
      )}
      {perfil.rol === 'admin' && <Link to="/admin" className="font-medium underline underline-offset-4">Ir al panel</Link>}
      <Boton onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Salir</Boton>
    </Pantalla>
  )
}

/** Provisoria: el panel real se hace en H6. */
function Admin() {
  return <Pantalla titulo="Panel"><Link to="/" className="font-medium underline underline-offset-4">Volver</Link></Pantalla>
}
