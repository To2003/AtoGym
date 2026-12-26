type Valor = string | number | null
export type Columnas<F> = Record<string, (fila: F) => Valor>

/** CSV que Excel en español abre bien: separado por `;`, con marca de UTF-8. */
export function aCsv<F>(filas: F[], columnas: Columnas<F>): string {
  const renglones = [Object.keys(columnas), ...filas.map((f) => Object.values(columnas).map((valor) => valor(f)))]
  return '\uFEFF' + renglones.map((r) => r.map(celda).join(';') + '\r\n').join('')
}

function celda(valor: Valor): string {
  if (typeof valor === 'number') return String(valor)
  // Con estos comienzos Excel ejecutaría una fórmula: el apóstrofo la deja como texto.
  const texto = /^\s*[=+\-@]/.test(valor ?? '') ? `'${valor}` : (valor ?? '')
  return /[;"\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto
}

export function descargar(nombre: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: nombre }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
