/** Todo se muestra en hora del gimnasio, esté donde esté el celular. Los días viajan como 'AAAA-MM-DD'. */
const ZONA = 'America/Argentina/Buenos_Aires'
const HORA = new Intl.DateTimeFormat('es-AR', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })
const formato = (opciones: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('es-AR', { ...opciones, timeZone: 'UTC' })
  return (dia: string) => f.format(new Date(`${dia}T00:00:00Z`))
}

export const horaDe = (instante: string) => HORA.format(new Date(instante))
export const diaDe = (instante: string | Date) => DIA.format(new Date(instante))
export const hoy = () => diaDe(new Date())

export function sumarDias(dia: string, n: number): string {
  const fecha = new Date(`${dia}T00:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() + n)
  return fecha.toISOString().slice(0, 10)
}

/** El lunes de la semana de ese día: la semana del gimnasio va de lunes a domingo. */
export const lunesDe = (dia: string) => sumarDias(dia, -((new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7))

/** Instante en que empieza un día en el gimnasio. Argentina no cambia la hora. */
export const comienzoDe = (dia: string) => `${dia}T00:00:00-03:00`
export const finDeMes = (dia: string) => {
  const [anio, mes] = dia.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0, 10)
}
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

/** "31 de diciembre" */
export const fechaLarga = formato({ day: 'numeric', month: 'long' })
/** "jueves" */
export const diaSemana = formato({ weekday: 'long' })
/** "jue" */
export const diaCorto = (dia: string) => diaSemana(dia).slice(0, 3)
export const numeroDe = (dia: string) => Number(dia.slice(8))

/** "hoy", "mañana" o "jueves 12" */
export function cuando(dia: string, desde: string): string {
  if (dia === desde) return 'hoy'
  if (dia === sumarDias(desde, 1)) return 'mañana'
  return `${diaSemana(dia)} ${numeroDe(dia)}`
}

export const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)
