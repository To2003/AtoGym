import { useState, type SubmitEvent } from 'react'
import { Boton, Campo } from '../componentes/basicos'
import { codigoDe, mensajeDe, pedir, type Codigo } from '../lib/pedidos'
import { esIphone, instalar, instalada, useInstalable } from '../lib/instalar'
import { supabase } from '../lib/supabase'
import { usePerfil, useSesion } from '../sesion/Sesion'
import { useHoja } from './Hoja'
import { Pared } from './piezas'

export function MiPerfil() {
  const perfil = usePerfil()
  const { cambiarPerfil } = useSesion()
  const { avisar } = useHoja()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<Codigo | null>(null)

  async function guardar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    const datos = new FormData(evento.currentTarget)
    const texto = (campo: string) => String(datos.get(campo)).trim()
    setEnviando(true)
    setError(null)
    try {
      cambiarPerfil((await pedir(() => supabase.from('perfiles')
        .update({ nombre: texto('nombre'), apellido: texto('apellido'), telefono: texto('telefono') || null })
        .eq('id', perfil.id).select().single()))!)
      avisar('Datos guardados.')
    } catch (e) {
      setError(codigoDe(e))
    }
    setEnviando(false)
  }

  return (
    <>
      <Pared titulo="Tu perfil"><div className="pb-5" /></Pared>
      <div className="centro piso">
        <form onSubmit={guardar} className="flex flex-col gap-4">
          <Campo etiqueta="Nombre" name="nombre" autoComplete="given-name" maxLength={80} pattern=".*\S.*" required defaultValue={perfil.nombre} />
          <Campo etiqueta="Apellido" name="apellido" autoComplete="family-name" maxLength={80} pattern=".*\S.*" required defaultValue={perfil.apellido} />
          <Campo etiqueta="Teléfono (opcional)" name="telefono" type="tel" autoComplete="tel" maxLength={30} defaultValue={perfil.telefono ?? ''}
            ayuda="Para que el gimnasio te pueda escribir por WhatsApp." />
          {error && <p role="alert" className="alerta">{mensajeDe(error)}</p>}
          <Boton type="submit" disabled={enviando}>{enviando ? 'Un segundo…' : 'Guardar datos'}</Boton>
        </form>
        <Instalar />
        <Boton claro onClick={() => void supabase.auth.signOut({ scope: 'local' })}>Salir</Boton>
      </div>
    </>
  )
}

/** Cómo dejar la app en la pantalla de inicio. Si ya está instalada, no aparece. */
function Instalar() {
  const instalable = useInstalable()
  if (instalada() || (!instalable && !esIphone())) return null
  return (
    <section>
      <h2>Tené la app a mano</h2>
      {instalable ? <Boton claro onClick={() => void instalar()}>Instalar en este dispositivo</Boton> : (
        <ol className="list-inside list-decimal">
          <li>Tocá <strong>Compartir</strong>, el cuadrado con la flecha hacia arriba.</li>
          <li>Elegí <strong>Agregar a inicio</strong>.</li>
          <li>Tocá <strong>Agregar</strong>.</li>
        </ol>
      )}
    </section>
  )
}
