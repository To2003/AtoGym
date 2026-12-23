import type { ComponentProps, ReactNode } from 'react'

export function Pantalla({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-bold">{titulo}</h1>
      {children}
    </main>
  )
}

type CampoProps = Omit<ComponentProps<'input'>, 'name'> & { etiqueta: string; name: string; ayuda?: string }

export function Campo({ etiqueta, ayuda, name, ...resto }: CampoProps) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="font-medium">{etiqueta}</label>
      <input
        id={name}
        name={name}
        aria-describedby={ayuda ? `${name}-ayuda` : undefined}
        className="min-h-12 rounded-lg border border-neutral-500 px-3 text-base"
        {...resto}
      />
      {ayuda && <p id={`${name}-ayuda`} className="text-sm text-neutral-600">{ayuda}</p>}
    </div>
  )
}

export function Boton({ className = '', ...resto }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-60 ${className}`}
      {...resto}
    />
  )
}
