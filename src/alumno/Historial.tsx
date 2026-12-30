import { useCallback } from 'react'
import { DisquitoDe, type EstadoDisco } from '../componentes/garage'
import { diaCorto, diaDe, fechaLarga, horaDe, hoy, mayuscula, numeroDe } from '../lib/fechas'
import { pedir } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import { useCarga } from '../lib/useCarga'
import { usePerfil } from '../sesion/Sesion'
import { Cargando, NoCargo, Pared, Vacio } from './piezas'

// La admin puede leer lo de todos: por eso se filtra siempre por la propia cuenta.
async function traer(alumno: string) {
  const [clases, movimientos] = await Promise.all([
    pedir(() => supabase.from('reservas')
      .select('id, estado, ocupa_semana, asistencia, clase:clases!inner(inicio, cancelada, actividad:actividades!inner(nombre))')
      .eq('alumno', alumno).order('clase(inicio)', { ascending: false }).limit(100)),
    pedir(() => supabase.from('movimientos_credito')
      .select('id, delta, motivo, creado_en, reserva:reservas(clase:clases(inicio, actividad:actividades(nombre)))')
      .eq('alumno', alumno).eq('mes', `${hoy().slice(0, 7)}-01`).order('creado_en', { ascending: false })),
  ])
  const ahora = Date.now()
  return { clases: clases.filter((r) => r.estado === 'cancelada' || new Date(r.clase.inicio).getTime() <= ahora), movimientos }
}

type Reserva = Awaited<ReturnType<typeof traer>>['clases'][number]

function resultado(r: Reserva): string {
  if (r.clase.cancelada) return 'La canceló el gimnasio'
  if (r.estado === 'cancelada') return r.ocupa_semana ? 'Cancelada, contó en tu semana' : 'Cancelada'
  return r.asistencia === 'presente' ? 'Fuiste' : r.asistencia === 'ausente' ? 'Faltaste' : 'Sin asistencia cargada'
}

const discoDe = (r: Reserva): EstadoDisco =>
  r.asistencia === 'presente' ? 'fuiste' : r.asistencia === 'ausente' || (r.estado === 'cancelada' && r.ocupa_semana) ? 'perdida'
    : r.estado === 'cancelada' || r.clase.cancelada ? 'libre' : 'reservada'

export function Historial() {
  const { id } = usePerfil()
  const { carga, reintentar } = useCarga(useCallback(() => traer(id), [id]))
  return (
    <>
      <Pared titulo="Historial"><div className="pb-5" /></Pared>
      <div className="centro piso">
        {carga.tipo === 'cargando' && <Cargando filas={5} />}
        {carga.tipo === 'error' && <NoCargo codigo={carga.codigo} reintentar={reintentar} />}
        {carga.tipo === 'listo' && (
          <>
            <section>
              <h2>Créditos de este mes</h2>
              {carga.datos.movimientos.length === 0 ? <p>No usaste ninguno.</p> : (
                <ul className="lista">
                  {carga.datos.movimientos.map((x) => (
                    <li key={x.id} className="item">
                      <span className="flex-1">
                        <strong className="block">{x.motivo}</strong>
                        <span className="gris">{fechaLarga(diaDe(x.creado_en))}{x.reserva && `, por ${x.reserva.clase.actividad.nombre} del ${numeroDe(diaDe(x.reserva.clase.inicio))} a las ${horaDe(x.reserva.clase.inicio)}`}</span>
                      </span>
                      <span className="hora">{x.delta > 0 ? '+' : '−'}{Math.abs(x.delta)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h2>Clases</h2>
              {carga.datos.clases.length === 0 ? <Vacio>Todavía no hay nada. Acá van a aparecer las clases que tomes y las que canceles.</Vacio> : (
                <ul className="lista">
                  {carga.datos.clases.map((r) => {
                    const dia = diaDe(r.clase.inicio)
                    return (
                      <li key={r.id} className="item">
                        <DisquitoDe estado={discoDe(r)} />
                        <span className="flex-1">
                          <strong className="block">{r.clase.actividad.nombre}</strong>
                          <span className="gris">{mayuscula(diaCorto(dia))} {fechaLarga(dia)}, {horaDe(r.clase.inicio)}</span>
                        </span>
                        <span className="max-w-[45%] text-right">{resultado(r)}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </>
  )
}
