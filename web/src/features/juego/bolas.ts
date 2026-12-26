import { nombreDeFigura } from '@/features/eventos/figuras'
import type { EstadoDeJuego, Partida } from './api'
import { modalidadDe } from './modalidades'

export const LETRAS = ['B', 'I', 'N', 'G', 'O'] as const
export const MAX_BOLA = 75

export const letraDe = (n: number) => LETRAS[Math.floor((n - 1) / 15)]
/** «B 7». */
export const cantada = (n: number) => `${letraDe(n)} ${n}`

type Evento = EstadoDeJuego['evento']

/**
 * Cómo se llama en pantalla cada tabla de la hoja. Si el papel no las rotula, la hoja entera es «la tabla» y sus partes
 * son cuadros: «Tabla 2» sería la hoja número 2.
 */
export const nombreDeCuadro = (evento: Pick<Evento, 'sin_rotulo'>, tabla: number) => `${evento.sin_rotulo ? 'Cuadro' : 'Tabla'} ${tabla}`

/** «Tabla 2 · Letra X», «Tablas 1, 2 y 4» o «Todas las tablas»; con otra modalidad, «Quina · Tabla 2» o «Bingo loco, luego quina · Tabla 2». */
export function nombreDeJuego({ tablas, modalidad, sigue }: Pick<Partida, 'tablas' | 'modalidad' | 'sigue'>, evento: Pick<Evento, 'figuras' | 'sin_rotulo'>): string {
  if (modalidad !== 'llena') return `${modalidadDe(modalidad).nombre}${sigue && `, luego ${modalidadDe(sigue).nombre.toLowerCase()}`} · ${nombreDeCuadros(tablas, evento)}`
  const nombre = nombreDeCuadros(tablas, evento)
  return tablas.length === 1 ? `${nombre} · ${nombreDeFigura(evento.figuras[tablas[0] - 1] ?? '')}` : nombre
}

function nombreDeCuadros(tablas: readonly number[], evento: Pick<Evento, 'figuras' | 'sin_rotulo'>): string {
  if (tablas.length === 1) return nombreDeCuadro(evento, tablas[0])
  if (tablas.length === evento.figuras.length) return evento.sin_rotulo ? 'Todos los cuadros' : 'Todas las tablas'
  return `${evento.sin_rotulo ? 'Cuadros' : 'Tablas'} ${tablas.slice(0, -1).join(', ')} y ${tablas.at(-1)}`
}

/** El número grande que lleva el papel arriba, en pantalla sin los ceros de delante. */
export const nombreDeHoja = (evento: Pick<Evento, 'sin_rotulo'>, n: number) => `${evento.sin_rotulo ? 'Tabla' : 'Hoja'} ${n}`

/**
 * La tabla ganadora, sin los ceros de delante: «Tabla 12» si la hoja lleva una sola o es toda ella una tabla; si no,
 * «Tabla 12-3», como sale encima. Sin rótulos y con varios cuadros en juego, dice también cuál.
 */
export function nombreDeTabla(evento: Pick<Evento, 'sin_rotulo' | 'figuras'>, { tablas }: Pick<Partida, 'tablas'>, { hoja, tabla }: { hoja: number; tabla: number }): string {
  if (evento.figuras.length === 1) return `Tabla ${hoja}`
  if (!evento.sin_rotulo) return `Tabla ${hoja}-${tabla}`
  return tablas.length === 1 ? `Tabla ${hoja}` : `Tabla ${hoja}, cuadro ${tabla}`
}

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
