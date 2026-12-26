import { useCallback, useId, useRef, useState, type ComponentProps, type ReactNode, type SubmitEvent } from 'react'
import { Boton, Campo } from '../componentes/basicos'
import { fechaLarga, horaDe, hoy } from '../lib/fechas'
import { NOMBRE_APP } from '../lib/marca'
import { Falla, mensajeDe, type Codigo } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import { useCarga, type Carga } from '../lib/useCarga'
import { linkWhatsapp } from '../lib/whatsapp'
import { actividades, alumnos, anotadosDe, clasesDe, empezo, nombreDe, type Alumno, type Clase } from './datos'
import { useAvisar } from './aviso'

/** Los mismos códigos, contados a la admin. Lo que no está acá sirve igual para los dos. */
const MENSAJES: Partial<Record<Codigo, string>> = {
  SIN_CUPO: 'La clase está llena.',
  LIMITE_SEMANAL: 'Ya usó todas sus clases de esa semana.',
  NO_HABILITADO: 'Su cuota no cubre esa fecha. Primero registrá el pago.',
  YA_RESERVADA: 'Ya está en esa clase.',
  SIN_CREDITOS: 'No puede quedar con menos de 0 créditos.',
  FUERA_DE_PLAZO: 'Ese horario ya pasó o todavía no llegó.',
  CLASE_CANCELADA: 'Esa clase está cancelada.',
  DATOS_INVALIDOS: 'Hay un dato que no sirve o que cambió recién. Revisalo y probá de nuevo.',
}
export const mensajeAdmin = (codigo: Codigo) => MENSAJES[codigo] ?? mensajeDe(codigo)

/** Corre una acción por vez, avisa si salió bien y guarda la falla si no. Devuelve si salió bien. */
export function useAccion() {
  const avisar = useAvisar()
  const ocupada = useRef(false)
  const [enviando, setEnviando] = useState(false)
  const [falla, setFalla] = useState<Falla | null>(null)
  const hacer = useCallback(async (accion: () => Promise<unknown>, listo?: string): Promise<boolean> => {
    if (ocupada.current) return false
    ocupada.current = true
    setEnviando(true)
    setFalla(null)
    try {
      await accion()
      if (listo) avisar(listo)
      return true
    } catch (error) {
      setFalla(error instanceof Falla ? error : new Falla('DESCONOCIDO'))
      return false
    } finally {
      ocupada.current = false
      setEnviando(false)
    }
  }, [avisar])
  const limpiar = useCallback(() => setFalla(null), [])
  return { enviando, falla, hacer, limpiar }
}

export const Fallo = ({ falla }: { falla: Falla | null }) => falla && <p role="alert" className="alerta">{mensajeAdmin(falla.codigo)}</p>

/** Cargando, error o contenido. */
export function Cargado<T>({ carga, reintentar, children }: { carga: Carga<T>; reintentar: () => void; children: (datos: T) => ReactNode }) {
  if (carga.tipo === 'cargando') return <p role="status">Cargando…</p>
  if (carga.tipo === 'listo') return children(carga.datos)
  return (
    <div role="alert" className="grid gap-3">
      <p><strong>No pudimos cargar esto.</strong> {mensajeDe(carga.codigo)}</p>
      <Boton chico onClick={reintentar}>Reintentar</Boton>
    </div>
  )
}

export const Titulo = ({ children, costado }: { children: ReactNode; costado?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="titulo">{children}</h1>{costado}</div>
)

type FormuProps = { boton: string; listo: string; guardar: (datos: Datos) => Promise<unknown>; alTerminar?: () => unknown; alCancelar?: () => void; children: ReactNode }
export type Datos = { texto: (campo: string) => string; numero: (campo: string) => number; todos: (campo: string) => string[] }

export function Formu({ boton, listo, guardar, alTerminar, alCancelar, children }: FormuProps) {
  const { enviando, falla, hacer } = useAccion()
  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const f = new FormData(evento.currentTarget)
    const datos: Datos = {
      texto: (campo) => String(f.get(campo) ?? '').trim(),
      numero: (campo) => Number(f.get(campo)),
      todos: (campo) => f.getAll(campo).map(String),
    }
    if (await hacer(() => guardar(datos), listo)) await alTerminar?.()
  }
  return (
    <form className="formu" onSubmit={(e) => void enviar(e)}>
      {children}
      <Fallo falla={falla} />
      <div className="acciones">
        <Boton chico type="submit" disabled={enviando}>{enviando ? 'Un segundo…' : boton}</Boton>
        {alCancelar && <Boton chico claro onClick={alCancelar}>Volver</Boton>}
      </div>
    </form>
  )
}

export function Lista({ etiqueta, children, ...resto }: ComponentProps<'select'> & { etiqueta: string }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{etiqueta}</label>
      <select id={id} className="campo" {...resto}>{children}</select>
    </div>
  )
}

/** Hora, duración, cupo y profe: igual para un horario que para una clase. */
export const CamposClase = ({ hora, duracion = 60, cupo = 10, profe }: { hora?: string; duracion?: number; cupo?: number; profe?: string | null }) => (
  <div className="dos">
    <Campo etiqueta="Hora" name="hora" type="time" required defaultValue={hora} />
    <Campo etiqueta="Minutos" name="duracion" type="number" min={1} max={480} required defaultValue={duracion} />
    <Campo etiqueta="Cupo" name="cupo" type="number" min={1} max={999} required defaultValue={cupo} />
    <Campo etiqueta="Profe (opcional)" name="profe" maxLength={80} defaultValue={profe ?? ''} />
  </div>
)

export function ElegirActividad() {
  const { carga, reintentar } = useCarga(actividades)
  return (
    <Cargado carga={carga} reintentar={reintentar}>
      {(todas) => (
        <Lista etiqueta="Actividad" name="actividad" required>
          {todas.filter((a) => a.activa).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
        </Lista>
      )}
    </Cargado>
  )
}

/** Botón que pide confirmar antes de hacer algo que no se deshace. */
export function Confirmar({ boton, pregunta, confirmar, listo, accion, alTerminar }: {
  boton: string; pregunta: ReactNode; confirmar: string; listo: string; accion: () => Promise<unknown>; alTerminar: () => unknown
}) {
  const [abierto, setAbierto] = useState(false)
  const { enviando, falla, hacer } = useAccion()
  if (!abierto) return <Boton chico claro onClick={() => setAbierto(true)}>{boton}</Boton>
  return (
    <div className="caja w-full" role="group" aria-label={boton}>
      <div>{pregunta}</div>
      <Fallo falla={falla} />
      <div className="acciones">
        <Boton chico disabled={enviando} onClick={() => void hacer(accion, listo).then((bien) => bien && alTerminar())}>{confirmar}</Boton>
        <Boton chico claro onClick={() => setAbierto(false)}>Volver</Boton>
      </div>
    </div>
  )
}

/** Anotar o mover: si se pasa el cupo o el plan, lo dice y deja seguir igual. */
export function useForzable(intentar: (elegido: string, forzar: boolean) => Promise<unknown>, listo: string, alTerminar: () => unknown) {
  const { enviando, falla, hacer } = useAccion()
  const [elegido, setElegido] = useState('')
  const probar = (id: string, forzar = false) => {
    setElegido(id)
    void hacer(() => intentar(id, forzar), listo).then((bien) => bien && alTerminar())
  }
  const sePuede = falla && (falla.codigo === 'SIN_CUPO' || falla.codigo === 'LIMITE_SEMANAL')
  const cartel = falla && (
    <div role="alert" className="caja">
      <p className="alerta">{mensajeAdmin(falla.codigo)} {falla.detalle === 'SIN_CUPO' && 'Además, la clase está llena.'}</p>
      {sePuede && <Boton chico disabled={enviando} onClick={() => probar(elegido, true)}>Hacerlo igual</Boton>}
    </div>
  )
  return { enviando, probar, cartel }
}

const plano = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const coincide = (a: Alumno, busqueda: string) =>
  plano(busqueda).split(/\s+/).every((parte) => plano(`${a.nombre} ${a.apellido} ${a.email} ${a.telefono ?? ''}`).includes(parte))

export function ElegirAlumno({ alElegir, enviando }: { alElegir: (id: string) => void; enviando: boolean }) {
  const { carga, reintentar } = useCarga(alumnos)
  const [busqueda, setBusqueda] = useState('')
  return (
    <Cargado carga={carga} reintentar={reintentar}>
      {(todos) => {
        const hallados = busqueda.trim() ? todos.filter((a) => a.activo && coincide(a, busqueda.trim())) : []
        return (
          <>
            <Campo etiqueta="Buscar alumno" name="buscar" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            <ul className="lista">
              {hallados.slice(0, 8).map((a) => (
                <li key={a.id}><button type="button" className="item" disabled={enviando} onClick={() => alElegir(a.id)}><strong className="flex-1">{nombreDe(a)}</strong><span className="gris">Anotar</span></button></li>
              ))}
            </ul>
            {busqueda.trim() && hallados.length === 0 && <p>No hay nadie con ese nombre.</p>}
          </>
        )
      }}
    </Cargado>
  )
}

export function ElegirClase({ accion, menos, enviando, alElegir }: { accion: string; menos?: string; enviando: boolean; alElegir: (id: string) => void }) {
  const [dia, setDia] = useState(hoy)
  const { carga, reintentar } = useCarga(useCallback(() => clasesDe(dia), [dia]))
  return (
    <>
      <Campo etiqueta="Día" name="dia" type="date" min={hoy()} value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} />
      <Cargado carga={carga} reintentar={reintentar}>
        {(todas) => {
          const clases = todas.filter((c) => !c.cancelada && !empezo(c) && c.id !== menos)
          if (clases.length === 0) return <p>No hay clases para elegir ese día.</p>
          return (
            <ul className="lista">
              {clases.map((c) => (
                <li key={c.id}><button type="button" className="item" disabled={enviando} onClick={() => alElegir(c.id)}><FilaClase clase={c} /><span className="gris">{accion}</span></button></li>
              ))}
            </ul>
          )
        }}
      </Cargado>
    </>
  )
}

export const FilaClase = ({ clase: c }: { clase: Clase }) => (
  <>
    <span className="hora">{horaDe(c.inicio)}</span>
    <span className="color" style={{ background: c.actividad.color }} />
    <span className="flex-1">
      <strong className="block">{c.actividad.nombre}</strong>
      <span className="gris">{c.cancelada ? 'Cancelada' : `${anotadosDe(c).length} de ${c.cupo} anotados`}{c.espera.length > 0 && `, ${c.espera.length} en espera`}{c.profe && `, con ${c.profe}`}</span>
    </span>
  </>
)

export function cuotaDe(a: Alumno): string {
  if (!a.activo) return 'De baja'
  if (!a.habilitado_hasta) return 'Pendiente: sin pagos'
  const fecha = fechaLarga(a.habilitado_hasta)
  if (a.estado_cuota === 'al_dia') return a.cuota_por_vencer ? `Vence el ${fecha}` : `Al día hasta el ${fecha}`
  return `Venció el ${fecha}${a.estado_cuota === 'en_gracia' ? ', está en los días de gracia' : ''}`
}

/** Abre WhatsApp con el mensaje escrito. Lo envía ella. */
export function BotonWhatsapp({ alumno: a }: { alumno: Alumno }) {
  const hola = `¡Hola${a.nombre && ` ${a.nombre}`}! Te escribimos de ${NOMBRE_APP}.`
  const fecha = a.habilitado_hasta && fechaLarga(a.habilitado_hasta)
  const cobro = !a.activo || !fecha ? '' : a.estado_cuota !== 'al_dia' ? ` Tu cuota venció el ${fecha}. Cuando puedas, pasá a renovarla.`
    : a.cuota_por_vencer ? ` Te recordamos que tu cuota vence el ${fecha}.` : ''
  const enlace = linkWhatsapp(a.telefono, hola + cobro)
  if (!enlace) return <Boton chico claro disabled title="No tiene un teléfono que sirva">WhatsApp</Boton>
  return <a className="boton claro chico inline-flex items-center" href={enlace} target="_blank" rel="noreferrer">WhatsApp</a>
}

export const rpc = supabase.rpc.bind(supabase)
