import type { Dibujo } from '../contenido/landing'

const DIBUJOS: Record<Dibujo, React.ReactNode> = {
  pesaRusa: (
    <>
      <path className="aro" d="M88 128C66 74 84 34 150 34s84 40 62 94" />
      <path className="cuerpo-dibujo" d="M150 92c58 0 96 40 96 92 0 34-16 62-40 78H94c-24-16-40-44-40-78 0-52 38-92 96-92Z" />
      <circle className="sello" cx="150" cy="182" r="46" />
      <text className="sello-letra" x="150" y="198">17</text>
    </>
  ),
  mancuerna: (
    <>
      <path className="mango" d="M96 138h108v24H96z" />
      <path className="cuerpo-dibujo" d="M22 92q0-10 10-10h18q10 0 10 10v116q0 10-10 10H32q-10 0-10-10zM62 64q0-10 10-10h22q10 0 10 10v172q0 10-10 10H72q-10 0-10-10zM196 64q0-10 10-10h22q10 0 10 10v172q0 10-10 10h-22q-10 0-10-10zM240 92q0-10 10-10h18q10 0 10 10v116q0 10-10 10h-18q-10 0-10-10z" />
      <path className="sello" d="M78 104h10v92H78zM212 104h10v92h-10z" />
    </>
  ),
  colchoneta: (
    <>
      <path className="cuerpo-dibujo" d="M96 236h190v26H96q-60 0-60-62t60-62 60 62q0 20-10 36z" />
      <path className="vuelta" d="M96 236q-34 0-34-36t34-36 34 36q0 18-16 22t-22-16" />
    </>
  ),
}

export const Equipo = ({ cual }: { cual: Dibujo }) => (
  <svg className="equipo" viewBox="0 0 300 280" aria-hidden="true">{DIBUJOS[cual]}</svg>
)
