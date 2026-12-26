import { Link } from 'react-router'
import { DIAS, fechaLarga, hoy } from '../lib/fechas'
import { pedir } from '../lib/pedidos'
import { useCarga } from '../lib/useCarga'
import { alumnos, clasesDe, nombreDe, type Alumno } from './datos'
import { BotonWhatsapp, Cargado, cuotaDe, FilaClase, rpc, Titulo } from './piezas'

const clasesDeHoy = () => clasesDe(hoy())
const traerOcupacion = () => pedir(() => rpc('ocupacion'))

export function Hoy() {
  const clases = useCarga(clasesDeHoy)
  const gente = useCarga(alumnos)
  const ocupacion = useCarga(traerOcupacion)
  return (
    <>
      <Titulo>Hoy, {fechaLarga(hoy())}</Titulo>
      <section>
        <h2>Clases y asistencia</h2>
        <Cargado {...clases}>
          {(lista) => lista.length === 0 ? <p>Hoy no hay clases.</p> : (
            <ul className="lista">
              {lista.map((c) => <li key={c.id}><Link className="item" to={`/admin/agenda?clase=${c.id}`}><FilaClase clase={c} /></Link></li>)}
            </ul>
          )}
        </Cargado>
      </section>
      <Cargado {...gente}>
        {(todos) => {
          const activos = todos.filter((a) => a.activo)
          const porFecha = (a: Alumno, b: Alumno) => a.habilitado_hasta!.localeCompare(b.habilitado_hasta!)
          return (
            <>
              <Gente titulo="Pagos vencidos" vacio="Nadie debe la cuota." lista={activos.filter((a) => ['en_gracia', 'vencida'].includes(a.estado_cuota)).sort(porFecha)} detalle={cuotaDe} />
              <Gente titulo="Vencen esta semana" vacio="Ninguna cuota vence en los próximos 7 días." lista={activos.filter((a) => a.cuota_por_vencer).sort(porFecha)} detalle={cuotaDe} />
              <Gente titulo="Aptos médicos" vacio="No hay aptos vencidos ni por vencer." lista={activos.filter((a) => a.apto_por_vencer)} detalle={aptoDe} />
            </>
          )
        }}
      </Cargado>
      <section>
        <h2>Ocupación de las últimas 4 semanas</h2>
        <Cargado {...ocupacion}>
          {(filas) => filas.every((f) => f.clases === 0) ? <p>Todavía no hay datos. Va a aparecer cuando se den las primeras clases.</p> : (
            <ul className="lista">
              {filas.map((f) => (
                <li key={f.horario} className="item">
                  <span className="flex-1"><strong className="block">{f.actividad}</strong><span className="gris">{DIAS[f.dia_semana - 1]} {f.hora.slice(0, 5)}</span></span>
                  <span>{f.clases === 0 ? 'Sin datos' : <strong className="hora">{f.porcentaje}%</strong>}</span>
                </li>
              ))}
            </ul>
          )}
        </Cargado>
      </section>
    </>
  )
}

export const aptoDe = (a: Alumno) =>
  a.apto_vence ? `Apto ${a.apto_vence < hoy() ? 'vencido el' : 'vence el'} ${fechaLarga(a.apto_vence)}` : 'Sin apto cargado'

function Gente({ titulo, vacio, lista, detalle }: { titulo: string; vacio: string; lista: Alumno[]; detalle: (a: Alumno) => string }) {
  return (
    <section>
      <h2>{titulo}{lista.length > 0 && ` (${lista.length})`}</h2>
      {lista.length === 0 ? <p>{vacio}</p> : (
        <ul className="lista">
          {lista.map((a) => (
            <li key={a.id} className="item">
              <Link className="flex-1" to={`/admin/alumnos/${a.id}`}><strong className="block underline underline-offset-4">{nombreDe(a)}</strong><span className="gris">{detalle(a)}</span></Link>
              <BotonWhatsapp alumno={a} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
