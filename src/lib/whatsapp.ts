/** Enlace a wa.me con el mensaje escrito, o null si el teléfono no sirve. Entiende los números argentinos como los escribe la gente. */
export function linkWhatsapp(telefono: string | null, mensaje: string): string | null {
  const numero = numeroInternacional(telefono ?? '')
  return numero && `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
}

function numeroInternacional(texto: string): string | null {
  let n = texto.replace(/\D/g, '')
  const conPais = texto.trim().startsWith('+') || n.startsWith('00')
  n = n.replace(/^00/, '')
  if (conPais && !n.startsWith('54')) return /^[1-9]\d{7,14}$/.test(n) ? n : null
  if (conPais || n.length > 11) n = n.replace(/^54/, '')
  n = n.replace(/^0/, '')
  if (n.length > 10) n = n.replace(/^9/, '')
  // El 15 va después de la característica, que tiene 2 (solo el 11), 3 o 4 cifras.
  if (n.length === 12) n = n.replace(/^(11|[23]\d\d|[23]\d{3})15/, '$1')
  return /^(11\d{8}|[23]\d{9})$/.test(n) ? `549${n}` : null
}
