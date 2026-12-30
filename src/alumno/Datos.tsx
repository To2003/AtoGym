import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import type { EstadoDisco } from '../componentes/garage'
import { comienzoDe, diaDe, hoy, lunesDe, sumarDias } from '../lib/fechas'
import { codigoDe, pedir } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import type { Database } from '../lib/tipos-db'
import type { Carga } from '../lib/useCarga'
import { usePerfil } from '../sesion/Sesion'

type Funciones = Database['public']['Functions']
type Fila = Funciones['agenda']['Returns'][number]
type Nula<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null }

// Los tipos generados no saben qué columnas de una función pueden venir vacías.
export type Clase = Omit<Nula<Fila, 'reserva' | 'posicion_espera' | 'profe'>, 'rechazo'> & { rechazo: string | null }

// Las funciones que devuelven una sola fila llegan sin tipo: acá se copia lo que declara la migración.
export type Resumen = {
  saldo: number
  creditos_total: number
  plan: number | null
  estado_cuota: 'pendiente' | 'al_dia' | 'en_gracia' | 'vencida'
  habilitado_hasta: string | null
  reservable_hasta: string | null
  entrenamientos_mes: number
  apto_vence: string | null
  apto_por_vencer: boolean
  /** Último día con clases generadas. */
  agenda_hasta: string
}
export type Cotizacion = { costo: number; saldo: number; saldo_despues: number; puede_cambiar: boolean; pierde_clase: boolean }
type Datos = { hoy: string; clases: Clase[]; resumen: Resumen; mias: Mia[]; cambiando: string | null }

/** Lo propio que cuenta en la semana, desde este lunes. Qué cuenta lo decide la base (`ocupa_semana`). */
const traerMias = (alumno: string, desde: string) =>
  pedir(() => supabase.from('reservas').select('id, estado, asistencia, clase:clases!inner(inicio)')
    .eq('alumno', alumno).eq('ocupa_semana', true).gte('clase.inicio', comienzoDe(lunesDe(desde))).order('clase(inicio)'))
type Mia = Awaited<ReturnType<typeof traerMias>>[number]

/** La barra de la semana de ese día: un disco por clase que cuenta y un hueco por cada lugar libre del plan. */
export function barraDe(mias: Mia[], dia: string, plan: number): EstadoDisco[] {
  const lunes = lunesDe(dia)
  const discos = mias
    .filter((r) => diaDe(r.clase.inicio) >= lunes && diaDe(r.clase.inicio) < sumarDias(lunes, 7))
    .map((r): EstadoDisco => r.asistencia === 'presente' ? 'fuiste' : r.asistencia === 'ausente' || r.estado === 'cancelada' ? 'perdida' : 'reservada')
  while (discos.length < plan) discos.push('libre')
  return discos
}

async function traer(alumno: string, cambiando: string | null): Promise<Datos> {
  const desde = hoy()
  const [clases, resumen, mias] = await Promise.all([
    pedir(() => supabase.rpc('agenda', { p_desde: desde, ...(cambiando && { p_cambiando: cambiando }) })),
    pedir(() => supabase.rpc('mi_resumen')),
    traerMias(alumno, desde),
  ])
  return { hoy: desde, clases, resumen: resumen as Resumen, mias, cambiando }
}

type Contexto = {
  carga: Carga<Datos>
  /** Id de la reserva que se está cambiando por otra (viene en la dirección). */
  cambiando: string | null
  recargar: (cambiando: string | null) => Promise<Datos | null>
  reintentar: () => void
}
const ContextoDatos = createContext<Contexto | null>(null)
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

/** Agenda y resumen, compartidos por todas las pantallas para que siempre digan lo mismo. */
export function ProveedorDatos({ children }: { children: ReactNode }) {
  const { id } = usePerfil()
  const parametro = useSearchParams()[0].get('cambiar')
  const cambiando = parametro && UUID.test(parametro) ? parametro : null
  const [carga, setCarga] = useState<Carga<Datos>>({ tipo: 'cargando' })
  const pedido = useRef(0)
  const pedidoPara = useRef<string | null | undefined>(undefined)

  const cargar = useCallback(async (para: string | null, deFondo = false) => {
    const n = ++pedido.current
    pedidoPara.current = para
    try {
      const datos = await traer(id, para)
      if (n === pedido.current) setCarga({ tipo: 'listo', datos })
      return datos
    } catch (error) {
      if (n === pedido.current) {
        setCarga((previa) => (deFondo && previa.tipo === 'listo' ? previa : { tipo: 'error', codigo: codigoDe(error) }))
      }
      return null
    }
  }, [id])

  useEffect(() => {
    if (pedidoPara.current !== cambiando) void cargar(cambiando)
  }, [cambiando, cargar])

  // Al volver a la app, los lugares pueden haber cambiado.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') void cargar(pedidoPara.current ?? null, true)
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])

  const reintentar = useCallback(() => {
    setCarga({ tipo: 'cargando' })
    void cargar(cambiando)
  }, [cargar, cambiando])

  // Al empezar un cambio, qué se puede elegir es otra cosa: no se muestra lo anterior.
  const vieja = cambiando !== null && carga.tipo === 'listo' && carga.datos.cambiando !== cambiando
  return (
    <ContextoDatos value={{ carga: vieja ? { tipo: 'cargando' } : carga, cambiando, recargar: cargar, reintentar }}>
      {children}
    </ContextoDatos>
  )
}

export function useDatos(): Contexto {
  const contexto = useContext(ContextoDatos)
  if (!contexto) throw new Error('useDatos va adentro de ProveedorDatos')
  return contexto
}
