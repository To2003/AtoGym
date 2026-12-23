import { createClient } from '@supabase/supabase-js'

function requerida(nombre: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_PUBLISHABLE_KEY'): string {
  const valor = import.meta.env[nombre]
  if (!valor) throw new Error(`Falta ${nombre}. Mirá .env.example.`)
  return valor
}

const url = requerida('VITE_SUPABASE_URL')
const clave = requerida('VITE_SUPABASE_PUBLISHABLE_KEY')

export const supabase = createClient(url, clave)

export async function hayConexion(): Promise<boolean> {
  try {
    const respuesta = await fetch(`${url}/auth/v1/health`, { headers: { apikey: clave } })
    return respuesta.ok
  } catch {
    return false
  }
}
