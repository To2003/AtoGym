import { useId, type ComponentProps, type ReactNode } from 'react'
import { NOMBRE_APP } from '../lib/marca'

/** Pantalla suelta, sin menú: entrar, registro, errores. */
export function Pantalla({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="flex-1">
      <header className="pared">
        <div className="centro pb-8">
          <span className="logo">{NOMBRE_APP}</span>
          <h1 className="enorme mt-14">{titulo}</h1>
        </div>
      </header>
      <div className="centro flex flex-col gap-4 py-7">{children}</div>
    </main>
  )
}

type CampoProps = Omit<ComponentProps<'input'>, 'name'> & { etiqueta: string; name: string; ayuda?: string }

export function Campo({ etiqueta, ayuda, ...resto }: CampoProps) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{etiqueta}</label>
      <input id={id} aria-describedby={ayuda ? `${id}-ayuda` : undefined} className="campo" {...resto} />
      {ayuda && <p id={`${id}-ayuda`} className="gris text-sm">{ayuda}</p>}
    </div>
  )
}

type BotonProps = Omit<ComponentProps<'button'>, 'className'> & { claro?: boolean; chico?: boolean }

export function Boton({ claro = false, chico = false, ...resto }: BotonProps) {
  return <button type="button" className={`boton${claro ? ' claro' : ''}${chico ? ' chico' : ''}`} {...resto} />
}
