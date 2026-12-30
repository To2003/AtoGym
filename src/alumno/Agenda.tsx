import * as m from 'motion/react-m'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { diaDe, diaSemana, fechaLarga, horaDe, mayuscula } from '../lib/fechas'
import { useDatos } from './Datos'
import { useHoja } from './Hoja'
import { Cargando, NoCargo, Pared, rapido, Tarjeta, TiraDias, useMovimiento, Vacio } from './piezas'

export function Agenda() {
  const { carga, cambiando, reintentar } = useDatos()
  const { abrir } = useHoja()
  const [parametros, setParametros] = useSearchParams()
  const [actividad, setActividad] = useState<string | null>(null)
  const [sentido, setSentido] = useState(0)
  const mover = useMovimiento()

  const datos = carga.tipo === 'listo' ? carga.datos : null
  const original = cambiando ? datos?.clases.find((c) => c.reserva === cambiando) : undefined

  function poner(cambios: Record<string, string | null>) {
    setParametros((previos) => {
      const nuevos = new URLSearchParams(previos)
      for (const [clave, valor] of Object.entries(cambios)) valor === null ? nuevos.delete(clave) : nuevos.set(clave, valor)
      return nuevos
    }, { replace: true })
  }
  // Un enlace viejo: esa reserva ya no está, así que no hay nada que cambiar.
  const cambioViejo = datos !== null && cambiando !== null && !original
  useEffect(() => {
    if (cambioViejo) poner({ cambiar: null })
  })

  if (!datos) {
    return (
      <>
        <Pared titulo="Agenda" />
        <div className="centro piso">
          {carga.tipo === 'error' ? <NoCargo codigo={carga.codigo} reintentar={reintentar} /> : <Cargando filas={4} />}
        </div>
      </>
    )
  }

  const { hoy, clases, resumen } = datos
  const pedido = parametros.get('dia') ?? ''
  const dia = pedido >= hoy && pedido <= resumen.agenda_hasta && !Number.isNaN(Date.parse(pedido)) ? pedido : hoy
  const delDia = clases.filter((c) => diaDe(c.inicio) === dia)
  const visibles = delDia.filter((c) => !actividad || c.actividad === actividad)
  const actividades = [...new Map(clases.map((c) => [c.actividad, c.actividad_nombre]))].sort((a, b) => a[1].localeCompare(b[1]))

  function elegirDia(nuevo: string) {
    setSentido(nuevo > dia ? 1 : nuevo < dia ? -1 : 0)
    poner({ dia: nuevo })
  }

  return (
    <>
      <Pared titulo="Agenda" costado={resumen.plan && delDia[0] && (
        <span><strong>{delDia[0].usadas_semana} de {resumen.plan}</strong> esa semana</span>
      )}>
        <TiraDias desde={hoy} hasta={resumen.agenda_hasta} elegido={dia} alElegir={elegirDia}
          conClase={new Set(clases.filter((c) => c.reserva && !c.cancelada).map((c) => diaDe(c.inicio)))} />
      </Pared>
      {original && (
        <div className="cambiando">
          <div className="centro">
            <p>¿Por cuál cambiás {original.actividad_nombre} del {diaSemana(diaDe(original.inicio))} a las {horaDe(original.inicio)}?</p>
            <button type="button" onClick={() => poner({ cambiar: null })}>No cambiar</button>
          </div>
        </div>
      )}
      <div className="centro piso">
        {actividades.length > 1 && (
          <div className="filtros" role="group" aria-label="Actividad">
            {[[null, 'Todas'] as const, ...actividades].map(([id, nombre]) => (
              <button key={nombre} type="button" aria-pressed={actividad === id} onClick={() => setActividad(id)}>{nombre}</button>
            ))}
          </div>
        )}
        {/* Sin animación de salida: el día nuevo aparece ya y se puede tocar enseguida. */}
        <m.section key={dia} {...mover(`translateX(${sentido * 20}px)`)} {...(sentido === 0 && { initial: false })} transition={rapido(0.2)}>
          <h2>{mayuscula(diaSemana(dia))} {fechaLarga(dia)}</h2>
          {visibles.length > 0 ? (
            <ul className="flex flex-col gap-2.5">
              {visibles.map((c) => <Tarjeta key={c.clase} clase={c} alTocar={() => abrir(c)} />)}
            </ul>
          ) : (
            <Vacio>{delDia.length > 0 ? 'No hay clases de esa actividad este día. Probá con otro o mirá todas.' : 'No hay clases este día. Elegí otro arriba.'}</Vacio>
          )}
        </m.section>
      </div>
    </>
  )
}
