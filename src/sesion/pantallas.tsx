import { useState, type ReactNode, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Boton, Campo, Pantalla } from '../componentes/basicos'
import { NOMBRE_APP } from '../lib/marca'
import { enlaceVencido, supabase } from '../lib/supabase'
import { mensajeDeAuth } from './errores'
import { SinDatos } from './Guardas'
import { useSesion } from './Sesion'

type ErrorAuth = { code?: string | undefined; name?: string }
const enlace = 'font-medium underline underline-offset-4'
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
  return { enviando, error, onSubmit }
}

function Formulario({ envio, boton, children }: { envio: ReturnType<typeof useEnvio>; boton: string; children: ReactNode }) {
  return (
    <form onSubmit={envio.onSubmit} className="flex flex-col gap-4">
      {children}
      {envio.error && <p role="alert" className="text-red-700">{mensajeDeAuth(envio.error)}</p>}
      <Boton type="submit" disabled={envio.enviando}>{envio.enviando ? 'Un segundo…' : boton}</Boton>
    </form>
  )
}

const CampoEmail = (props: { defaultValue?: string }) => (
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
    <Pantalla titulo={`Entrá a ${NOMBRE_APP}`}>
      {estado.tipo === 'afuera' && estado.baja && (
        <p role="alert" className="text-red-700">Tu cuenta está dada de baja. Hablá con el gimnasio para reactivarla.</p>
      )}
      <Formulario envio={envio} boton="Entrar">
        <CampoEmail />
        <Campo etiqueta="Clave" name="clave" type="password" autoComplete="current-password" required />
      </Formulario>
      {enlaceVencido && !sinConfirmar && (
        <p role="alert">Ese enlace venció o ya se usó. Si ya confirmaste tu email, entrá. Si no, pedí otro acá abajo.</p>
      )}
      {(sinConfirmar || enlaceVencido) && <Reenviar email={email} />}
      <Link to="/recuperar" className={enlace}>Me olvidé la clave</Link>
      <Link to="/registro" className={enlace}>Soy nuevo, quiero registrarme</Link>
    </Pantalla>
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

export function Registro() {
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
      <Pantalla titulo="Revisá tu email">
        <p role="status">Te mandamos un enlace a <strong>{enviadoA}</strong>. Tocalo para confirmar tu cuenta.</p>
        <p>Si no aparece, fijate en la carpeta de spam.</p>
        <Link to="/entrar" className={enlace}>Volver a entrar</Link>
      </Pantalla>
    )
  }
  return (
    <Pantalla titulo="Creá tu cuenta">
      <Formulario envio={envio} boton="Registrarme">
        <Campo etiqueta="Nombre" name="nombre" autoComplete="given-name" maxLength={80} pattern=".*\S.*" required />
        <Campo etiqueta="Apellido" name="apellido" autoComplete="family-name" maxLength={80} pattern=".*\S.*" required />
        <Campo etiqueta="Teléfono (opcional)" name="telefono" type="tel" autoComplete="tel" maxLength={30}
          ayuda="Para que el gimnasio te pueda escribir por WhatsApp." />
        <CampoEmail />
        <Campo etiqueta="Clave" name="clave" type="password" autoComplete="new-password" minLength={8} maxLength={72} required
          ayuda="8 caracteres como mínimo." />
      </Formulario>
      <Link to="/entrar" className={enlace}>Ya tengo cuenta</Link>
    </Pantalla>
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
    <Pantalla titulo="Recuperá tu clave">
      {enviado ? (
        <p role="status">Si hay una cuenta con ese email, te mandamos un enlace para elegir una clave nueva. Fijate también en spam.</p>
      ) : (
        <Formulario envio={envio} boton="Mandame el enlace"><CampoEmail /></Formulario>
      )}
      <Link to="/entrar" className={enlace}>Volver a entrar</Link>
    </Pantalla>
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
  if (estado.tipo === 'cargando') return <Pantalla titulo="Un segundo…"><p role="status">Revisando el enlace.</p></Pantalla>
  if (estado.tipo === 'error') return <SinDatos reintentar={reintentar} />
  if (estado.tipo !== 'adentro') {
    return (
      <Pantalla titulo="Ese enlace ya no sirve">
        <p role="alert">Venció o ya se usó. Pedí uno nuevo y usalo dentro de la hora.</p>
        <Link to="/recuperar" className={enlace}>Pedir otro enlace</Link>
      </Pantalla>
    )
  }
  return (
    <Pantalla titulo="Elegí tu clave nueva">
      <Formulario envio={envio} boton="Guardar clave">
        <Campo etiqueta="Clave nueva" name="clave" type="password" autoComplete="new-password" minLength={8} maxLength={72} required
          ayuda="8 caracteres como mínimo." />
      </Formulario>
    </Pantalla>
  )
}
