/** Detalles de la hoja impresa que la pantalla repite igual que el PDF. */
import type { Encabezado, Tamano } from './tipos'

export const ENCABEZADO_NORMAL: Encabezado = {
  textos: true, alineacion: 'centro', fondo: '', etiqueta: 'Organiza:', titulo_tamano: 'normal', titulo_color: '',
  subtitulo_tamano: 'normal', subtitulo_color: '', organizador_tamano: 'normal', organizador_color: '', sin_qr: false, sin_rotulo: false,
}

/** Las mismas medidas que `hojapdf/cabecera.go`, en puntos (las de tabla, en casillas). */
export const ESCALA_TEXTO: Record<Tamano, number> = { chico: 0.8, normal: 1, grande: 1.3 }
export const ALTO_LADO: Record<Tamano, number> = { chico: 40, normal: 62, grande: 88 }
export const ALTO_COMPLETO: Record<Tamano, number> = { chico: 60, normal: 95, grande: 140 }
export const ALTO_TABLA: Record<Tamano, number> = { chico: 0.8, normal: 1.15, grande: 1.6 }

/** Puntos del PDF en la unidad de la vista previa: el papel mide 595,28 puntos de ancho. */
export const pt = (n: number) => `${(n * 100) / 595.28}cqw`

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

/**
 * Tamaño de letra (en % del ancho de la tabla, `cqw`) con el que el texto del centro cabe en su casilla, una palabra por
 * línea como mucho. `alto` es el alto de la casilla en la misma unidad.
 */
export function tamanoDelCentro(texto: string, alto: number): number {
  const palabras = texto.trim().split(/\s+/)
  const masLarga = Math.max(...palabras.map((p) => p.length), 1)
  return Math.min(alto * 0.45, 17 / (0.78 * masLarga), (alto * 0.9) / (palabras.length * 1.2))
}
