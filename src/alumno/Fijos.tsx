import { useCallback, useState } from 'react'
import { Boton } from '../componentes/basicos'
import { Vano } from '../componentes/garage'
import { cuando, DIAS, diaDe, horaDe, hoy, mayuscula } from '../lib/fechas'
import { codigoDe, mensajeDe, pedir, type Codigo } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import type { Database } from '../lib/tipos-db'
import { useCarga } from '../lib/useCarga'
import { useDatos } from './Datos'
import { useHoja } from './Hoja'
import { Cargando, NoCargo, Pared, Vacio } from './piezas'

type Funciones = Database['public']['Functions']
type Horario = Funciones['horarios_para_fijar']['Returns'][number]
type Afuera = Funciones['guardar_turnos_fijos']['Returns'][number]

const MOTIVOS: Partial<Record<Codigo, string>> = {
  SIN_CUPO: 'está llena',
  LIMITE_SEMANAL: 'ya usaste tus clases de esa semana',
  NO_HABILITADO: 'tu cuota no llega a esa fecha',
}
const traer = () => pedir(() => supabase.rpc('horarios_para_fijar'))

export function Fijos() {
  const { carga: general, recargar: recargarGeneral, reintentar: reintentarGeneral } = useDatos()
  const { carga, recargar, reintentar } = useCarga(traer)
  const todo = useCallback(() => {
    reintentarGeneral()
    reintentar()
  }, [reintentar, reintentarGeneral])

  const falla = carga.tipo === 'error' ? carga : general.tipo === 'error' ? general : null
  const resumen = general.tipo === 'listo' ? general.datos.resumen : null
  return (
    <>
      <Pared titulo="Turnos fijos"><p className="mt-2 pb-5">Te guardamos el lugar en estos horarios todas las semanas.</p></Pared>
      <div className="centro piso">
        {falla ? <NoCargo codigo={falla.codigo} reintentar={todo} />
          : carga.tipo !== 'listo' || !resumen ? <Cargando filas={5} />
            : carga.datos.length === 0 ? <Vacio>El gimnasio todavía no cargó horarios. Volvé a mirar en unos días.</Vacio>
              : <Eleccion horarios={carga.datos} plan={resumen.plan} habilitado={['al_dia', 'en_gracia'].includes(resumen.estado_cuota)}
                  alGuardar={async () => { await Promise.all([recargar(), recargarGeneral(null)]) }} />}
      </div>
    </>
  )
}

type EleccionProps = { horarios: Horario[]; plan: number | null; habilitado: boolean; alGuardar: () => Promise<void> }

function Eleccion({ horarios, plan, habilitado, alGuardar }: EleccionProps) {
  const { avisar } = useHoja()
  const mios = horarios.filter((h) => h.mio).map((h) => h.horario)
  const [cambios, setCambios] = useState<string[] | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<Codigo | null>(null)
  const [afuera, setAfuera] = useState<Afuera[]>([])
  const elegidos = cambios ?? mios
  const completo = elegidos.length >= (plan ?? 0)
  const igual = elegidos.length === mios.length && elegidos.every((id) => mios.includes(id))

  function tocar(id: string) {
    setAfuera([])
    setError(null)
    setCambios(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id])
  }

  async function guardar() {
    setEnviando(true)
    setError(null)
    try {
      setAfuera(await pedir(() => supabase.rpc('guardar_turnos_fijos', { p_horarios: elegidos })))
      await alGuardar()
      setCambios(null)
      avisar('Turnos fijos guardados.')
    } catch (e) {
      setError(codigoDe(e))
      await alGuardar()
    }
    setEnviando(false)
  }

  return (
    <>
      {!habilitado && <p className="cartel">Vas a poder elegir turnos fijos cuando el gimnasio registre tu pago.</p>}
      {habilitado && plan && <Vano bajo discos={Array.from({ length: Math.max(plan, elegidos.length) }, (_, i) => (i < elegidos.length ? 'reservada' : 'libre'))} />}
      {habilitado && <p>Elegiste <strong>{elegidos.length} de {plan}</strong>.{completo && ' Para sumar otro, sacá uno.'}</p>}
      <ul className="lista">
        {horarios.map((h) => {
          const puesto = elegidos.includes(h.horario)
          const cerrado = !puesto && (!habilitado || completo || (h.lugares === 0 && !h.mio))
          return (
            <li key={h.horario}>
              <button type="button" className="item" aria-pressed={puesto} disabled={cerrado || enviando} onClick={() => tocar(h.horario)}>
                <span className="flex-1">
                  <strong className="block">{DIAS[h.dia_semana - 1]} {h.hora.slice(0, 5)}</strong>
                  <span className="gris">
                    {h.actividad}{h.profe && ` con ${h.profe}`}. {h.lugares === 0 ? 'Sin lugares' : h.lugares === 1 ? 'Queda 1 lugar' : `Quedan ${h.lugares} lugares`}
                  </span>
                </span>
                <span className="tic" aria-hidden="true">{puesto && '✓'}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="alerta">{error === 'SIN_CUPO' ? 'Uno de esos horarios se llenó recién. No cambiamos nada: elegí otro.' : mensajeDe(error)}</p>}
      {afuera.length > 0 && (
        <div role="status" className="cartel">
          <strong>Guardado, pero en estas fechas no tenés lugar</strong>
          <ul>
            {afuera.map((a) => (
              <li key={a.clase}>{mayuscula(cuando(diaDe(a.inicio), hoy()))} a las {horaDe(a.inicio)}, {a.actividad}: {MOTIVOS[a.motivo as Codigo] ?? 'no se pudo reservar'}.</li>
            ))}
          </ul>
        </div>
      )}
      {/* Con cambios sin guardar, el botón queda a mano aunque la lista sea larga. */}
      <div className={igual ? 'grid' : 'sticky bottom-20 grid'}>
        <Boton disabled={igual || enviando} onClick={() => void guardar()}>{enviando ? 'Un segundo…' : 'Guardar turnos fijos'}</Boton>
      </div>
      <p className="gris">Cambiarlos no cuesta créditos. Las clases que ya tenés muy cerca quedan como están: esas se cambian una por una.</p>
    </>
  )
}
