import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { BarraDiscos, Disco, Garage, type EstadoDisco } from '../componentes/garage'
import { LANDING as L } from '../contenido/landing'
import { NOMBRE_APP } from '../lib/marca'
import { linkWhatsapp } from '../lib/whatsapp'
import { Equipo } from './dibujos'
import './landing.css'

const Botones = () => (
  <div className="acciones-landing">
    <Link to="/registro" className="boton">Quiero empezar</Link>
    <Link to="/entrar" className="boton claro">Ya entreno acá</Link>
  </div>
)

const quieto = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Landing() {
  const raiz = useRef<HTMLElement>(null)
  // Sin movimiento, o si las animaciones no se bajan, la página queda en su estado final: barra cargada y todo a la vista.
  const [animada, setAnimada] = useState(() => !quieto())
  useEffect(() => {
    if (!animada) return
    let deshacer: (() => void) | undefined
    let vigente = true
    import('./animar')
      .then(({ animar }) => { if (vigente && raiz.current) deshacer = animar(raiz.current) })
      .catch(() => { if (vigente) setAnimada(false) })
    return () => { vigente = false; deshacer?.() }
  }, [animada])
  useEffect(() => {
    document.title = `${NOMBRE_APP}: ${L.titulo.toLowerCase()}`
    return () => { document.title = NOMBRE_APP }
  }, [])
  return (
    <main className="landing" ref={raiz} data-animada={animada || undefined}>
      {L.muestra && <meta name="robots" content="noindex" />}
      <Hero animada={animada} />
      {L.muestra && (
        <p className="muestra"><strong>Página de muestra.</strong> La dirección, los días y las actividades son ejemplos.</p>
      )}
      {L.actividades.length > 0 && <Actividades />}
      <Pasos />
      <Planes />
      {L.direccion && <Lugar />}
      <section className="cierre">
        <div className="cartel-chapa">
          <h2 className="gigante">Te esperamos a las 17</h2>
          <Botones />
        </div>
      </section>
    </main>
  )
}

function Hero({ animada }: { animada: boolean }) {
  return (
    <div className="pista">
    <header className="hero">
      <Garage>
        <div className="colgados"><Disco /><Disco /><Disco /></div>
        <BarraDiscos discos={['fuiste', 'fuiste', 'fuiste']} trabada ruedas={animada} />
      </Garage>
      <div className="hero-texto">
        <h1>{L.titulo}</h1>
        <p>{L.frase}</p>
        {L.direccion && <p className="hero-direccion">{L.direccion}</p>}
        <Botones />
      </div>
    </header>
    </div>
  )
}

function Actividades() {
  return (
    <section className="actividades">
      <h2 className="gigante">Qué se entrena</h2>
      <ul>
        {L.actividades.map((a) => (
          <li key={a.nombre} className="actividad">
            <div className="tarjeta">
            <div className="actividad-texto">
              <h3>{a.nombre}</h3>
              <p>{a.frase}</p>
              <div>
                <p className="actividad-dias">{a.dias}</p>
                <ul className="horas">{a.horas.map((h) => <li key={h}>{h}</li>)}</ul>
              </div>
            </div>
            <Equipo cual={a.dibujo} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

const PASOS: { titulo: string; texto: string; discos: EstadoDisco[] }[] = [
  { titulo: 'Creás tu cuenta', texto: 'Nombre, email y una clave. El gimnasio la activa cuando arreglás tu plan.', discos: ['libre', 'libre', 'libre'] },
  { titulo: 'Elegís tus horarios', texto: 'Reservás tus clases desde el celular. Cada una es un disco que te espera.', discos: ['reservada', 'reservada', 'reservada'] },
  { titulo: 'Venís a entrenar', texto: 'Tu lugar está guardado. Con cada clase, la barra de la semana se carga.', discos: ['fuiste', 'fuiste', 'fuiste'] },
]

function Pasos() {
  return (
    <section className="pasos">
      <h2 className="gigante">Cómo funciona</h2>
      <ol>
        {PASOS.map((p, i) => (
          <li key={p.titulo} data-paso={i + 1}>
            <Garage><BarraDiscos discos={p.discos} trabada={i === 2} /></Garage>
            <h3>{p.titulo}</h3>
            <p>{p.texto}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

const VECES = ['una vez', 'dos veces', 'tres veces']

function Planes() {
  const [plan, setPlan] = useState(2)
  const mensaje = `Hola, quiero entrenar ${VECES[plan - 1]} por semana.`
  const enlace = linkWhatsapp(L.whatsapp, mensaje) ?? (L.muestra ? `https://wa.me/?text=${encodeURIComponent(mensaje)}` : null)
  return (
    <section className="planes">
      <div className="planes-texto">
        <h2 className="gigante">Cargá tu semana</h2>
        <p>Un par de discos por cada clase. Si un día no podés, la cambiás o la cancelás desde el celular.</p>
        <div className="opciones" role="group" aria-label="Clases por semana">
          {[1, 2, 3].map((n) => (
            <button key={n} type="button" aria-pressed={plan === n} onClick={() => setPlan(n)}>
              <b>{n}</b>{n === 1 ? 'clase' : 'clases'}
            </button>
          ))}
        </div>
      </div>
      <BarraDiscos discos={[1, 2, 3].map((n) => (n <= plan ? 'fuiste' : 'libre'))} trabada />
      <div className="planes-pedido">
        <p role="status">{mensaje}</p>
        {enlace && <a className="boton" href={enlace} target="_blank" rel="noopener">Mandar por WhatsApp</a>}
      </div>
    </section>
  )
}

function Lugar() {
  return (
    <section className="lugar">
      <Garage className="abierto">
        <div className="colgados"><Disco /><Disco /><Disco /><Disco /></div>
        <BarraDiscos discos={['fuiste', 'fuiste']} trabada />
      </Garage>
      <div className="lugar-datos">
        <div>
          <h2 className="gigante">{L.direccion}</h2>
          <p>{L.dias}. {L.abre}.</p>
          {L.mapa && <a className="boton claro" href={L.mapa} target="_blank" rel="noopener">Cómo llegar</a>}
        </div>
        {L.entrenadora && (
          <div className="entrenadora">
            <h3>Entrenás con {L.entrenadora.nombre}</h3>
            <p>{L.entrenadora.texto}</p>
          </div>
        )}
      </div>
    </section>
  )
}
