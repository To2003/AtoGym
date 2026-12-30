import { useState, type ReactNode, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Boton, Campo } from '../componentes/basicos'
import { Disco, type EstadoDisco } from '../componentes/garage'
import { NOMBRE_APP } from '../lib/marca'
import { enlaceVencido, supabase } from '../lib/supabase'
import { campoDelError, mensajeDeAuth } from './errores'
import { SinDatos } from './Guardas'
import { Portal } from './Portal'
import { useSesion } from './Sesion'

type ErrorAuth = { code?: string | undefined; name?: string }
const enlace = 'enlace self-start'
const aca = (ruta: string) => `${window.location.origin}${ruta}`

/** Un envío por vez, con el error a la vista. `enviar` devuelve el error o null. */
function useEnvio(enviar: (datos: Record<string, string>) => Promise<ErrorAuth | null>) {
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<ErrorAuth | null>(null)
  async function onSubmit(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    const datos = Object.fromEntries([...new FormData(evento.currentTarget)].map(([k, v]) => [k, String(v)]))
    setEnviando(true)
    setError(null)
    setError(await enviar(datos))
    setEnviando(false)
  }
  const conCampo = campoDelError(error)
  /** El error de ese campo, para ponerlo al lado. */
  const errorDe = (campo: string) => (error && conCampo === campo ? mensajeDeAuth(error) : undefined)
  /** Al corregir algo, el error del campo se va. */
  const onInput = () => { if (conCampo) setError(null) }
  return { enviando, error, onSubmit, onInput, errorDe, general: error && !conCampo ? mensajeDeAuth(error) : null }
}

type FormularioProps = {
  envio: ReturnType<typeof useEnvio>
  boton: string
  children: ReactNode
  esperando?: boolean
  alEscribir?: (form: HTMLFormElement) => void
}

function Formulario({ envio, boton, children, esperando = envio.enviando, alEscribir }: FormularioProps) {
  return (
    <form
      onSubmit={envio.onSubmit}
      onInput={(e) => { envio.onInput(); alEscribir?.(e.currentTarget) }}
      className="flex flex-col gap-4"
    >
      {children}
      {envio.general && <p role="alert" className="alerta">{envio.general}</p>}
      <Boton type="submit" disabled={esperando}>{esperando ? <span className="esperando"><Disco />Un segundo…</span> : boton}</Boton>
    </form>
  )
}

const CampoEmail = (props: { error?: string | undefined }) => (
  <Campo etiqueta="Email" name="email" type="email" autoComplete="email" required {...props} />
)

export function Entrar() {
  const { estado } = useSesion()
  const [email, setEmail] = useState('')
  const envio = useEnvio(async (d) => {
    setEmail(d.email!)
    return (await supabase.auth.signInWithPassword({ email: d.email!, password: d.clave! })).error
  })
  const sinConfirmar = envio.error?.code === 'email_not_confirmed'

  return (
    <Portal titulo={`Entrá a ${NOMBRE_APP}`}>
      {estado.tipo === 'afuera' && estado.baja && (
        <p role="alert" className="alerta">Tu cuenta está dada de baja. Hablá con el gimnasio para reactivarla.</p>
      )}
      <Formulario envio={envio} boton="Entrar" esperando={envio.enviando || estado.tipo === 'cargando'}>
        <CampoEmail error={envio.errorDe('email')} />
        <Campo etiqueta="Clave" name="clave" type="password" autoComplete="current-password" required error={envio.errorDe('clave')} />
      </Formulario>
      {enlaceVencido && !sinConfirmar && (
        <p role="alert">Ese enlace venció o ya se usó. Si ya confirmaste tu email, entrá. Si no, pedí otro acá abajo.</p>
      )}
      {(sinConfirmar || enlaceVencido) && <Reenviar email={email} />}
      <div className="flex flex-wrap justify-between gap-x-6">
        <Link to="/registro" className={enlace}>Soy nuevo, quiero registrarme</Link>
        <Link to="/recuperar" className={enlace}>Me olvidé la clave</Link>
      </div>
    </Portal>
  )
}

function Reenviar({ email }: { email: string }) {
  const [enviado, setEnviado] = useState(false)
  const envio = useEnvio(async (d) => {
    const { error } = await supabase.auth.resend({
      type: 'signup', email: d['email-reenvio']!, options: { emailRedirectTo: aca('/entrar') },
    })
    setEnviado(!error)
    return error
  })
  if (enviado) return <p role="status">Listo. Si tu cuenta estaba sin confirmar, te llega un email nuevo en unos minutos.</p>
  return (
    <Formulario envio={envio} boton="Mandame otro email">
      <Campo key={email} etiqueta="Email para confirmar" name="email-reenvio" type="email" autoComplete="email" required defaultValue={email} />
    </Formulario>
  )
}

/** De adentro hacia afuera en la barra. El teléfono es opcional: su disco aparece solo si lo completa. */
const LUGARES = ['nombre', 'apellido', 'email', 'clave', 'telefono']

function discosDe(form: HTMLFormElement): EstadoDisco[] {
  return LUGARES.map((nombre) => {
    const campo = form.elements.namedItem(nombre) as HTMLInputElement
    if (campo.value.trim() && campo.validity.valid) return 'fuiste'
    return campo.required ? 'libre' : 'oculto'
  })
}

export function Registro() {
  const [discos, setDiscos] = useState<EstadoDisco[]>(['libre', 'libre', 'libre', 'libre', 'oculto'])
  const [enviadoA, setEnviadoA] = useState<string | null>(null)
  const envio = useEnvio(async (d) => {
    const { data, error } = await supabase.auth.signUp({
      email: d.email!,
      password: d.clave!,
      options: {
        emailRedirectTo: aca('/entrar'),
        data: { nombre: d.nombre, apellido: d.apellido, telefono: d.telefono },
      },
    })
    if (error) return error
    // Si el email ya existe, Supabase no da error: devuelve un usuario sin identidades.
    if (data.user?.identities?.length === 0) return { code: 'user_already_exists' }
    setEnviadoA(d.email!)
    return null
  })

  if (enviadoA) {
    return (
      <Portal titulo="Revisá tu email">
        <p role="status">Te mandamos un enlace a <strong>{enviadoA}</strong>. Tocalo para confirmar tu cuenta.</p>
        <p>Si no aparece, fijate en la carpeta de spam.</p>
        <Link to="/entrar" className={enlace}>Volver a entrar</Link>
      </Portal>
    )
  }
  return (
    <Portal titulo="Creá tu cuenta" discos={discos} seguir>
      <Formulario envio={envio} boton="Registrarme" alEscribir={(form) => setDiscos(discosDe(form))}>
        <Campo etiqueta="Nombre" name="nombre" autoComplete="given-name" maxLength={80} pattern=".*\S.*" required />
        <Campo etiqueta="Apellido" name="apellido" autoComplete="family-name" maxLength={80} pattern=".*\S.*" required />
        <Campo etiqueta="Teléfono (opcional)" name="telefono" type="tel" autoComplete="tel" maxLength={30}
          ayuda="Para que el gimnasio te pueda escribir por WhatsApp." />
        <CampoEmail error={envio.errorDe('email')} />
        <Campo etiqueta="Clave" name="clave" type="password" autoComplete="new-password" error={envio.errorDe('clave')} minLength={8} maxLength={72} required
          ayuda="8 caracteres como mínimo." />
      </Formulario>
      <Link to="/entrar" className={enlace}>Ya tengo cuenta</Link>
    </Portal>
  )
}

export function Recuperar() {
  const [enviado, setEnviado] = useState(false)
  const envio = useEnvio(async (d) => {
    const { error } = await supabase.auth.resetPasswordForEmail(d.email!, { redirectTo: aca('/nueva-clave') })
    setEnviado(!error)
    return error
  })
  return (
    <Portal titulo="Recuperá tu clave" suelto={!enviado}>
      {enviado ? (
        <p role="status">Si hay una cuenta con ese email, te mandamos un enlace para elegir una clave nueva. Fijate también en spam.</p>
      ) : (
        <Formulario envio={envio} boton="Mandame el enlace"><CampoEmail error={envio.errorDe('email')} /></Formulario>
      )}
      <Link to="/entrar" className={enlace}>Volver a entrar</Link>
    </Portal>
  )
}

/** Se llega con el enlace del email, que ya deja la sesión abierta. */
export function NuevaClave() {
  const { estado, reintentar } = useSesion()
  const navegar = useNavigate()
  const envio = useEnvio(async (d) => {
    const { error } = await supabase.auth.updateUser({ password: d.clave! })
    if (!error) void navegar('/', { replace: true })
    return error
  })
  if (estado.tipo === 'cargando') return <Portal titulo="Un segundo…"><p role="status">Revisando el enlace.</p></Portal>
  if (estado.tipo === 'error') return <SinDatos reintentar={reintentar} />
  if (estado.tipo !== 'adentro') {
    return (
      <Portal titulo="Ese enlace ya no sirve" suelto>
        <p role="alert">Venció o ya se usó. Pedí uno nuevo y usalo dentro de la hora.</p>
        <Link to="/recuperar" className={enlace}>Pedir otro enlace</Link>
      </Portal>
    )
  }
  return (
    <Portal titulo="Elegí tu clave nueva">
      <Formulario envio={envio} boton="Guardar clave">
        <Campo etiqueta="Clave nueva" name="clave" type="password" autoComplete="new-password" error={envio.errorDe('clave')} minLength={8} maxLength={72} required
          ayuda="8 caracteres como mínimo." />
      </Formulario>
    </Portal>
  )
}
