import { useState } from 'react'
import { Link } from 'react-router'
import { Campo } from '../componentes/basicos'
import { useCarga } from '../lib/useCarga'
import { alumnos, nombreDe, type Alumno } from './datos'
import { Cargado, coincide, cuotaDe, Titulo } from './piezas'

const FILTROS: Record<string, (a: Alumno) => boolean> = {
  Activos: (a) => a.activo,
  Pendientes: (a) => a.activo && a.estado_cuota === 'pendiente' && a.rol === 'alumno',
  'Con deuda': (a) => a.activo && ['en_gracia', 'vencida'].includes(a.estado_cuota),
  'De baja': (a) => !a.activo,
}

export function Alumnos() {
  const { carga, reintentar } = useCarga(alumnos)
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('Activos')
  return (
    <>
      <Titulo>Alumnos</Titulo>
      <div className="grid gap-3">
        <Campo etiqueta="Buscar por nombre, email o teléfono" name="buscar" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        <div className="filtros" role="group" aria-label="Mostrar">
          {Object.keys(FILTROS).map((f) => <button key={f} type="button" aria-pressed={f === filtro} onClick={() => setFiltro(f)}>{f}</button>)}
        </div>
      </div>
      <Cargado carga={carga} reintentar={reintentar}>
        {(todos) => {
          const lista = todos.filter((a) => FILTROS[filtro]!(a) && coincide(a, busqueda.trim()))
          if (lista.length === 0) return <p>{busqueda.trim() ? 'No encontramos a nadie así en esta lista.' : 'No hay nadie en esta lista.'}</p>
          return (
            <ul className="lista">
              {lista.map((a) => (
                <li key={a.id}>
                  <Link className="item" to={`/admin/alumnos/${a.id}`}>
                    <span className="min-w-0 flex-1"><strong className="block">{nombreDe(a)}</strong><span className={FILTROS['Con deuda']!(a) ? 'alerta' : 'gris'}>{cuotaDe(a)}</span></span>
                    <span className="gris">{a.rol === 'admin' ? 'Admin' : a.plan && `Plan ${a.plan}`}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }}
      </Cargado>
    </>
  )
}
