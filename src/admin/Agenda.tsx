import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Boton, Campo } from '../componentes/basicos'
import { cuando, diaDe, fechaLarga, horaDe, hoy, mayuscula, sumarDias, diaSemana } from '../lib/fechas'
import { pedir } from '../lib/pedidos'
import { useCarga } from '../lib/useCarga'
import { anotadosDe, claseDe, clasesDe, empezo, nombreDe, type Clase } from './datos'
import { CamposClase, Cargado, Confirmar, ElegirActividad, ElegirAlumno, ElegirClase, Fallo, FilaClase, Formu, rpc, Titulo, useAccion, useForzable } from './piezas'

export function Agenda() {
  const [parametros] = useSearchParams()
  const clase = parametros.get('clase')
  return clase ? <UnaClase key={clase} id={clase} /> : <UnDia />
}

function UnDia() {
  const [parametros, setParametros] = useSearchParams()
  const pedido = parametros.get('dia') ?? ''
  const dia = /^\d{4}-\d\d-\d\d$/.test(pedido) && !Number.isNaN(Date.parse(pedido)) ? pedido : hoy()
  const irA = (d: string) => setParametros({ dia: d }, { replace: true })
  const { carga, recargar, reintentar } = useCarga(useCallback(() => clasesDe(dia), [dia]))
  const [creando, setCreando] = useState(false)
  // Mientras llega el día nuevo no se muestran las clases del anterior.
  const vieja = carga.tipo === 'listo' && carga.datos[0] && diaDe(carga.datos[0].inicio) !== dia
  return (
    <>
      <Titulo>{mayuscula(diaSemana(dia))} {fechaLarga(dia)}</Titulo>
      <div className="flex items-end gap-2">
        <Boton claro chico onClick={() => irA(sumarDias(dia, -1))} aria-label="Día anterior">‹</Boton>
        <Campo etiqueta="Día" name="dia" type="date" value={dia} onChange={(e) => e.target.value && irA(e.target.value)} />
        <Boton claro chico onClick={() => irA(sumarDias(dia, 1))} aria-label="Día siguiente">›</Boton>
      </div>
      <Cargado carga={vieja ? { tipo: 'cargando' } : carga} reintentar={reintentar}>
        {(clases) => clases.length === 0 ? <p>No hay clases este día.</p> : (
          <ul className="lista">
            {clases.map((c) => <li key={c.id}><Link className="item" to={`/admin/agenda?clase=${c.id}`}><FilaClase clase={c} /></Link></li>)}
          </ul>
        )}
      </Cargado>
      {!creando ? <Boton chico onClick={() => setCreando(true)}>Crear una clase</Boton> : (
        <section className="caja">
          <h2>Clase nueva, solo para este día</h2>
          <Formu boton="Crear clase" listo="Clase creada." alCancelar={() => setCreando(false)}
            alTerminar={() => { setCreando(false); return recargar() }}
            guardar={(d) => pedir(() => rpc('crear_clase', {
              p_actividad: d.texto('actividad'), p_fecha: dia, p_hora: d.texto('hora'), p_duracion: d.numero('duracion'), p_cupo: d.numero('cupo'), p_profe: d.texto('profe'),
            }))}>
            <ElegirActividad />
            <CamposClase />
          </Formu>
        </section>
      )}
    </>
  )
}

function UnaClase({ id }: { id: string }) {
  const { carga, recargar, reintentar } = useCarga(useCallback(() => claseDe(id), [id]))
  return (
    <Cargado carga={carga} reintentar={reintentar}>
      {(clase) => clase ? <Detalle clase={clase} recargar={recargar} /> : <p>Esa clase no existe. <Link className="enlace" to="/admin/agenda">Ir a la agenda</Link></p>}
    </Cargado>
  )
}

function Detalle({ clase: c, recargar }: { clase: Clase; recargar: () => Promise<void> }) {
  const [abierto, setAbierto] = useState<'anotar' | 'editar' | 'cancelar' | null>(null)
  const dia = diaDe(c.inicio)
  const anotados = anotadosDe(c)
  const abierta = !c.cancelada && !empezo(c)
  const listo = () => { setAbierto(null); return recargar() }
  const anotar = useForzable((alumno, forzar) => pedir(() => rpc('admin_reservar', { p_alumno: alumno, p_clase: c.id, p_forzar: forzar })), 'Quedó en la clase.', listo)
  return (
    <>
      <div>
        <Link className="enlace" to={`/admin/agenda?dia=${dia}`}>Ver el día</Link>
        <Titulo>{c.actividad.nombre}, {horaDe(c.inicio)}</Titulo>
        <p className="gris">{mayuscula(cuando(dia, hoy()))}, de {horaDe(c.inicio)} a {horaDe(c.fin)}{c.profe && `, con ${c.profe}`}</p>
        {c.cancelada && <p className="alerta">Cancelada</p>}
      </div>
      <section>
        <h2>{anotados.length} de {c.cupo} anotados</h2>
        {anotados.length === 0 ? <p>No hay nadie anotado.</p> : (
          <ul className="lista">
            {anotados.map((r) => <Anotado key={r.id} reserva={r} clase={c} recargar={recargar} />)}
          </ul>
        )}
        {c.espera.length > 0 && (
          <>
            <h2 className="mt-5">En espera</h2>
            <ol className="list-inside list-decimal">
              {[...c.espera].sort((a, b) => a.creada_en.localeCompare(b.creada_en)).map((e) => <li key={e.id}>{nombreDe(e.alumno)}</li>)}
            </ol>
          </>
        )}
      </section>
      {abierta && abierto === null && (
        <div className="acciones">
          <Boton chico onClick={() => setAbierto('anotar')}>Anotar a alguien</Boton>
          <Boton chico claro onClick={() => setAbierto('editar')}>Editar la clase</Boton>
          <Boton chico claro onClick={() => setAbierto('cancelar')}>Cancelar la clase</Boton>
        </div>
      )}
      {abierta && abierto === 'anotar' && (
        <section className="caja">
          <ElegirAlumno enviando={anotar.enviando} alElegir={(a) => anotar.probar(a)} />
          {anotar.cartel}
          <Boton chico claro onClick={() => setAbierto(null)}>Volver</Boton>
        </section>
      )}
      {abierta && abierto === 'editar' && (
        <section className="caja">
          <p>Vale solo para esta clase. A los anotados les avisamos, y si cambia la hora pueden cancelar gratis.</p>
          <Formu boton="Guardar cambios" listo="Clase actualizada." alCancelar={() => setAbierto(null)} alTerminar={listo}
            guardar={(d) => pedir(() => rpc('editar_clase', { p_clase: c.id, p_hora: d.texto('hora'), p_duracion: d.numero('duracion'), p_cupo: d.numero('cupo'), p_profe: d.texto('profe') }))}>
            <CamposClase hora={horaDe(c.inicio)} duracion={(Date.parse(c.fin) - Date.parse(c.inicio)) / 60_000} cupo={c.cupo} profe={c.profe} />
          </Formu>
        </section>
      )}
      {abierta && abierto === 'cancelar' && <Cancelar id={c.id} volver={() => setAbierto(null)} listo={listo} />}
    </>
  )
}

function Cancelar({ id, volver, listo }: { id: string; volver: () => void; listo: () => unknown }) {
  const { carga, reintentar } = useCarga(useCallback(() => pedir(() => rpc('cancelar_clase', { p_clase: id, p_motivo: '', p_simular: true })), [id]))
  return (
    <section className="caja">
      <Cargado carga={carga} reintentar={reintentar}>
        {(n) => (
          <Formu boton="Cancelar la clase" listo="Clase cancelada." alCancelar={volver} alTerminar={listo}
            guardar={(d) => pedir(() => rpc('cancelar_clase', { p_clase: id, p_motivo: d.texto('motivo') }))}>
            <p><strong>{n === 0 ? 'No hay nadie anotado.' : n === 1 ? 'Afecta a 1 persona.' : `Afecta a ${n} personas.`}</strong> {n > 0 && 'Les avisamos y pueden reservar otra esa semana. '}No se puede deshacer.</p>
            <Campo etiqueta="Motivo" name="motivo" maxLength={200} required />
          </Formu>
        )}
      </Cargado>
    </section>
  )
}

function Anotado({ reserva: r, clase: c, recargar }: { reserva: Clase['reservas'][number]; clase: Clase; recargar: () => Promise<void> }) {
  const { enviando, falla, hacer } = useAccion()
  const [moviendo, setMoviendo] = useState(false)
  const nombre = nombreDe(r.alumno)
  const marcar = (estado: 'presente' | 'ausente') => void hacer(async () => {
    // Tocar de nuevo lo marcado lo borra.
    await pedir(() => rpc('marcar_asistencia', { p_reserva: r.id, p_estado: (r.asistencia === estado ? null : estado) as string }))
    await recargar()
  })
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5" aria-label={nombre}>
      <Link className="flex min-h-11 min-w-40 flex-1 items-center font-bold underline underline-offset-4" to={`/admin/alumnos/${r.alumno.id}`}>{nombre}</Link>
      {!c.cancelada && diaDe(c.inicio) <= hoy() && (
        <div className="acciones">
          <Boton chico claro aria-pressed={r.asistencia === 'presente'} disabled={enviando} onClick={() => marcar('presente')}>Presente</Boton>
          <Boton chico claro aria-pressed={r.asistencia === 'ausente'} disabled={enviando} onClick={() => marcar('ausente')}>Ausente</Boton>
        </div>
      )}
      {!c.cancelada && !empezo(c) && !moviendo && <MoverOQuitar reserva={r.id} nombre={nombre} mover={() => setMoviendo(true)} recargar={recargar} />}
      <Fallo falla={falla} />
      {moviendo && <Mover reserva={r.id} desde={c.id} volver={() => setMoviendo(false)} recargar={recargar} />}
    </li>
  )
}

export const MoverOQuitar = ({ reserva, nombre, mover, recargar }: { reserva: string; nombre: string; mover: () => void; recargar: () => unknown }) => (
  <>
    <Boton chico claro onClick={mover}>Mover</Boton>
    <Confirmar boton="Quitar" confirmar="Quitar de la clase" listo="Ya no está en la clase." alTerminar={recargar}
      pregunta={<p>¿Quitar a {nombre} de esta clase? No le cuesta créditos y puede reservar otra.</p>}
      accion={() => pedir(() => rpc('admin_quitar', { p_reserva: reserva }))} />
  </>
)

export function Mover({ reserva, desde, volver, recargar }: { reserva: string; desde: string; volver: () => void; recargar: () => unknown }) {
  const mover = useForzable((destino, forzar) => pedir(() => rpc('admin_mover', { p_reserva: reserva, p_destino: destino, p_forzar: forzar })), 'Cambio hecho.', recargar)
  return (
    <div className="caja w-full" role="group" aria-label="Mover a otra clase">
      <ElegirClase accion="Mover acá" menos={desde} enviando={mover.enviando} alElegir={(id) => mover.probar(id)} />
      {mover.cartel}
      <Boton chico claro onClick={volver}>Volver</Boton>
    </div>
  )
}
