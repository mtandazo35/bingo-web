/** Detalles de la hoja impresa que la pantalla repite igual que el PDF. */

/** Texto blanco u oscuro según la luminosidad del fondo (mismo umbral que el PDF). */
export function colorDeTexto(fondo: string): string {
  const n = Number.parseInt(fondo.slice(1), 16)
  const luz = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return luz > 0.62 ? '#121721' : '#ffffff'
}

/** «sábado, 2 de enero de 2027». */
export function fechaLarga(iso: string): string {
  const f = new Date(`${iso}T12:00:00Z`)
  if (iso === '' || Number.isNaN(f.getTime())) return ''
  return new Intl.DateTimeFormat('es', { dateStyle: 'full', timeZone: 'UTC' }).format(f)
}

/** Color para escribir sobre el papel blanco: uno claro no se leería y pasa a negro. */
export function colorSobreBlanco(color: string): string {
  return colorDeTexto(color) === '#ffffff' ? color : '#121721'
}
