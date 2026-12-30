import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Pantalla } from './componentes/basicos'
import { haySesionGuardada } from './lib/supabase'
import { Guarda } from './sesion/Guardas'
import { Entrar, NuevaClave, Recuperar, Registro } from './sesion/pantallas'
import { ProveedorSesion } from './sesion/Sesion'
import { Subida } from './sesion/Subida'

// El panel se baja aparte: los alumnos no lo necesitan.
const Panel = lazy(() => import('./admin/Panel'))

const alumno = () => import('./alumno/rutas')
const delAlumno = (cual: keyof Awaited<ReturnType<typeof alumno>>) => lazy(async () => ({ default: (await alumno())[cual] }))
const Agenda = delAlumno('Agenda')
const Fijos = delAlumno('Fijos')
const Historial = delAlumno('Historial')
const Inicio = delAlumno('Inicio')
const Marco = delAlumno('Marco')
const MiPerfil = delAlumno('MiPerfil')

// Quien ya entró, o está por entrar, no espera después.
if (haySesionGuardada() || window.location.pathname !== '/') void alumno()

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
            <Route element={<Suspense fallback={<Pantalla titulo="Un segundo…"><p role="status">Estamos cargando tus datos.</p></Pantalla>}><Marco /></Suspense>}>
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
