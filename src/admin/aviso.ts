import { createContext, useContext } from 'react'

export const ContextoAviso = createContext<(texto: string) => void>(() => {})
/** Muestra abajo, por unos segundos, que algo salió bien. */
export const useAvisar = () => useContext(ContextoAviso)
