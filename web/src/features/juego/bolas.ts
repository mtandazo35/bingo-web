import { nombreDeFigura } from '@/features/eventos/figuras'

export const LETRAS = ['B', 'I', 'N', 'G', 'O'] as const
export const MAX_BOLA = 75

export const letraDe = (n: number) => LETRAS[Math.floor((n - 1) / 15)]
/** «B 7». */
export const cantada = (n: number) => `${letraDe(n)} ${n}`

/** «Tabla 2 · Letra X» o «Todas las tablas». */
export function nombreDeJuego(tabla: number, figuras: readonly string[]): string {
  return tabla === 0 ? 'Todas las tablas' : `Tabla ${tabla} · ${nombreDeFigura(figuras[tabla - 1] ?? '')}`
}

export const nombreDeHoja = (n: number) => `Hoja ${String(n).padStart(5, '0')}`

/** El código de la hoja a partir de lo que llega: tecleado, el enlace del QR o lo que escribe un lector. `null` si no lo hay. */
export function leerCodigo(texto: string): string | null {
  const limpio = texto.trim().toUpperCase()
  const enlace = /[?&]HOJA=([^&#]+)/.exec(limpio)?.[1]
  const codigo = (enlace ?? limpio).replace(/[\s-]/g, '')
  return /^[2-9A-HJKMNP-Z]{8}$/.test(codigo) ? codigo : null
}
