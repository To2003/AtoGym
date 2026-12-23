import { useState } from 'react'
import { Boton } from '../componentes/basicos'
import { DIAS } from '../lib/fechas'
import { pedir } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import { useCarga } from '../lib/useCarga'
import { CamposClase, Cargado, Confirmar, ElegirActividad, Formu, Lista, rpc, Titulo } from './piezas'

const traer = () => pedir(() => supabase.from('horarios').select('*, actividad:actividades!inner(id, nombre, color)')
  .eq('activo', true).order('dia_semana').order('hora').order('id'))
type Horario = Awaited<ReturnType<typeof traer>>[number]

const guardar = (h: Horario, cambios: Partial<Record<'hora' | 'profe', string>> & { duracion_min?: number; cupo?: number; activo?: boolean }) => {
  const x = { ...h, ...cambios }
  return pedir(() => rpc('guardar_horario', {
    p_id: h.id, p_actividad: h.actividad.id, p_dia_semana: h.dia_semana, p_hora: x.hora, p_duracion: x.duracion_min, p_cupo: x.cupo, p_profe: x.profe ?? '', p_activo: x.activo,
  }))
}

export function Horarios() {
  const { carga, recargar, reintentar } = useCarga(traer)
  const [abierto, setAbierto] = useState<string | null>(null)
  const listo = () => { setAbierto(null); return recargar() }
  return (
    <>
      <Titulo costado={abierto !== 'nuevo' && <Boton chico onClick={() => setAbierto('nuevo')}>Agregar horario</Boton>}>Horarios</Titulo>
      {abierto === 'nuevo' && (
        <section className="caja">
          <h2>Horario nuevo, todas las semanas</h2>
          <Formu boton="Crear horario" listo="Horario creado. Las clases ya están en la agenda." alCancelar={() => setAbierto(null)} alTerminar={listo}
            guardar={(d) => pedir(() => rpc('guardar_horario', {
              p_id: null as unknown as string, p_actividad: d.texto('actividad'), p_dia_semana: d.numero('dia'), p_hora: d.texto('hora'),
              p_duracion: d.numero('duracion'), p_cupo: d.numero('cupo'), p_profe: d.texto('profe'), p_activo: true,
            }))}>
            <ElegirActividad />
            <Lista etiqueta="Día" name="dia">{DIAS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</Lista>
            <CamposClase />
          </Formu>
        </section>
      )}
      <Cargado carga={carga} reintentar={reintentar}>
        {(horarios) => horarios.length === 0 ? <p>Todavía no hay horarios. Primero cargá las actividades y después agregá el primero.</p> : DIAS.map((nombre, i) => {
          const delDia = horarios.filter((h) => h.dia_semana === i + 1)
          return delDia.length > 0 && (
            <section key={nombre}>
              <h2>{nombre}</h2>
              <ul className="lista">
                {delDia.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center gap-3 py-2.5" aria-label={`${h.actividad.nombre} ${h.hora.slice(0, 5)}`}>
                    <span className="hora">{h.hora.slice(0, 5)}</span>
                    <span className="color" style={{ background: h.actividad.color }} />
                    <span className="min-w-40 flex-1"><strong className="block">{h.actividad.nombre}</strong><span className="gris">{h.duracion_min} minutos, cupo {h.cupo}{h.profe && `, con ${h.profe}`}</span></span>
                    {abierto === h.id ? (
                      <div className="caja w-full">
                        <p>Cambia todas las clases futuras, menos las que editaste una por una. Les avisamos a los anotados. Para cambiar el día o la actividad, desactivalo y creá otro.</p>
                        <Formu boton="Guardar horario" listo="Horario guardado." alCancelar={() => setAbierto(null)} alTerminar={listo}
                          guardar={(d) => guardar(h, { hora: d.texto('hora'), duracion_min: d.numero('duracion'), cupo: d.numero('cupo'), profe: d.texto('profe') })}>
                          <CamposClase hora={h.hora.slice(0, 5)} duracion={h.duracion_min} cupo={h.cupo} profe={h.profe} />
                        </Formu>
                      </div>
                    ) : (
                      <>
                        <Boton chico claro onClick={() => setAbierto(h.id)}>Editar</Boton>
                        <Confirmar boton="Desactivar" confirmar="Desactivar horario" listo="Horario desactivado." alTerminar={listo} accion={() => guardar(h, { activo: false })}
                          pregunta={<p>Se cancelan todas sus clases futuras, terminan sus turnos fijos y les avisamos a los anotados. <strong>No se puede volver a activar.</strong></p>} />
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </Cargado>
    </>
  )
}
