import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Boton, Campo } from '../componentes/basicos'
import { cuando, DIAS, diaDe, fechaLarga, finDeMes, horaDe, hoy, mayuscula } from '../lib/fechas'
import { Falla, pedir } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import { useCarga } from '../lib/useCarga'
import { Mover, MoverOQuitar } from './Agenda'
import { alumnoDe, empezo, nombreDe, type Alumno } from './datos'
import { aptoDe } from './Hoy'
import { BotonWhatsapp, Cargado, Confirmar, cuotaDe, ElegirClase, Formu, mensajeAdmin, rpc, Titulo, useForzable } from './piezas'

async function traer(id: string) {
  const [alumno, fijos, reservas, movimientos] = await Promise.all([
    alumnoDe(id),
    pedir(() => supabase.from('turnos_fijos').select('id, horario:horarios!inner(id, dia_semana, hora, actividad:actividades!inner(nombre))').eq('alumno', id).is('hasta', null)),
    pedir(() => supabase.from('reservas').select('id, estado, ocupa_semana, asistencia, clase:clases!inner(id, inicio, cancelada, actividad:actividades!inner(nombre))')
      .eq('alumno', id).order('clase(inicio)', { ascending: false }).limit(100)),
    pedir(() => supabase.from('movimientos_credito').select('id, delta, motivo, creado_en').eq('alumno', id).eq('mes', `${hoy().slice(0, 7)}-01`).order('creado_en', { ascending: false })),
  ])
  fijos.sort((a, b) => a.horario.dia_semana - b.horario.dia_semana || a.horario.hora.localeCompare(b.horario.hora))
  return { alumno, fijos, reservas, movimientos }
}
type Todo = Awaited<ReturnType<typeof traer>>
type Reserva = Todo['reservas'][number]

export function Ficha() {
  const id = useParams().id!
  const { carga, recargar, reintentar } = useCarga(useCallback(() => traer(id), [id]))
  return (
    <>
      <Link className="enlace" to="/admin/alumnos">Todos los alumnos</Link>
      <Cargado carga={carga} reintentar={reintentar}>
        {(todo) => todo.alumno ? <Datos {...todo} alumno={todo.alumno} recargar={recargar} /> : <p>No encontramos a esa persona.</p>}
      </Cargado>
    </>
  )
}

const fijoEnTexto = (f: Todo['fijos'][number]) => `${DIAS[f.horario.dia_semana - 1]} ${f.horario.hora.slice(0, 5)}, ${f.horario.actividad.nombre}`

function Datos({ alumno: a, fijos, reservas, movimientos, recargar }: Todo & { alumno: Alumno; recargar: () => Promise<void> }) {
  const [abierto, setAbierto] = useState<'pago' | 'creditos' | 'apto' | 'anotar' | null>(null)
  const listo = () => { setAbierto(null); return recargar() }
  const volver = () => setAbierto(null)
  const proximas = reservas.filter((r) => r.estado === 'reservada' && !empezo(r.clase)).reverse()
  const pasadas = reservas.filter((r) => r.estado === 'cancelada' || empezo(r.clase))
  const anotar = useForzable((clase, forzar) => pedir(() => rpc('admin_reservar', { p_alumno: a.id, p_clase: clase, p_forzar: forzar })), 'Quedó en la clase.', listo)
  return (
    <>
      <div>
        <Titulo costado={<BotonWhatsapp alumno={a} />}>{nombreDe(a)}</Titulo>
        <p className="gris break-words">{a.email}{a.telefono && `, ${a.telefono}`}</p>
      </div>

      <div className="columnas">
      <div>
      <section>
        <h2>Cuota y plan</h2>
        <p>{cuotaDe(a)}.{a.plan && ` ${a.plan} ${a.plan === 1 ? 'clase' : 'clases'} por semana.`}</p>
        {a.activo && (abierto === 'pago' ? <Pago alumno={a} fijos={fijos} volver={volver} recargar={recargar} />
          : <div className="mt-3"><Boton chico onClick={() => setAbierto('pago')}>Registrar pago o cambiar plan</Boton></div>)}
      </section>

      {a.activo && a.plan && (
        <section>
          <h2>{a.saldo} {a.saldo === 1 ? 'crédito' : 'créditos'} este mes</h2>
          {movimientos.length > 0 && (
            <ul className="lista">
              {movimientos.map((m) => <li key={m.id} className="item"><span className="flex-1">{m.motivo}<span className="gris block">{fechaLarga(diaDe(m.creado_en))}</span></span><strong className="hora">{m.delta > 0 ? '+' : '−'}{Math.abs(m.delta)}</strong></li>)}
            </ul>
          )}
          {abierto === 'creditos' ? (
            <div className="caja mt-3">
              <Formu boton="Ajustar créditos" listo="Créditos ajustados." alCancelar={volver} alTerminar={listo}
                guardar={(d) => pedir(() => rpc('ajustar_creditos', { p_alumno: a.id, p_delta: d.numero('delta'), p_motivo: d.texto('motivo') }))}>
                <Campo etiqueta="Cantidad" name="delta" type="number" min={-50} max={50} required ayuda="Para restar, poné un número negativo: -1." />
                <Campo etiqueta="Motivo" name="motivo" maxLength={200} required ayuda="Lo ve en su historial." />
              </Formu>
            </div>
          ) : <div className="mt-3"><Boton chico claro onClick={() => setAbierto('creditos')}>Sumar o restar créditos</Boton></div>}
        </section>
      )}

      <section>
        <h2>Próximas clases</h2>
        {proximas.length === 0 ? <p>No tiene clases reservadas.</p> : <ul className="lista">{proximas.map((r) => <Proxima key={r.id} reserva={r} nombre={nombreDe(a)} recargar={recargar} />)}</ul>}
        {a.activo && (abierto === 'anotar' ? (
          <div className="caja mt-3">
            <ElegirClase accion="Anotar" enviando={anotar.enviando} alElegir={(id) => anotar.probar(id)} />
            {anotar.cartel}
            <Boton chico claro onClick={volver}>Volver</Boton>
          </div>
        ) : <div className="mt-3"><Boton chico claro onClick={() => setAbierto('anotar')}>Anotar en una clase</Boton></div>)}
      </section>
      </div>
      <div>
      <section>
        <h2>Turnos fijos</h2>
        {fijos.length === 0 ? <p>No tiene.</p> : <ul>{fijos.map((f) => <li key={f.id}>{fijoEnTexto(f)}</li>)}</ul>}
      </section>

      <section>
        <h2>Apto médico</h2>
        <p className={a.apto_por_vencer ? 'alerta' : undefined}>{aptoDe(a)}.</p>
        {abierto === 'apto' ? (
          <div className="caja mt-3">
            <Formu boton="Guardar fecha" listo="Apto guardado." alCancelar={volver} alTerminar={listo}
              guardar={(d) => pedir(() => rpc('cargar_apto', { p_alumno: a.id, p_vence: (d.texto('vence') || null) as string }))}>
              <Campo etiqueta="Vence el" name="vence" type="date" defaultValue={a.apto_vence ?? ''} ayuda="Guardamos solo la fecha. Vacío: sin apto." />
            </Formu>
          </div>
        ) : <div className="mt-3"><Boton chico claro onClick={() => setAbierto('apto')}>Cargar vencimiento</Boton></div>}
      </section>

      <section>
        <h2>Historial</h2>
        {pasadas.length === 0 ? <p>Todavía no hay nada.</p> : (
          <ul className="lista">
            {pasadas.map((r) => <li key={r.id} className="item"><span className="flex-1"><strong className="block">{r.clase.actividad.nombre}</strong><span className="gris">{fechaLarga(diaDe(r.clase.inicio))}, {horaDe(r.clase.inicio)}</span></span><span>{resultado(r)}</span></li>)}
          </ul>
        )}
      </section>
      </div>
      </div>

      {a.activo ? (
        <Confirmar boton="Dar de baja" confirmar="Dar de baja" listo="Quedó de baja." alTerminar={recargar} accion={() => pedir(() => rpc('baja_alumno', { p_alumno: a.id }))}
          pregunta={<p>No va a poder entrar. Se liberan sus clases futuras y terminan sus turnos fijos. El historial queda guardado.</p>} />
      ) : (
        <Confirmar boton="Reactivar" confirmar="Reactivar" listo="Ya puede volver a entrar." alTerminar={recargar} accion={() => pedir(() => rpc('reactivar_alumno', { p_alumno: a.id }))}
          pregunta={<p>Vuelve con su plan y su vencimiento de antes. Los turnos fijos los elige de nuevo.</p>} />
      )}
    </>
  )
}

function resultado(r: Reserva): string {
  if (r.clase.cancelada) return 'La canceló el gimnasio'
  if (r.estado === 'cancelada') return r.ocupa_semana ? 'Cancelada, contó' : 'Cancelada'
  return r.asistencia === 'presente' ? 'Presente' : r.asistencia === 'ausente' ? 'Ausente' : 'Sin marcar'
}

function Proxima({ reserva: r, nombre, recargar }: { reserva: Reserva; nombre: string; recargar: () => Promise<void> }) {
  const [moviendo, setMoviendo] = useState(false)
  return (
    <li className="fila" aria-label={`${r.clase.actividad.nombre} ${horaDe(r.clase.inicio)}`}>
      <Link className="min-w-40 flex-1" to={`/admin/agenda?clase=${r.clase.id}`}><strong className="block underline underline-offset-4">{r.clase.actividad.nombre}</strong><span className="gris">{mayuscula(cuando(diaDe(r.clase.inicio), hoy()))}, {horaDe(r.clase.inicio)}</span></Link>
      {moviendo ? <Mover reserva={r.id} desde={r.clase.id} volver={() => setMoviendo(false)} recargar={recargar} />
        : <MoverOQuitar reserva={r.id} nombre={nombre} mover={() => setMoviendo(true)} recargar={recargar} />}
    </li>
  )
}

type Afuera = Awaited<ReturnType<typeof registrar>>
const registrar = (alumno: string, hasta: string, plan: number, quitar: string[]) =>
  pedir(() => rpc('registrar_pago', { p_alumno: alumno, p_hasta: hasta, p_plan: plan, p_fijos_a_quitar: quitar }))

function Pago({ alumno: a, fijos, volver, recargar }: { alumno: Alumno; fijos: Todo['fijos']; volver: () => void; recargar: () => Promise<void> }) {
  const [sobran, setSobran] = useState(false)
  const [afuera, setAfuera] = useState<Afuera | null>(null)
  const fin = finDeMes(hoy())
  if (afuera) {
    return (
      <div role="status" className="caja mt-3">
        <p><strong>Pago registrado, pero en estas fechas no le pudimos guardar su turno fijo:</strong></p>
        <ul>{afuera.map((x) => <li key={x.clase}>{mayuscula(cuando(diaDe(x.inicio), hoy()))} a las {horaDe(x.inicio)}, {x.actividad}: {mensajeAdmin(x.motivo as Falla['codigo'])}</li>)}</ul>
        <Boton chico onClick={volver}>Entendido</Boton>
      </div>
    )
  }
  return (
    <div className="caja mt-3">
      <Formu boton="Guardar" listo="Pago registrado." alCancelar={volver}
        guardar={async (d) => {
          let sinLugar: Afuera
          try {
            sinLugar = await registrar(a.id, d.texto('hasta'), d.numero('plan'), d.todos('quitar'))
          } catch (e) {
            if (e instanceof Falla && e.codigo === 'SOBRAN_FIJOS') setSobran(true)
            throw e
          }
          await recargar()
          if (sinLugar.length > 0) setAfuera(sinLugar)
          else volver()
        }}>
        <Campo etiqueta="Pagó hasta" name="hasta" type="date" required defaultValue={a.habilitado_hasta && a.habilitado_hasta > fin ? a.habilitado_hasta : fin} />
        <fieldset>
          <legend className="font-semibold">Clases por semana</legend>
          <div className="flex gap-5">
            {[1, 2, 3].map((n) => <label key={n} className="flex min-h-11 items-center gap-2"><input type="radio" name="plan" value={n} required defaultChecked={a.plan === n} className="size-5" />{n}</label>)}
          </div>
        </fieldset>
        {sobran && (
          <fieldset>
            <legend className="font-semibold">Elegí qué turnos fijos quitar</legend>
            {fijos.map((f) => <label key={f.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="quitar" value={f.horario.id} className="size-5" />{fijoEnTexto(f)}</label>)}
            <p className="gris">Se liberan las clases futuras de esos turnos, sin costo.</p>
          </fieldset>
        )}
      </Formu>
    </div>
  )
}
