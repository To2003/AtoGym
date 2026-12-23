import type { ComponentProps, ReactNode } from 'react'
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

export function Campo({ etiqueta, ayuda, name, ...resto }: CampoProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="font-semibold">{etiqueta}</label>
      <input id={name} name={name} aria-describedby={ayuda ? `${name}-ayuda` : undefined} className="campo" {...resto} />
      {ayuda && <p id={`${name}-ayuda`} className="gris text-sm">{ayuda}</p>}
    </div>
  )
}

export function Boton({ claro = false, ...resto }: Omit<ComponentProps<'button'>, 'className'> & { claro?: boolean }) {
  return <button type="button" className={claro ? 'boton claro' : 'boton'} {...resto} />
}
