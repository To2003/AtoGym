import './estilos.css' // Primero: define el orden de las capas para el resto del CSS.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './lib/instalar'

// Después de publicar una versión, una pestaña vieja puede pedir una parte que ya no existe: se recarga, una sola vez.
window.addEventListener('vite:preloadError', (evento) => {
  const ultima = Number(sessionStorage.getItem('recarga') ?? 0)
  if (Date.now() - ultima < 10_000) return
  evento.preventDefault()
  sessionStorage.setItem('recarga', String(Date.now()))
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
