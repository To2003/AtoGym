import { useSyncExternalStore } from 'react'

type PedidoInstalar = Event & { prompt: () => Promise<unknown> }
let pedido: PedidoInstalar | null = null
const oyentes = new Set<() => void>()
const cambiar = (nuevo: PedidoInstalar | null) => {
  pedido = nuevo
  oyentes.forEach((avisar) => avisar())
}

// Chrome lo manda una sola vez y temprano: por eso se escucha desde que arranca la app.
window.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault()
  cambiar(evento as PedidoInstalar)
})
window.addEventListener('appinstalled', () => cambiar(null))

export const useInstalable = () => useSyncExternalStore((avisar) => {
  oyentes.add(avisar)
  return () => oyentes.delete(avisar)
}, () => pedido !== null)

export async function instalar() {
  const actual = pedido
  cambiar(null)
  await actual?.prompt()
}

export const instalada = () => window.matchMedia('(display-mode: standalone)').matches
/** Los iPad nuevos dicen ser Mac, pero con pantalla táctil. */
export const esIphone = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)
