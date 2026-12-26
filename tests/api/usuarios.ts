import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import pg from 'pg'
import type { Database } from '../../src/lib/tipos-db'
import { local } from './entorno'

export type Cliente = SupabaseClient<Database>
export type Usuario = { id: string; api: Cliente }

const CLAVE = 'clave-de-prueba'
const opciones = { auth: { persistSession: false, autoRefreshToken: false } }
const servicio = createClient(local.API_URL, local.SECRET_KEY, opciones)

/** Conexión directa, para preparar datos y verificar lo que quedó en la base. */
export const db = new pg.Pool({ connectionString: local.DB_URL })

export const anonimo = (): Cliente => createClient<Database>(local.API_URL, local.PUBLISHABLE_KEY, opciones)

export async function crearUsuario(nombre: string): Promise<Usuario> {
  const email = `${nombre}-${crypto.randomUUID()}@test.local`
  const { data, error } = await servicio.auth.admin.createUser({
    email,
    password: CLAVE,
    email_confirm: true,
    user_metadata: { nombre },
  })
  if (error) throw error
  const api = anonimo()
  const ingreso = await api.auth.signInWithPassword({ email, password: CLAVE })
  if (ingreso.error) throw ingreso.error
  return { id: data.user.id, api }
}
