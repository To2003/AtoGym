/** Código de la base → qué decirle a la persona. Es el único lugar con estos textos. */
const MENSAJES = {
  SIN_CUPO: 'Se llenó recién.',
  NO_HABILITADO: 'Tu cuota no cubre esa fecha. Cuando el gimnasio registre tu pago vas a poder reservarla.',
  LIMITE_SEMANAL: 'Ya usaste todas tus clases de esa semana. Para venir a esta, cambiala por una que ya tengas.',
  SIN_CREDITOS: 'No te alcanzan los créditos de este mes para hacer el cambio.',
  FUERA_DE_PLAZO: 'Ya no hay tiempo: la clase empezó o está por empezar.',
  CLASE_CANCELADA: 'El gimnasio canceló esta clase. Elegí otra.',
  YA_RESERVADA: 'Ya tenés tu lugar en esta clase.',
  CLASE_CON_LUGAR: 'Se liberó un lugar. Ya podés reservar.',
  COSTO_CAMBIO: 'El costo cambió recién. Fijate cuánto es ahora y confirmá de nuevo.',
  DATOS_INVALIDOS: 'Esto cambió mientras lo mirabas. Fijate cómo quedó y probá de nuevo.',
  NO_AUTORIZADO: 'Tu sesión ya no sirve para esto. Salí y volvé a entrar.',
  SOBRAN_FIJOS: 'Hay más turnos fijos que clases en el plan.',
  DIA_CERRADO: 'Ese día el gimnasio está cerrado.',
  YA_EXISTE: 'Ya hay otra con ese nombre.',
  TIENE_HISTORIAL: 'No se puede borrar porque ya se usó.',
  SIN_CONEXION: 'No hay conexión. Revisá internet y fijate cómo quedó antes de repetirlo.',
  DESCONOCIDO: 'Algo falló de nuestro lado. Probá de nuevo en un rato.',
}
export type Codigo = keyof typeof MENSAJES
export const mensajeDe = (codigo: Codigo) => MENSAJES[codigo]

export class Falla extends Error {
  /** `detalle`: otro código, cuando la base rechaza por dos motivos a la vez. */
  constructor(readonly codigo: Codigo, readonly detalle = '') {
    super(codigo)
  }
}
export const codigoDe = (error: unknown): Codigo => (error instanceof Falla ? error.codigo : 'DESCONOCIDO')

type Respuesta<T> = { data: T; error: null; status: number } | { data: null; error: { code: string; message: string; details?: string | null }; status: number }

/** Lo que rechaza la propia tabla, sin pasar por una función. */
const DE_POSTGRES: Record<string, Codigo> = { '23505': 'YA_EXISTE', '23503': 'TIENE_HISTORIAL', '23514': 'DATOS_INVALIDOS' }

/** Hace el pedido y devuelve los datos, o tira una Falla. Si la base cortó un bloqueo cruzado, repite una vez. */
export async function pedir<T>(consulta: () => PromiseLike<Respuesta<T>>): Promise<T> {
  let r = await consulta()
  if (r.error?.code === '40P01') r = await consulta()
  if (!r.error) return r.data
  if (r.status === 0) throw new Falla('SIN_CONEXION')
  if (r.status === 401) throw new Falla('NO_AUTORIZADO')
  if (Object.hasOwn(MENSAJES, r.error.message)) throw new Falla(r.error.message as Codigo, r.error.details ?? '')
  throw new Falla(DE_POSTGRES[r.error.code] ?? 'DESCONOCIDO')
}

/** Trae todas las filas: la API corta cada respuesta en 1000. El pedido tiene que venir ordenado. */
export async function pedirTodo<T>(pagina: (desde: number, hasta: number) => PromiseLike<Respuesta<T[]>>): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const nuevas = await pedir(() => pagina(filas.length, filas.length + 999))
    filas.push(...nuevas)
    if (nuevas.length < 1000) return filas
  }
}
