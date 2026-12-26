// Escribe .env.local con la URL y la clave pública del Supabase local.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const estado = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' }))
if (!estado.API_URL || !estado.PUBLISHABLE_KEY) throw new Error('Supabase local no está corriendo.')
writeFileSync(
  '.env.local',
  `VITE_SUPABASE_URL=${estado.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${estado.PUBLISHABLE_KEY}\n`,
)
console.log('.env.local listo')
