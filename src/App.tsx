import { useEffect, useState } from 'react'
import { NOMBRE_APP } from './lib/marca'
import { hayConexion } from './lib/supabase'

const TEXTOS = {
  probando: 'Conectando…',
  ok: 'Conectado a Supabase',
  error: 'No pudimos conectar. Fijate si Supabase está corriendo.',
}

/** Página provisoria de H0. Se reemplaza por las rutas en H1. */
export function App() {
  const [estado, setEstado] = useState<keyof typeof TEXTOS>('probando')

  useEffect(() => {
    void hayConexion().then((ok) => setEstado(ok ? 'ok' : 'error'))
  }, [])

  return (
    <main className="grid min-h-dvh place-content-center gap-2 p-6 text-center">
      <h1 className="text-4xl font-bold">{NOMBRE_APP}</h1>
      <p role="status">{TEXTOS[estado]}</p>
    </main>
  )
}
