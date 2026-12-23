import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router'
import { Agenda } from './alumno/Agenda'
import { Fijos } from './alumno/Fijos'
import { Historial } from './alumno/Historial'
import { Inicio } from './alumno/Inicio'
import { Marco } from './alumno/Marco'
import { MiPerfil } from './alumno/MiPerfil'
import { Pantalla } from './componentes/basicos'
import { Guarda } from './sesion/Guardas'
import { Entrar, NuevaClave, Recuperar, Registro } from './sesion/pantallas'
import { ProveedorSesion } from './sesion/Sesion'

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
            <Route element={<Marco />}>
              <Route index element={<Inicio />} />
              <Route path="/agenda" element={<Agenda />} />
              <Route path="/fijos" element={<Fijos />} />
              <Route path="/historial" element={<Historial />} />
              <Route path="/perfil" element={<MiPerfil />} />
            </Route>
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

/** Provisoria: el panel real se hace en H6. */
function Admin() {
  return <Pantalla titulo="Panel"><Link to="/" className="enlace">Volver</Link></Pantalla>
}
