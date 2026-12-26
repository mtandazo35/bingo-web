import { nombreDeFigura } from '@/features/eventos/figuras'
import type { Partida } from './api'
import { modalidadDe } from './modalidades'

export const LETRAS = ['B', 'I', 'N', 'G', 'O'] as const
export const MAX_BOLA = 75

export const letraDe = (n: number) => LETRAS[Math.floor((n - 1) / 15)]
/** «B 7». */
export const cantada = (n: number) => `${letraDe(n)} ${n}`

/** «Tabla 2 · Letra X», «Tablas 1, 2 y 4» o «Todas las tablas»; con otra modalidad, «Quina · Tabla 2». */
export function nombreDeJuego({ tablas, modalidad }: Pick<Partida, 'tablas' | 'modalidad'>, figuras: readonly string[]): string {
  if (modalidad !== 'llena') return `${modalidadDe(modalidad).nombre} · ${nombreDeTablas(tablas, figuras.length)}`
  return tablas.length === 1 ? `Tabla ${tablas[0]} · ${nombreDeFigura(figuras[tablas[0] - 1] ?? '')}` : nombreDeTablas(tablas, figuras.length)
}

function nombreDeTablas(tablas: readonly number[], total: number): string {
  if (tablas.length === 1) return `Tabla ${tablas[0]}`
  if (tablas.length === total) return 'Todas las tablas'
  return `Tablas ${tablas.slice(0, -1).join(', ')} y ${tablas.at(-1)}`
}

export const nombreDeHoja = (n: number) => `Hoja ${String(n).padStart(5, '0')}`

/** «Tabla 00012-3», como sale impreso encima de ella. */
export const nombreDeTabla = (hoja: number, tabla: number) => `Tabla ${String(hoja).padStart(5, '0')}-${tabla}`

/** El número de la hoja («79» o «00079»), el de una de sus tablas («00079-2»), su código o el enlace del QR que escribe un lector. `null` si no es nada de eso. */
export function leerHoja(texto: string): string | null {
  const limpio = texto.trim().toUpperCase()
  const enlace = /[?&]HOJA=([^&#]+)/.exec(limpio)?.[1]
  const deTabla = /^(\d{1,7})\s*-\s*[1-6]$/.exec(limpio)?.[1]
  if (deTabla !== undefined) return String(Number(deTabla))
  const codigo = (enlace ?? limpio).replace(/[\s-]/g, '')
  if (/^\d{1,7}$/.test(codigo)) return String(Number(codigo))
  return /^[2-9A-HJKMNP-Z]{8}$/.test(codigo) ? codigo : null
}
