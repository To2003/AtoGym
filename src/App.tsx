import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Agenda } from './alumno/Agenda'
import { Fijos } from './alumno/Fijos'
import { Historial } from './alumno/Historial'
import { Inicio } from './alumno/Inicio'
import { Marco } from './alumno/Marco'
import { MiPerfil } from './alumno/MiPerfil'
import { Guarda } from './sesion/Guardas'
import { Entrar, NuevaClave, Recuperar, Registro } from './sesion/pantallas'
import { ProveedorSesion } from './sesion/Sesion'
import { Subida } from './sesion/Subida'

// El panel se baja aparte: los alumnos no lo necesitan.
const Panel = lazy(() => import('./admin/Panel'))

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
            <Route path="/admin/*" element={<Suspense fallback={<p role="status" className="centro py-7">Cargando…</p>}><Panel /></Suspense>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Subida />
      </ProveedorSesion>
    </BrowserRouter>
  )
}
