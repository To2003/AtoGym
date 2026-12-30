import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Boton } from '../componentes/basicos'
import { Vano } from '../componentes/garage'
import { cuando, diaDe, horaDe, mayuscula } from '../lib/fechas'
import { codigoDe, mensajeDe, pedir, type Codigo } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import { barraDe, useDatos, type Clase, type Cotizacion } from './Datos'
import { creditos, detalleDe, lugaresDe, Pizarra, quedan } from './piezas'

type Contexto = { abrir: (clase: Clase) => void; avisar: (texto: string) => void }
const ContextoHoja = createContext<Contexto | null>(null)

/** La hoja de una clase (reservar, cancelar, cambiar, esperar) y el aviso corto de abajo. */
export function ProveedorHoja({ children }: { children: ReactNode }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [abierta, setAbierta] = useState<{ clase: Clase; vez: number } | null>(null)
  const [aviso, setAviso] = useState({ texto: '', visible: false })
  const reloj = useRef(0)

  const avisar = useCallback((texto: string) => {
    window.clearTimeout(reloj.current)
    setAviso({ texto, visible: true })
    reloj.current = window.setTimeout(() => setAviso({ texto, visible: false }), 4000)
  }, [])
  const abrir = useCallback((clase: Clase) => {
    setAviso((a) => ({ ...a, visible: false }))
    setAbierta((previa) => ({ clase, vez: (previa?.vez ?? 0) + 1 }))
  }, [])
  useEffect(() => {
    if (abierta && !dialogo.current?.open) dialogo.current?.showModal()
  }, [abierta])

  return (
    <ContextoHoja value={{ abrir, avisar }}>
      {children}
      <p role="status" className="aviso-corto" data-visible={aviso.visible || undefined}>{aviso.visible && aviso.texto}</p>
      <dialog ref={dialogo} className="hoja" aria-labelledby="hoja-titulo"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        {abierta && (
          <Detalle key={abierta.vez} inicial={abierta.clase} avisar={avisar}
            cerrar={() => dialogo.current?.close()} estaAbierta={() => dialogo.current?.open ?? false} />
        )}
      </dialog>
    </ContextoHoja>
  )
}

export function useHoja(): Contexto {
  const contexto = useContext(ContextoHoja)
  if (!contexto) throw new Error('useHoja va adentro de ProveedorHoja')
  return contexto
}

type DetalleProps = { inicial: Clase; avisar: (texto: string) => void; cerrar: () => void; estaAbierta: () => boolean }

function Detalle({ inicial, avisar, cerrar, estaAbierta }: DetalleProps) {
  const { carga, cambiando, recargar } = useDatos()
  const navegar = useNavigate()
  // Foto de la clase al abrir: si se actualiza detrás, la hoja no cambia bajo el dedo.
  const [clase, setClase] = useState(inicial)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<Codigo | null>(null)
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null)
  const [vuelta, setVuelta] = useState(0)

  // También el cambio en curso: al confirmarlo sale de la dirección, y la hoja sigue abierta un instante más.
  const [original] = useState(() => carga.tipo === 'listo' && cambiando ? carga.datos.clases.find((c) => c.reserva === cambiando) : undefined)
  const cambio = !clase.reserva ? original?.reserva ?? null : null
  const aCotizar = clase.reserva ?? (clase.rechazo === null ? cambio : null)
  useEffect(() => {
    if (!aCotizar) return
    let vigente = true
    pedir(() => supabase.rpc('cotizar_cambio', { p_reserva: aCotizar })).then(
      (c) => vigente && setCotizacion(c as Cotizacion),
      (e) => vigente && setError(codigoDe(e)),
    )
    return () => {
      vigente = false
    }
  }, [aCotizar, vuelta])

  if (carga.tipo !== 'listo') return <div className="p-6"><h2 id="hoja-titulo" className="titulo">Un segundo…</h2></div>
  const { hoy, resumen, mias } = carga.datos

  async function hacer(accion: () => Promise<unknown>, listo: (saldo: string) => string, mueveDisco = true, sigueCambiando: string | null = cambiando) {
    if (enviando) return
    setEnviando(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      const codigo = codigoDe(e)
      const datos = await recargar(cambiando)
      if (!estaAbierta()) return avisar(mensajeDe(codigo))
      const fresca = datos?.clases.find((c) => c.clase === clase.clase)
      if (fresca) setClase(fresca)
      setCotizacion(null)
      setVuelta((n) => n + 1)
      setError(codigo)
      setEnviando(false)
      return
    }
    const datos = await recargar(sigueCambiando)
    // Ya está hecho y guardado: esto solo deja ver cómo entra o sale el disco.
    if (mueveDisco) await new Promise((r) => setTimeout(r, 380))
    cerrar()
    avisar(listo(datos ? ` ${quedan(datos.resumen.saldo)}.` : ''))
  }

  const reservar = () => hacer(() => pedir(() => supabase.rpc('reservar', { p_clase: clase.clase })), () => 'Listo, tenés tu lugar.')
  const esperar = () => hacer(() => pedir(() => supabase.rpc('unirse_espera', { p_clase: clase.clase })), () => 'Listo, estás en la lista de espera.', false)
  const salir = () => hacer(() => pedir(() => supabase.rpc('salir_espera', { p_clase: clase.clase })), () => 'Saliste de la lista de espera.', false)
  const cancelar = (c: Cotizacion) => hacer(
    () => pedir(() => supabase.rpc('cancelar', { p_reserva: clase.reserva!, p_costo_visto: c.costo, p_pierde_visto: c.pierde_clase })),
    (saldo) => `Clase cancelada.${c.costo && !c.pierde_clase ? saldo : ''}`)
  const cambiar = (c: Cotizacion) => hacer(
    async () => {
      await pedir(() => supabase.rpc('cambiar', { p_reserva: cambio!, p_destino: clase.clase, p_costo_visto: c.costo }))
      void navegar(`/agenda?dia=${diaDe(clase.inicio)}`, { replace: true })
    },
    (saldo) => `Listo, te cambiamos de clase.${c.costo ? saldo : ''}`, true, null)
  const elegirOtra = () => {
    cerrar()
    void navegar(`/agenda?dia=${diaDe(clase.inicio)}&cambiar=${clase.reserva}`)
  }

  const boton = (texto: string, hacerlo: () => void, claro = false) => (
    <Boton claro={claro} disabled={enviando} onClick={hacerlo}>{enviando && !claro ? 'Un segundo…' : texto}</Boton>
  )
  const volver = (texto = 'Entendido') => <Boton claro onClick={cerrar}>{texto}</Boton>
  const barra = resumen.plan && <Vano bajo discos={barraDe(mias, diaDe(clase.inicio), resumen.plan)} />
  const pizarra = (c: Cotizacion) => <Pizarra saldo={resumen.saldo} total={resumen.creditos_total}>
    <p>{c.puede_cambiar ? `Después ${quedan(c.saldo_despues).replace(/^./, (l) => l.toLowerCase())}.` : mensajeDe('SIN_CREDITOS')}</p>
  </Pizarra>

  function cuerpo() {
    if (clase.cancelada) return <><p>{mensajeDe('CLASE_CANCELADA')}</p>{volver()}</>

    if (aCotizar && !cotizacion) {
      return <><p role="status">{error ? '' : 'Viendo cuánto cuesta…'}</p>{volver('Cerrar')}</>
    }

    if (clase.reserva) {
      const c = cotizacion!
      if (c.pierde_clase) {
        return (
          <>
            {barra}
            <p className="fuerte">{c.costo > c.saldo ? `Cuesta ${creditos(c.costo)} y no te alcanza` : 'Falta muy poco para la clase'}</p>
            <p>Si cancelás ahora, <strong>perdés esta clase</strong>: sigue contando en tu semana y no podés reservar otra en su lugar. No se te descuentan créditos.</p>
            {boton('Cancelar y perder la clase', () => void cancelar(c))}
            {volver('Me la quedo')}
          </>
        )
      }
      return (
        <>
          {barra}
          <p className="fuerte">{c.costo === 0 ? 'Cancelar no te cuesta nada' : `Cancelar o cambiar cuesta ${creditos(c.costo)}`}</p>
          {c.costo > 0 && pizarra({ ...c, puede_cambiar: true })}
          <p>Podés reservar otra en su lugar.</p>
          {c.puede_cambiar && <Boton disabled={enviando} onClick={elegirOtra}>Cambiar por otra clase</Boton>}
          <Boton claro disabled={enviando} onClick={() => void cancelar(c)}>
            {enviando ? 'Un segundo…' : c.costo > 0 ? `Cancelar y usar ${creditos(c.costo)}` : 'Cancelar la clase'}
          </Boton>
        </>
      )
    }

    if (cambio && clase.rechazo !== null) {
      return <><p>{clase.rechazo === 'SIN_CUPO' ? 'Está llena. Elegí otra para cambiarte.' : mensajeDe(clase.rechazo as Codigo)}</p>{volver('Ver otras clases')}</>
    }
    if (cambio) {
      const c = cotizacion!
      return (
        <>
          {original && <p>Dejás {original.actividad_nombre} de {cuando(diaDe(original.inicio), hoy)} a las {horaDe(original.inicio)}.</p>}
          {barra}
          <p className="fuerte">{c.costo === 0 ? 'El cambio no te cuesta nada' : `El cambio cuesta ${creditos(c.costo)}`}</p>
          {c.costo > 0 && pizarra(c)}
          {c.puede_cambiar && boton('Cambiarme a esta', () => void cambiar(c))}
          {volver('Volver')}
        </>
      )
    }

    const sinSemana = clase.rechazo === 'LIMITE_SEMANAL' && (
      <p>Ojo: ya usaste todas tus clases de esa semana. Vas a entrar solo si liberás una.</p>
    )
    if (clase.posicion_espera) {
      return (
        <>
          <p>{clase.rechazo === null ? 'Se liberó un lugar. El primero que reserva se lo queda.'
            : `Tenés el puesto ${clase.posicion_espera} en la lista. Si se libera un lugar te avisamos por email.`}</p>
          {sinSemana}
          {clase.rechazo === null && boton('Reservar', () => void reservar())}
          {boton('Salir de la lista de espera', () => void salir(), true)}
        </>
      )
    }
    if (clase.rechazo === null) {
      return (
        <>
          {barra}
          <p>{lugaresDe(clase)}. Llevás {clase.usadas_semana} de {resumen.plan} clases esa semana.</p>
          {boton('Reservar', () => void reservar())}
        </>
      )
    }
    if (clase.puede_esperar) {
      return (
        <>
          <p>Está llena. Anotate en la lista de espera y te avisamos por email si se libera un lugar.</p>
          {sinSemana}
          {boton('Anotarme en la espera', () => void esperar())}
        </>
      )
    }
    return <><p>{mensajeDe(clase.rechazo as Codigo)}</p>{volver()}</>
  }

  return (
    <div className="flex flex-col gap-3 px-5.5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div>
        <h2 id="hoja-titulo" className="titulo" tabIndex={-1} autoFocus>{clase.actividad_nombre}, {horaDe(clase.inicio)}</h2>
        <p className="gris mt-1">{mayuscula(detalleDe(clase, hoy))}</p>
      </div>
      {error && <p role="alert" className="alerta">{mensajeDe(error)}</p>}
      {cuerpo()}
    </div>
  )
}
