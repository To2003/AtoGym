import { comienzoDe, sumarDias } from '../lib/fechas'
import { pedir, pedirTodo } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import type { Database } from '../lib/tipos-db'

type Fila = Database['public']['Functions']['admin_alumnos']['Returns'][number]
type Vacias = 'telefono' | 'plan' | 'habilitado_hasta' | 'apto_vence'
// Los tipos generados no saben qué columnas de una función pueden venir vacías.
export type Alumno = Omit<Fila, Vacias> & { [K in Vacias]: Fila[K] | null }

const CLASE = `id, inicio, fin, cupo, profe, cancelada, horario, actividad:actividades!inner(id, nombre, color),
  reservas(id, estado, asistencia, alumno:perfiles!inner(id, nombre, apellido)),
  espera:lista_espera(id, creada_en, alumno:perfiles!inner(id, nombre, apellido))` as const

export const clasesDe = (dia: string) => pedir(() => supabase.from('clases').select(CLASE)
  .gte('inicio', comienzoDe(dia)).lt('inicio', comienzoDe(sumarDias(dia, 1))).order('inicio').order('id'))
export type Clase = Awaited<ReturnType<typeof clasesDe>>[number]
export const claseDe = (id: string) => pedir(() => supabase.from('clases').select(CLASE).eq('id', id).maybeSingle())

export const alumnos = () => pedirTodo<Alumno>((desde, hasta) => supabase.rpc('admin_alumnos').range(desde, hasta))
export const alumnoDe = (id: string) =>
  pedir(() => supabase.rpc('admin_alumnos').eq('id', id).maybeSingle()) as Promise<Alumno | null>
export const actividades = () => pedir(() => supabase.from('actividades').select('*').order('nombre'))

export const anotadosDe = (c: Clase) => c.reservas.filter((r) => r.estado === 'reservada').sort((a, b) => nombreDe(a.alumno).localeCompare(nombreDe(b.alumno), 'es'))
export const empezo = (c: { inicio: string }) => new Date(c.inicio).getTime() <= Date.now()
export const nombreDe = (p: { nombre: string; apellido: string }) => `${p.nombre} ${p.apellido}`.trim() || 'Sin nombre'
