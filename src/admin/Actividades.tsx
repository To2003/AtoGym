import { useState } from 'react'
import { Boton, Campo } from '../componentes/basicos'
import { pedir } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import { useCarga } from '../lib/useCarga'
import { actividades } from './datos'
import { Cargado, Confirmar, Formu, Titulo } from './piezas'

const Campos = ({ nombre, color = '#2456e6' }: { nombre?: string; color?: string }) => (
  <div className="dos">
    <Campo etiqueta="Nombre" name="nombre" maxLength={60} pattern=".*\S.*" required defaultValue={nombre} />
    <Campo etiqueta="Color" name="color" type="color" defaultValue={color} />
  </div>
)

export function Actividades() {
  const { carga, recargar, reintentar } = useCarga(actividades)
  const [abierto, setAbierto] = useState<string | null>(null)
  const listo = () => { setAbierto(null); return recargar() }
  const activar = (id: string, activa: boolean) => pedir(() => supabase.from('actividades').update({ activa }).eq('id', id).select().single())
  return (
    <>
      <Titulo costado={abierto !== 'nueva' && <Boton chico onClick={() => setAbierto('nueva')}>Agregar actividad</Boton>}>Actividades</Titulo>
      {abierto === 'nueva' && (
        <section className="caja">
          <Formu boton="Crear actividad" listo="Actividad creada." alCancelar={() => setAbierto(null)} alTerminar={listo}
            guardar={(d) => pedir(() => supabase.from('actividades').insert({ nombre: d.texto('nombre'), color: d.texto('color') }).select().single())}>
            <Campos />
          </Formu>
        </section>
      )}
      <Cargado carga={carga} reintentar={reintentar}>
        {(todas) => todas.length === 0 ? <p>Todavía no hay actividades. Agregá la primera para poder crear horarios.</p> : (
          <ul className="lista">
            {todas.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5" aria-label={a.nombre}>
                <span className="color" style={{ background: a.color }} />
                <span className="min-w-40 flex-1"><strong className="block">{a.nombre}</strong>{!a.activa && <span className="gris">Desactivada</span>}</span>
                {abierto === a.id ? (
                  <div className="caja w-full">
                    <Formu boton="Guardar actividad" listo="Actividad guardada." alCancelar={() => setAbierto(null)} alTerminar={listo}
                      guardar={(d) => pedir(() => supabase.from('actividades').update({ nombre: d.texto('nombre'), color: d.texto('color') }).eq('id', a.id).select().single())}>
                      <Campos nombre={a.nombre} color={a.color} />
                    </Formu>
                  </div>
                ) : (
                  <>
                    <Boton chico claro onClick={() => setAbierto(a.id)}>Editar</Boton>
                    {a.activa
                      ? <Confirmar boton="Desactivar" confirmar="Desactivar actividad" listo="Actividad desactivada." alTerminar={listo} accion={() => activar(a.id, false)}
                          pregunta={<p>No se generan clases nuevas. <strong>Las que ya están en la agenda siguen en pie:</strong> si tampoco van, desactivá sus horarios.</p>} />
                      : <Confirmar boton="Activar" confirmar="Activar actividad" listo="Actividad activada." alTerminar={listo} accion={() => activar(a.id, true)}
                          pregunta={<p>Esta noche se vuelven a generar las clases de sus horarios.</p>} />}
                    <Confirmar boton="Borrar" confirmar="Borrar actividad" listo="Actividad borrada." alTerminar={listo}
                      pregunta={<p>Solo se puede borrar si nunca tuvo horarios ni clases.</p>}
                      accion={() => pedir(() => supabase.from('actividades').delete().eq('id', a.id))} />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Cargado>
    </>
  )
}
