import type { ReactNode } from 'react'
import { NOMBRE_APP } from '../lib/marca'

/** libre: hueco punteado. reservada: disco en contorno. fuiste: disco lleno. perdida: contorno tachado, ocupa lugar igual. */
export type EstadoDisco = 'libre' | 'reservada' | 'fuiste' | 'perdida' | 'oculto'

/** Un disco visto de canto, con sus tres dibujos: el CSS muestra el que toca y lo hace entrar desde la punta. */
function Canto({ x, ancho, lado }: { x: number; ancho: number; lado: 'izq' | 'der' }) {
  return (
    <g className={lado}>
      <rect className="hueco-disco" x={x + 2} y={22} width={ancho - 4} height={156} rx={7} />
      <rect className="contorno" x={x + 2.5} y={12.5} width={ancho - 5} height={175} rx={7} />
      <path className="tachado" d={`M${x + 5} 128 ${x + ancho - 5} 72`} />
      <g className="solido">
        <rect x={x} y={10} width={ancho} height={180} rx={8} />
        <rect className="veta" x={x + ancho / 2 - 2} y={42} width={4} height={116} />
      </g>
    </g>
  )
}

/** La barra con un par de discos por lugar, desde el centro hacia afuera. Es un dibujo: lo que diga va también en texto. */
export function BarraDiscos({ discos, trabada = false, ruedas = false }: { discos: EstadoDisco[]; trabada?: boolean; ruedas?: boolean }) {
  const ancho = discos.length > 3 ? 23 : 34
  const paso = ancho + (discos.length > 3 ? 4 : 6)
  // La traba va pegada al último disco puesto.
  const puestos = discos.findLastIndex((d) => d !== 'libre' && d !== 'oculto') + 1
  return (
    <svg className="barra-discos" viewBox="0 0 520 200" aria-hidden="true">
      <path className="caño" d="M0 93q0-3 3-3h155v20H3q-3 0-3-3zM520 93q0-3-3-3H362v20h155q3 0 3-3zM150 95h220v10H150z" />
      <path className="agarre" d="M196 95v10M206 95v10M216 95v10M226 95v10M294 95v10M304 95v10M314 95v10M324 95v10" />
      <path className="tope" d="M158 76h12v48h-12zM350 76h12v48h-12z" />
      {discos.map((estado, i) => (
        <g key={i} className="par" data-estado={estado}>
          <Canto x={152 - ancho - paso * i} ancho={ancho} lado="izq" />
          <Canto x={368 + paso * i} ancho={ancho} lado="der" />
        </g>
      ))}
      <g className="traba" data-puesta={trabada || undefined}>
        <rect x={144} y={80} width={13} height={40} rx={2} style={{ transform: `translateX(${-paso * puestos}px)` }} />
        <rect x={363} y={80} width={13} height={40} rx={2} style={{ transform: `translateX(${paso * puestos}px)` }} />
      </g>
      {/* Los mismos discos de frente, que llegan rodando a su lugar. Los mueve la página pública. */}
      {ruedas && discos.map((_, i) => [152 - ancho / 2 - paso * i, 368 + ancho / 2 + paso * i].map((x, lado) => (
        <g key={`${i}-${lado}`} className="rueda disco-frente" data-par={i} data-x={x} data-lado={lado ? 1 : -1}>
          <g className="gira"><g transform={`translate(${x - 90} 10) scale(0.9)`}><DibujoDisco /></g></g>
        </g>
      )))}
    </svg>
  )
}

function DibujoDisco() {
  const nombre = NOMBRE_APP.toUpperCase()
  return (
    <>
      <circle className="goma" cx="100" cy="100" r="99" />
      <circle className="relieve" cx="100" cy="100" r="86" />
      <circle className="relieve" cx="100" cy="100" r="42" />
      <text x="100" y="50">{nombre}</text>
      <text x="100" y="50" transform="rotate(180 100 100)">{nombre}</text>
      <rect className="agujero" x="22" y="78" width="22" height="44" rx="11" />
      <rect className="agujero" x="156" y="78" width="22" height="44" rx="11" />
      <circle className="buje" cx="100" cy="100" r="24" />
      <circle className="centro-buje" cx="100" cy="100" r="13" />
    </>
  )
}

/** Un disco visto de frente. */
export const Disco = () => <svg className="disco-frente" viewBox="0 0 200 200" aria-hidden="true"><DibujoDisco /></svg>

/** Lo que se ve con la persiana levantada: pared, piso y la barra apoyada. */
export function Vano({ discos, bajo = false }: { discos: EstadoDisco[]; bajo?: boolean }) {
  return (
    <div className={`vano${bajo ? ' bajo' : ''}`} aria-hidden="true">
      <div className="ladrillos" />
      <div className="suelo" />
      <BarraDiscos discos={discos} trabada={discos.length > 0 && discos.every((d) => d !== 'libre')} />
    </div>
  )
}

/** Un disco de canto, chico, para acompañar un texto. */
export function DisquitoDe({ estado }: { estado: EstadoDisco }) {
  return <svg className="disquito par" data-estado={estado} viewBox="-2 6 38 188" aria-hidden="true"><Canto x={0} ancho={34} lado="izq" /></svg>
}

/** El garage con la persiana a medio abrir. `children` es lo que se ve adentro. */
export function Garage({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`garage ${className}`} aria-hidden="true">
      <div className="ladrillos" />
      <div className="suelo" />
      {children}
      <div className="persiana"><span className="pintada">{NOMBRE_APP}</span></div>
      <div className="marco" />
    </div>
  )
}
