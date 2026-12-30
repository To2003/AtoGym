import { AnimatePresence, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { useEffect, useRef, type ReactNode } from 'react'
import { Boton } from '../componentes/basicos'
import { Disco } from '../componentes/garage'
import { cuando, diaCorto, diaDe, diaSemana, fechaLarga, horaDe, numeroDe, sumarDias } from '../lib/fechas'
import { mensajeDe, type Codigo } from '../lib/pedidos'
import type { Clase } from './Datos'

const SALIDA = [0.23, 1, 0.32, 1] as const

/**
 * Estados de una animación que entra o sale por `transform`. Con movimiento reducido queda solo la opacidad.
 * El final se escribe con las mismas funciones: motion interpola 'none' como scale(0).
 */
export function useMovimiento() {
  const quieto = useReducedMotion()
  return (transform: string) => {
    const reposo = transform.replace(/(\w+)\([^)]*\)/g, (_, f: string) => (f === 'scale' ? 'scale(1)' : `${f}(0px)`))
    return {
      initial: { opacity: 0, ...(!quieto && { transform }) },
      animate: { opacity: 1, ...(!quieto && { transform: reposo }) },
    }
  }
}
export const rapido = (duration: number, delay = 0) => ({ duration, delay, ease: SALIDA })

export const creditos = (n: number) => (n === 1 ? '1 crédito' : `${n} créditos`)
export const quedan = (n: number) =>
  n === 0 ? 'No te quedan créditos' : n === 1 ? 'Te queda 1 crédito' : `Te quedan ${n} créditos`

/** Los créditos, marcados con tiza en la pizarra. Al usar uno, la raya se borra. */
export function Pizarra({ saldo, total, children }: { saldo: number; total: number; children?: ReactNode }) {
  return (
    <div className="pizarra">
      <span className="rayas" role="img" aria-label={`${saldo} de ${creditos(total)}`}>
        {Array.from({ length: Math.max(saldo, total) }, (_, i) => <i key={i} data-queda={i < saldo || undefined} />)}
      </span>
      {children}
    </div>
  )
}

/** Cuando no hay nada para mostrar: un disco suelto en el piso y qué hacer. */
export function Vacio({ children }: { children: ReactNode }) {
  return <div className="vacio"><Disco /><p>{children}</p></div>
}

export function TiraDias({ desde, hasta, elegido, conClase, alElegir }: {
  desde: string; hasta: string; elegido?: string; conClase: Set<string>; alElegir: (dia: string) => void
}) {
  const tira = useRef<HTMLDivElement>(null)
  const dias: string[] = []
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) dias.push(dia)
  useEffect(() => {
    const boton = tira.current?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (tira.current && boton) tira.current.scrollLeft = boton.offsetLeft - (tira.current.clientWidth - boton.offsetWidth) / 2
  }, [elegido])
  return (
    <div className="tira" ref={tira} role="group" aria-label="Elegí el día">
      {dias.map((dia) => (
        <button key={dia} type="button" onClick={() => alElegir(dia)} aria-pressed={elegido && dia === elegido ? true : undefined}>
          <span className="sr-only">{`${dia === desde ? 'Hoy, ' : ''}${diaSemana(dia)} ${fechaLarga(dia)}${conClase.has(dia) ? ', tenés clase' : ''}`}</span>
          <span aria-hidden="true">{dia === desde ? 'Hoy' : diaCorto(dia)}<b>{numeroDe(dia)}</b>{conClase.has(dia) && <i />}</span>
        </button>
      ))}
    </div>
  )
}

export const empezo = (c: Clase) => new Date(c.inicio).getTime() <= Date.now()

export function lugaresDe(c: Clase): string {
  return c.libres === 0 ? 'Llena' : c.libres === 1 ? 'Queda 1 lugar' : `Quedan ${c.libres} lugares`
}

function estadoDe(c: Clase): string {
  if (c.cancelada) return 'Cancelada por el gimnasio'
  if (empezo(c)) return c.reserva ? 'Ya empezó, tenías tu lugar' : 'Ya empezó'
  if (c.reserva) return 'Tenés tu lugar'
  if (c.posicion_espera) return `En espera, puesto ${c.posicion_espera}`
  if (c.perdida) return `La cancelaste y cuenta en tu semana. ${lugaresDe(c)}`
  return lugaresDe(c)
}

function Lugares({ clase: c }: { clase: Clase }) {
  const mover = useMovimiento()
  if (c.cupo > 40) return null
  const ocupados = c.cupo - c.libres
  return (
    <span className="lugares" aria-hidden="true">
      {Array.from({ length: c.cupo }, (_, i) => (
        <i key={i} className={i < ocupados ? 'ocupado' : ''}>
          <AnimatePresence initial={false}>
            {c.reserva && i === ocupados - 1 && (
              <m.b {...mover('translateY(-18px) scale(1.6)')} exit={mover('translateY(-12px) scale(1)').initial} transition={rapido(0.3)} />
            )}
          </AnimatePresence>
        </i>
      ))}
    </span>
  )
}

/** Lo mismo que dice el texto, en grande: para elegir sin leer. */
function Sello({ clase: c }: { clase: Clase }) {
  if (empezo(c) && !c.reserva) return null
  const [grande, chico] = c.cancelada ? ['No', 'hay clase']
    : c.reserva ? ['✓', 'tu lugar']
      : c.posicion_espera ? [`${c.posicion_espera}º`, 'en espera']
        : c.libres === 0 ? ['0', 'llena']
          : [c.libres, c.libres === 1 ? 'lugar' : 'lugares']
  return <span className="sello" aria-hidden="true"><b>{grande}</b>{chico}</span>
}

const tipoDe = (c: Clase) => (c.reserva ? 'mia' : c.posicion_espera ? 'espera' : c.libres === 0 || c.cancelada ? 'llena' : 'libre')

export function Tarjeta({ clase: c, alTocar }: { clase: Clase; alTocar: () => void }) {
  const mover = useMovimiento()
  const estado = estadoDe(c)
  return (
    <li>
      <button type="button" className="clase" data-tipo={tipoDe(c)} data-mia={c.reserva ? '' : undefined} disabled={c.cancelada || empezo(c)} onClick={alTocar}
        style={{ '--actividad': c.color } as React.CSSProperties}>
        <AnimatePresence initial={false}>
          {c.reserva && (
            <m.span className="marca" {...mover('translateY(0px) scale(0.96)')}
              exit={{ ...mover('translateY(8px) scale(1)').initial, transition: rapido(0.2) }} transition={rapido(0.24)} />
          )}
        </AnimatePresence>
        <span className="cuerpo">
          <span className="hora">{horaDe(c.inicio)}<i aria-hidden="true" /></span>
          <span className="nombre"><strong>{c.actividad_nombre}</strong>{c.profe && ` con ${c.profe}`}</span>
          <Lugares clase={c} />
          <AnimatePresence initial={false} mode="popLayout">
            <m.span key={c.posicion_espera ? 'espera' : c.reserva ? 'mia' : 'libre'} className="estado"
              {...mover('translateY(6px)')} exit={{ opacity: 0, transition: rapido(0.15) }} transition={rapido(0.2)}>
              {estado}
            </m.span>
          </AnimatePresence>
        </span>
        <Sello clase={c} />
      </button>
    </li>
  )
}

/** "Hoy, con Leo" sin repetir el armado en cada pantalla. */
export const detalleDe = (c: Clase, desde: string) => `${cuando(diaDe(c.inicio), desde)}${c.profe ? `, con ${c.profe}` : ''}`

export function Cargando({ filas = 3 }: { filas?: number }) {
  return (
    <div role="status">
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: filas }, (_, i) => <div key={i} className="hueso" />)}
    </div>
  )
}

export function NoCargo({ codigo, reintentar }: { codigo: Codigo; reintentar: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p className="font-bold">No pudimos cargar esto</p>
      <p>{codigo === 'SIN_CONEXION' ? 'No hay conexión. Revisá internet y probá de nuevo.' : mensajeDe(codigo)}</p>
      <Boton onClick={reintentar}>Reintentar</Boton>
    </div>
  )
}

export function Pared({ titulo, costado, children }: { titulo: ReactNode; costado?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pared">
      <div className="centro">
        <div className="flex items-center justify-between gap-3"><h1 className="titulo">{titulo}</h1>{costado}</div>
        {children}
      </div>
      <div className="riel" />
    </header>
  )
}
