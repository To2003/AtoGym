import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { Database } from '../lib/tipos-db'

export type Perfil = Database['public']['Tables']['perfiles']['Row']

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'afuera'; baja?: boolean }
  | { tipo: 'error' }
  | { tipo: 'adentro'; perfil: Perfil }

type Contexto = { estado: Estado; reintentar: () => void; cambiarPerfil: (perfil: Perfil) => void }
const ContextoSesion = createContext<Contexto | null>(null)

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<string | null | undefined>(undefined)
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    // Adentro de este aviso no se puede llamar a Supabase: se bloquearía. Solo guarda el id.
    const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => setUsuario(sesion?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (usuario === undefined) return
    if (usuario === null) {
      setEstado((previo) => (previo.tipo === 'afuera' ? previo : { tipo: 'afuera' }))
      return
    }
    let vigente = true
    setEstado({ tipo: 'cargando' })
    void supabase
      .from('perfiles')
      .select('*')
      .eq('id', usuario)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!vigente) return
        if (error) return setEstado({ tipo: 'error' })
        if (data) return setEstado({ tipo: 'adentro', perfil: data })
        // Sesión válida sin perfil visible: la cuenta está dada de baja.
        setEstado({ tipo: 'afuera', baja: true })
        void supabase.auth.signOut({ scope: 'local' })
      })
    return () => {
      vigente = false
    }
  }, [usuario, intento])

  const reintentar = useCallback(() => {
    setEstado({ tipo: 'cargando' })
    setIntento((n) => n + 1)
  }, [])

  const cambiarPerfil = useCallback((perfil: Perfil) => setEstado({ tipo: 'adentro', perfil }), [])

  return <ContextoSesion value={{ estado, reintentar, cambiarPerfil }}>{children}</ContextoSesion>
}

export function useSesion(): Contexto {
  const contexto = useContext(ContextoSesion)
  if (!contexto) throw new Error('useSesion va adentro de ProveedorSesion')
  return contexto
}

/** Perfil de quien entró. Solo para pantallas detrás de una guarda. */
export function usePerfil(): Perfil {
  const { estado } = useSesion()
  if (estado.tipo !== 'adentro') throw new Error('usePerfil va detrás de una guarda de sesión')
  return estado.perfil
}
