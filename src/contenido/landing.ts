/**
 * Todo lo que dice la página pública está acá. Lo que quede vacío (null o []) no se muestra.
 *
 * DATO REAL: abre de 17 a 21, es un garage con pesas y Ato es la única entrenadora. "Nosotras" son Ato y las chicas que entrenan.
 * EJEMPLO, falta el dato real: dirección, días, actividades y sus horarios, WhatsApp, mapa y fotos.
 * Cuando esté todo real, pasar `muestra` a false: saca el aviso y deja que Google la encuentre.
 */
export type Dibujo = 'pesaRusa' | 'mancuerna' | 'colchoneta'

type Actividad = { nombre: string; frase: string; dibujo: Dibujo; dias: string; horas: string[] }

type Contenido = {
  muestra: boolean
  titulo: string
  frase: string
  direccion: string | null
  /** Enlace de Google Maps. */
  mapa: string | null
  /** Con característica, por ejemplo 11 1234 5678. Sin número, WhatsApp pregunta a quién mandarle el mensaje. */
  whatsapp: string | null
  abre: string
  dias: string
  actividades: Actividad[]
  entrenadora: { nombre: string; texto: string } | null
}

export const LANDING: Contenido = {
  muestra: true,
  titulo: 'Vení a entrenar con nosotras',
  frase: 'Un garage con pesas, abierto de 17 a 21. Elegís tus días y te esperamos.',
  direccion: 'Calle de ejemplo 123',
  mapa: null,
  whatsapp: null,
  abre: 'De 17 a 21',
  dias: 'De lunes a viernes',
  actividades: [
    { nombre: 'Musculación', frase: 'Barra, discos y mancuernas.', dibujo: 'mancuerna', dias: 'De lunes a viernes', horas: ['17:00', '18:00', '19:00', '20:00'] },
    { nombre: 'Funcional', frase: 'Pesas rusas, saltos y mucho aire.', dibujo: 'pesaRusa', dias: 'Lunes, miércoles y viernes', horas: ['18:00', '20:00'] },
    { nombre: 'Movilidad', frase: 'Para soltar lo que las pesas aprietan.', dibujo: 'colchoneta', dias: 'Martes y jueves', horas: ['19:00'] },
  ],
  entrenadora: { nombre: 'Ato', texto: 'Es la entrenadora y da todas las clases. El resto somos las chicas que entrenamos con ella.' },
}
