import type { ReactNode } from 'react'
import { BarraDiscos, Disco, Garage, type EstadoDisco } from '../componentes/garage'

type PortalProps = {
  titulo: string
  children: ReactNode
  discos?: EstadoDisco[]
  /** Un disco suelto en el piso, en lugar de la barra. */
  suelto?: boolean
  /** En el celular, la barra queda a la vista mientras se completa el formulario. */
  seguir?: boolean
}

const LISTA: EstadoDisco[] = ['fuiste', 'fuiste', 'fuiste']

/** Las pantallas de antes de entrar: el garage arriba (o a la izquierda) y el formulario. */
export function Portal({ titulo, children, discos = LISTA, suelto = false, seguir = false }: PortalProps) {
  const completa = discos.every((d) => d === 'fuiste' || d === 'oculto')
  return (
    <main className="portal" data-seguir={seguir || undefined}>
      <Garage>{suelto ? <Disco /> : <BarraDiscos discos={discos} trabada={completa} />}</Garage>
      <div className="lado">
        <h1 className="enorme">{titulo}</h1>
        {children}
      </div>
    </main>
  )
}
