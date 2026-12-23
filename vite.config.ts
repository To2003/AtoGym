import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Escribe dist/_headers (lo lee Cloudflare). El navegador solo puede hablar con esta web y con Supabase. */
function cabeceras(): Plugin {
  let supabase = ''
  return {
    name: 'cabeceras',
    apply: 'build',
    configResolved({ mode, root }) {
      const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: clave } = loadEnv(mode, root)
      if (!url || !clave) throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY.')
      if (!clave.startsWith('sb_publishable_')) throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY tiene que ser la clave pública (sb_publishable_…).')
      supabase = new URL(url).origin
    },
    generateBundle() {
      const csp = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data:", "manifest-src 'self'",
        `connect-src 'self' ${supabase}`, "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join('; ')
      this.emitFile({ type: 'asset', fileName: '_headers', source: `/*
  Content-Security-Policy: ${csp}
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/assets/*
  Cache-Control: public, max-age=31536000, immutable
` })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cabeceras()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.test.ts'] } },
      { extends: true, test: { name: 'api', include: ['tests/api/**/*.test.ts'], fileParallelism: false } },
    ],
  },
})
