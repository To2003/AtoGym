import { useState } from 'react'
import { Boton, Campo } from '../componentes/basicos'
import { aCsv, descargar } from '../lib/csv'
import { comienzoDe, diaDe, diaSemana, fechaLarga, horaDe, hoy, mayuscula, sumarDias } from '../lib/fechas'
import { pedir, pedirTodo } from '../lib/pedidos'
import { supabase } from '../lib/supabase'
import type { Database } from '../lib/tipos-db'
import { useCarga } from '../lib/useCarga'
import { alumnos, nombreDe } from './datos'
import { Cargado, Confirmar, cuotaDe, Fallo, Formu, rpc, Titulo, useAccion, type Datos } from './piezas'

export function Config() {
  return (
    <>
      <Titulo>Configuración</Titulo>
      <Cartelera />
      <DiasCerrados />
      <Exportar />
      <Valores />
    </>
  )
}

const traerAvisos = () => pedir(() => supabase.from('avisos').select('id, titulo, texto, visible_hasta').order('visible_hasta', { ascending: false }).order('id').limit(50))
type Aviso = Awaited<ReturnType<typeof traerAvisos>>[number]

function Cartelera() {
  const { carga, recargar, reintentar } = useCarga(traerAvisos)
  const [abierto, setAbierto] = useState<string | null>(null)
  const listo = () => { setAbierto(null); return recargar() }
  const valores = (d: Datos) => ({ titulo: d.texto('titulo'), texto: d.texto('texto'), visible_hasta: d.texto('hasta') })
  return (
    <section>
      <h2>Cartelera</h2>
      {abierto === 'nuevo' ? (
        <div className="caja mb-3">
          <Formu boton="Publicar aviso" listo="Aviso publicado." alCancelar={() => setAbierto(null)} alTerminar={listo}
            guardar={(d) => pedir(() => supabase.from('avisos').insert(valores(d)).select('id').single())}>
            <CamposAviso />
          </Formu>
        </div>
      ) : <div className="mb-3"><Boton chico onClick={() => setAbierto('nuevo')}>Publicar un aviso</Boton></div>}
      <Cargado carga={carga} reintentar={reintentar}>
        {(avisos) => avisos.length === 0 ? <p>No hay avisos. Lo que publiques aparece en el inicio de los alumnos.</p> : (
          <ul className="lista">
            {avisos.map((a) => (
              <li key={a.id} className="fila" aria-label={a.titulo}>
                <span className="min-w-40 flex-1 break-words"><strong className="block">{a.titulo}</strong><span className="gris">{a.visible_hasta < hoy() ? 'Terminó el' : 'Se ve hasta el'} {fechaLarga(a.visible_hasta)}</span></span>
                {abierto === a.id ? (
                  <div className="caja w-full">
                    <Formu boton="Guardar aviso" listo="Aviso guardado." alCancelar={() => setAbierto(null)} alTerminar={listo}
                      guardar={(d) => pedir(() => supabase.from('avisos').update(valores(d)).eq('id', a.id).select('id').single())}>
                      <CamposAviso aviso={a} />
                    </Formu>
                  </div>
                ) : (
                  <>
                    <Boton chico claro onClick={() => setAbierto(a.id)}>Editar</Boton>
                    <Confirmar boton="Borrar" confirmar="Borrar aviso" listo="Aviso borrado." alTerminar={listo} pregunta={<p>¿Borrar “{a.titulo}”?</p>}
                      accion={() => pedir(() => supabase.from('avisos').delete().eq('id', a.id))} />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Cargado>
    </section>
  )
}

const CamposAviso = ({ aviso }: { aviso?: Aviso }) => (
  <>
    <Campo etiqueta="Título" name="titulo" maxLength={120} pattern=".*\S.*" required defaultValue={aviso?.titulo} />
    <label className="grid gap-1 font-semibold">Texto
      <textarea name="texto" className="campo py-2 font-normal" rows={4} maxLength={2000} required defaultValue={aviso?.texto} />
    </label>
    <Campo etiqueta="Se ve hasta el" name="hasta" type="date" min={aviso ? undefined : hoy()} required defaultValue={aviso?.visible_hasta ?? sumarDias(hoy(), 7)} />
  </>
)

const traerCerrados = () => pedir(() => supabase.from('dias_cerrados').select('*').gte('fecha', hoy()).order('fecha'))
type Cierre = { desde: string; hasta: string; motivo: string; clases: number; personas: number }

function DiasCerrados() {
  const { carga, recargar, reintentar } = useCarga(traerCerrados)
  const [cierre, setCierre] = useState<Cierre | null>(null)
  const { enviando, falla, hacer } = useAccion()
  const cerrar = (c: Cierre) => hacer(() => pedir(() => rpc('cerrar_dias', { p_desde: c.desde, p_hasta: c.hasta, p_motivo: c.motivo })), 'Días cerrados.')
    .then((bien) => { if (bien) { setCierre(null); void recargar() } })
  return (
    <section>
      <h2>Feriados y días cerrados</h2>
      <Cargado carga={carga} reintentar={reintentar}>
        {(dias) => dias.length === 0 ? <p>No hay días cerrados por delante.</p> : (
          <ul className="lista">{dias.map((d) => <li key={d.fecha} className="py-2"><strong>{mayuscula(diaSemana(d.fecha))} {fechaLarga(d.fecha)}</strong>: {d.motivo}</li>)}</ul>
        )}
      </Cargado>
      <div className="caja mt-3">
        {cierre ? (
          <>
            <p>
              Cerrar {cierre.desde === cierre.hasta ? `el ${fechaLarga(cierre.desde)}` : `del ${fechaLarga(cierre.desde)} al ${fechaLarga(cierre.hasta)}`} por “{cierre.motivo}”
              cancela <strong>{cierre.clases} {cierre.clases === 1 ? 'clase' : 'clases'}</strong> y afecta a <strong>{cierre.personas} {cierre.personas === 1 ? 'persona' : 'personas'}</strong>. No se puede deshacer.
            </p>
            <Fallo falla={falla} />
            <div className="acciones">
              <Boton chico disabled={enviando} onClick={() => void cerrar(cierre)}>Cerrar esos días</Boton>
              <Boton chico claro onClick={() => setCierre(null)}>Volver</Boton>
            </div>
          </>
        ) : (
          <Formu boton="Ver a cuántos afecta" listo=""
            guardar={async (d) => {
              const [desde, motivo] = [d.texto('desde'), d.texto('motivo')]
              const hasta = d.texto('hasta') || desde
              const n = await pedir(() => rpc('cerrar_dias', { p_desde: desde, p_hasta: hasta, p_motivo: motivo, p_simular: true })) as { clases: number; personas: number }
              setCierre({ desde, hasta, motivo, ...n })
            }}>
            <div className="dos">
              <Campo etiqueta="Desde" name="desde" type="date" min={hoy()} required />
              <Campo etiqueta="Hasta (opcional)" name="hasta" type="date" min={hoy()} />
            </div>
            <Campo etiqueta="Motivo" name="motivo" maxLength={200} pattern=".*\S.*" required />
          </Formu>
        )}
      </div>
    </section>
  )
}

const traerReservas = (desde: string, hasta: string) => pedirTodo((a, b) => supabase.from('reservas')
  .select('id, estado, origen, asistencia, alumno:perfiles!inner(nombre, apellido), clase:clases!inner(inicio, cancelada, actividad:actividades!inner(nombre))')
  .gte('clase.inicio', comienzoDe(desde)).lt('clase.inicio', comienzoDe(sumarDias(hasta, 1))).order('clase(inicio)').order('id').range(a, b))
const ORIGEN: Record<string, string> = { fija: 'Turno fijo', suelta: 'Suelta', espera: 'Lista de espera', admin: 'La anotó el gimnasio' }

function Exportar() {
  const { enviando, falla, hacer } = useAccion()
  const bajarAlumnos = () => hacer(async () => {
    descargar(`alumnos-${hoy()}.csv`, aCsv(await alumnos(), {
      Apellido: (a) => a.apellido, Nombre: (a) => a.nombre, Email: (a) => a.email, Teléfono: (a) => a.telefono,
      Plan: (a) => a.plan, Cuota: cuotaDe, 'Pagó hasta': (a) => a.habilitado_hasta, Créditos: (a) => a.saldo,
      'Apto vence': (a) => a.apto_vence, Activo: (a) => (a.activo ? 'Sí' : 'No'),
    }))
  }, 'Archivo descargado.')
  return (
    <section>
      <h2>Exportar</h2>
      <p className="mb-3">Archivos CSV para abrir en Excel.</p>
      <Boton chico claro disabled={enviando} onClick={() => void bajarAlumnos()}>Bajar alumnos</Boton>
      <Fallo falla={falla} />
      <div className="caja mt-3">
        <Formu boton="Bajar reservas y asistencia" listo="Archivo descargado."
          guardar={async (d) => {
            const [desde, hasta] = [d.texto('desde'), d.texto('hasta')]
            descargar(`reservas-${desde}-a-${hasta}.csv`, aCsv(await traerReservas(desde, hasta), {
              Fecha: (r) => diaDe(r.clase.inicio), Hora: (r) => horaDe(r.clase.inicio), Actividad: (r) => r.clase.actividad.nombre,
              Alumno: (r) => nombreDe(r.alumno), Origen: (r) => ORIGEN[r.origen] ?? r.origen,
              Estado: (r) => (r.clase.cancelada ? 'Clase cancelada' : r.estado === 'cancelada' ? 'Cancelada' : 'Reservada'),
              Asistencia: (r) => (r.asistencia === 'presente' ? 'Presente' : r.asistencia === 'ausente' ? 'Ausente' : ''),
            }))
          }}>
          <div className="dos">
            <Campo etiqueta="Desde" name="desde" type="date" required defaultValue={`${hoy().slice(0, 7)}-01`} />
            <Campo etiqueta="Hasta" name="hasta" type="date" required defaultValue={hoy()} />
          </div>
        </Formu>
      </div>
    </section>
  )
}

type Valor = Exclude<keyof Database['public']['Tables']['configuracion']['Row'], 'id'>
const GRUPOS: [string, [Valor, string][]][] = [
  ['Cancelar o cambiar', [['horas_gratis', 'Gratis hasta (horas antes)'], ['horas_costo_1', 'Cuesta 1 crédito hasta (horas antes)'], ['horas_minimas', 'Cuesta 2 créditos hasta (horas antes)']]],
  ['Créditos por mes', [['creditos_plan_1', '1 clase por semana'], ['creditos_plan_2', '2 clases por semana'], ['creditos_plan_3', '3 clases por semana']]],
  ['Cuota vencida', [['dias_gracia', 'Días de gracia'], ['dias_baja_fijos', 'Días hasta perder los turnos fijos']]],
  ['Agenda y avisos', [['horas_espera_auto', 'La espera entra sola hasta (horas antes)'], ['semanas_generadas', 'Semanas que se ven por delante'], ['dias_aviso_apto', 'Avisar el apto (días antes)']]],
]
const CAMPOS = GRUPOS.flatMap(([, campos]) => campos.map(([campo]) => campo))
const traerValores = () => pedir(() => supabase.from('configuracion').select('*').single())

function Valores() {
  const { carga, recargar, reintentar } = useCarga(traerValores)
  return (
    <section>
      <h2>Reglas</h2>
      <p className="mb-3">Valen desde que las guardás. Lo que ya pasó no cambia.</p>
      <Cargado carga={carga} reintentar={reintentar}>
        {(valores) => (
          <Formu key={JSON.stringify(valores)} boton="Guardar reglas" listo="Reglas guardadas." alTerminar={recargar}
            guardar={(d) => pedir(() => supabase.from('configuracion').update(Object.fromEntries(CAMPOS.map((c) => [c, d.numero(c)])) as Record<Valor, number>).eq('id', true).select().single())}>
            <div className="reglas">
            {GRUPOS.map(([titulo, campos]) => (
              <fieldset key={titulo} className="caja">
                <legend className="px-1 font-bold">{titulo}</legend>
                {campos.map(([campo, etiqueta]) => (
                  <Campo key={campo} etiqueta={etiqueta} name={campo} type="number" required min={campo === 'semanas_generadas' ? 1 : 0} max={campo === 'semanas_generadas' ? 12 : 999} defaultValue={valores![campo]} />
                ))}
              </fieldset>
            ))}
            </div>
          </Formu>
        )}
      </Cargado>
    </section>
  )
}
