import { createClient } from '@supabase/supabase-js'
import type { Database } from './tipos-db'

function requerida(nombre: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_PUBLISHABLE_KEY'): string {
  const valor = import.meta.env[nombre]
  if (!valor) throw new Error(`Falta ${nombre}. Mirá .env.example.`)
  return valor
}

/** Los enlaces de email vencidos vuelven con el error en el hash. Se lee antes de que el cliente lo procese. */
export const enlaceVencido = new URLSearchParams(window.location.hash.slice(1)).has('error_code')

export const supabase = createClient<Database>(
  requerida('VITE_SUPABASE_URL'),
  requerida('VITE_SUPABASE_PUBLISHABLE_KEY'),
)
