import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { NOMBRE_APP } from '../lib/marca'

/** Pantalla suelta, sin menú: cargando y errores. Las de entrar usan `Portal`. */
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

type CampoProps = Omit<ComponentProps<'input'>, 'name'> & { etiqueta: string; name: string; ayuda?: string; error?: string | undefined }

/** Las reglas son las del propio input (required, type, minLength); acá solo se dicen en criollo y junto al campo. */
function queFalta({ validity: v, minLength, min, max, validationMessage }: HTMLInputElement): string {
  if (v.valueMissing || v.patternMismatch) return 'Completá este dato.'
  if (v.typeMismatch) return 'Escribí el email completo, como ana@mail.com.'
  if (v.tooShort) return `Usá ${minLength} caracteres como mínimo.`
  if (v.rangeUnderflow && !Number.isNaN(Number(min))) return `Tiene que ser ${min} o más.`
  if (v.rangeOverflow && !Number.isNaN(Number(max))) return `Tiene que ser ${max} o menos.`
  return validationMessage
}

export function Campo({ etiqueta, ayuda, error, type, onInput, ...resto }: CampoProps) {
  const id = useId()
  const entrada = useRef<HTMLInputElement>(null)
  const [falta, setFalta] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)
  const esClave = type === 'password'

  // La clave vuelve a taparse al enviar: así los gestores la reconocen y la guardan.
  useEffect(() => {
    const form = entrada.current?.form
    if (!esClave || !form) return
    const tapar = () => setVisible(false)
    form.addEventListener('submit', tapar)
    return () => form.removeEventListener('submit', tapar)
  }, [esClave])

  const mensaje = falta ?? error
  const descripcion = [mensaje && `${id}-error`, ayuda && `${id}-ayuda`].filter(Boolean).join(' ')
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{etiqueta}</label>
      <div className="entrada">
        <input
          id={id}
          ref={entrada}
          type={esClave && visible ? 'text' : type}
          className="campo"
          aria-invalid={mensaje ? true : undefined}
          aria-describedby={descripcion || undefined}
          {...(esClave && { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false })}
          onInvalid={(e) => {
            e.preventDefault()
            setFalta(queFalta(e.currentTarget))
            if (e.currentTarget.form?.querySelector('input:invalid, select:invalid, textarea:invalid') === e.currentTarget) e.currentTarget.focus()
          }}
          onInput={(e) => {
            if (falta) setFalta(e.currentTarget.validity.valid ? null : queFalta(e.currentTarget))
            onInput?.(e)
          }}
          {...resto}
        />
        {esClave && (
          <button type="button" className="ver" onMouseDown={(e) => e.preventDefault()} onClick={() => setVisible(!visible)}>
            {visible ? 'Ocultar' : 'Ver'}<span className="sr-only"> la clave</span>
          </button>
        )}
      </div>
      {mensaje && (
        <p id={`${id}-error`} role={falta ? undefined : 'alert'} className="error-campo">
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 1 19.5 18.5H.5z" fill="currentColor" />
            <path d="M10 7v5M10 14.2v2" stroke="#fff" strokeWidth="2.2" />
          </svg>
          {mensaje}
        </p>
      )}
      {ayuda && <p id={`${id}-ayuda`} className="gris text-sm">{ayuda}</p>}
    </div>
  )
}

type BotonProps = Omit<ComponentProps<'button'>, 'className'> & { claro?: boolean; chico?: boolean }

export function Boton({ claro = false, chico = false, ...resto }: BotonProps) {
  return <button type="button" className={`boton${claro ? ' claro' : ''}${chico ? ' chico' : ''}`} {...resto} />
}
