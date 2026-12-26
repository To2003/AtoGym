import { execFileSync } from 'node:child_process'

type Estado = { API_URL: string; DB_URL: string; PUBLISHABLE_KEY: string; SECRET_KEY: string }

/** Datos del Supabase local. La clave secreta solo se usa en tests y se lee en el momento. */
export const local: Estado = JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' }),
)
