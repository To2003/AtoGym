import { Link, useNavigate } from 'react-router'
import { DisquitoDe, Vano, type EstadoDisco } from '../componentes/garage'
import { cuando, diaDe, fechaLarga, horaDe, hoy as hoyEs, mayuscula } from '../lib/fechas'
import { NOMBRE_APP } from '../lib/marca'
import { pedir } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import { useCarga } from '../lib/useCarga'
import { usePerfil } from '../sesion/Sesion'
import { barraDe, useDatos, type Clase, type Resumen } from './Datos'
import { useHoja } from './Hoja'
import { Cargando, detalleDe, empezo, NoCargo, Pizarra, TiraDias } from './piezas'

export function Inicio() {
  const perfil = usePerfil()
  const { carga, reintentar } = useDatos()
  const { abrir } = useHoja()
  const navegar = useNavigate()

  const datos = carga.tipo === 'listo' ? carga.datos : null
  const mias = datos?.clases.filter((c) => c.reserva && !c.cancelada && !empezo(c)) ?? []
  const [proxima, ...despues] = mias
  const semana = datos?.resumen.plan ? barraDe(datos.mias, datos.hoy, datos.resumen.plan) : null
  const iniciales = `${perfil.nombre.charAt(0)}${perfil.apellido.charAt(0)}`.toUpperCase()

  return (
    <>
      <header className="pared">
        <div className="centro">
          <div className="flex items-center justify-between">
            <span className="logo">{NOMBRE_APP}</span>
            <Link to="/perfil" className="yo"><span className="sr-only">Tu perfil</span><span aria-hidden>{iniciales || 'Yo'}</span></Link>
          </div>
          <h1 className="mt-4 text-lg font-semibold">Hola, {perfil.nombre || 'qué tal'}</h1>
          <div className="min-h-56">
            {datos && <Titular proxima={proxima} resumen={datos.resumen} hoy={datos.hoy} esAdmin={perfil.rol === 'admin'} abrir={abrir} />}
          </div>
        </div>
        <div className="riel con-manija" />
      </header>
      {/* Mientras carga va la barra vacía, para que la página no salte. */}
      {(semana || (carga.tipo === 'cargando' && perfil.plan)) && (
        <section className="semana">
          <Vano discos={semana ?? Array.from({ length: perfil.plan! }, () => 'libre')} />
          <div className="centro"><h2>Tu semana</h2><p>{semana ? resumirSemana(semana) : 'Un segundo…'}</p></div>
        </section>
      )}

      <div className="centro piso">
        {carga.tipo === 'cargando' && <Cargando />}
        {carga.tipo === 'error' && <NoCargo codigo={carga.codigo} reintentar={reintentar} />}
        {datos && (
          <>
            {datos.resumen.plan && (
              <Pizarra saldo={datos.resumen.saldo} total={datos.resumen.creditos_total}>
                <p><strong className="numero">{datos.resumen.saldo}</strong> {datos.resumen.saldo === 1 ? 'crédito' : 'créditos'} para cambios este mes</p>
              </Pizarra>
            )}
            <Cuota resumen={datos.resumen} />
            <section>
              <h2>Buscá tu clase</h2>
              <TiraDias desde={datos.hoy} hasta={datos.resumen.agenda_hasta} conClase={new Set(mias.map((c) => diaDe(c.inicio)))}
                alElegir={(dia) => void navegar(`/agenda?dia=${dia}`)} />
            </section>
            {despues.length > 0 && (
              <section>
                <h2>Después</h2>
                <ul className="lista">
                  {despues.map((c) => (
                    <li key={c.clase}>
                      <button type="button" className="item" onClick={() => abrir(c)}>
                        <span className="hora">{horaDe(c.inicio)}</span>
                        <span className="flex-1"><strong className="block">{c.actividad_nombre}</strong><span className="gris">{mayuscula(detalleDe(c, datos.hoy))}</span></span>
                        <span className="gris">Ver</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <Cartelera />
            <Progreso resumen={datos.resumen} />
          </>
        )}
      </div>
    </>
  )
}

/** Lo mismo que muestra la barra, en palabras. */
function resumirSemana(discos: EstadoDisco[]): string {
  const cuantas = (estado: EstadoDisco) => discos.filter((d) => d === estado).length
  const [fuiste, reservadas, perdidas] = [cuantas('fuiste'), cuantas('reservada'), cuantas('perdida')]
  if (fuiste + reservadas + perdidas === 0) return 'Todavía no reservaste ninguna clase de esta semana.'
  return [
    fuiste && `Fuiste a ${fuiste}`,
    reservadas && `Reservaste ${reservadas}`,
    perdidas && `Perdiste ${perdidas}`,
  ].filter(Boolean).join('. ') + '.'
}

type TitularProps = { proxima: Clase | undefined; resumen: Resumen; hoy: string; esAdmin: boolean; abrir: (c: Clase) => void }

function Titular({ proxima, resumen, hoy, esAdmin, abrir }: TitularProps) {
  if (proxima) {
    const dia = cuando(diaDe(proxima.inicio), hoy)
    return (
      <>
        <h2><span className="titulo">{mayuscula(dia)}</span> <span className="hora-gigante">{horaDe(proxima.inicio)}</span></h2>
        <p className="text-lg"><strong>{proxima.actividad_nombre}</strong>{proxima.profe && ` con ${proxima.profe}`}</p>
        <button type="button" className="enlace" onClick={() => abrir(proxima)}>Cambiar o cancelar</button>
      </>
    )
  }
  if (esAdmin) return <><h2 className="enorme">Tu gimnasio</h2><Link to="/admin" className="enlace">Ir al panel</Link></>
  if (resumen.estado_cuota === 'pendiente') {
    return <><h2 className="enorme">Tu cuenta está pendiente</h2><p>Cuando el gimnasio registre tu pago vas a poder reservar. Mientras, mirá las clases.</p></>
  }
  return <><h2 className="enorme">No tenés clases reservadas</h2><p>Elegí un día acá abajo y reservá la tuya.</p></>
}

function Cuota({ resumen: r }: { resumen: Resumen }) {
  if (!r.habilitado_hasta || !r.reservable_hasta || r.estado_cuota === 'al_dia') return null
  return (
    <div className="cartel">
      <strong>Tu cuota venció el {fechaLarga(r.habilitado_hasta)}</strong>
      <p>{r.estado_cuota === 'en_gracia'
        ? `Podés seguir reservando clases hasta el ${fechaLarga(r.reservable_hasta)}. Pagala antes para no perder tus lugares.`
        : 'Cuando el gimnasio registre tu pago vas a poder reservar otra vez.'}</p>
    </div>
  )
}

const traerAvisos = () =>
  pedir(() => supabase.from('avisos').select('id, titulo, texto').gte('visible_hasta', hoyEs()).order('creado_en', { ascending: false }))

function Cartelera() {
  const { carga, reintentar } = useCarga(traerAvisos)
  if (carga.tipo === 'cargando' || (carga.tipo === 'listo' && carga.datos.length === 0)) return null
  return (
    <section>
      <h2>Cartelera</h2>
      {carga.tipo === 'error' ? <NoCargo codigo={carga.codigo} reintentar={reintentar} /> : (
        <ul className="flex flex-col gap-2.5">
          {carga.datos.map((a) => (
            <li key={a.id} className="cartel"><strong>{a.titulo}</strong><p className="whitespace-pre-line">{a.texto}</p></li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Progreso({ resumen: r }: { resumen: Resumen }) {
  if (!r.plan) return null
  const n = r.entrenamientos_mes
  return (
    <section>
      <h2>{n === 0 ? 'Este mes todavía no entrenaste' : `Este mes entrenaste ${n} ${n === 1 ? 'vez' : 'veces'}`}</h2>
      {n > 0 && <div className="pila">{Array.from({ length: n }, (_, i) => <DisquitoDe key={i} estado="fuiste" />)}</div>}
      {r.estado_cuota === 'al_dia' && <p className="gris">Tu cuota está al día hasta el {fechaLarga(r.habilitado_hasta!)}.</p>}
      {r.apto_por_vencer && r.apto_vence && (
        <p className="alerta mt-2">
          {r.apto_vence < hoyEs() ? `Tu apto médico venció el ${fechaLarga(r.apto_vence)}.` : `Tu apto médico vence el ${fechaLarga(r.apto_vence)}.`} Llevá uno nuevo al gimnasio.
        </p>
      )}
    </section>
  )
}
