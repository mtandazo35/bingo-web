/** Las formas de ganar una jugada. La comprobación la hace el servidor (`juego/modalidad.go`); aquí, los textos y qué se puede elegir. */
import { CENTRO } from '@/features/eventos/figuras'
import type { Modalidad, Partida, Sigue } from './api'

/** `dibujo` es el de una tabla con número en el centro. */
export const MODALIDADES: readonly { clave: Modalidad; nombre: string; explicacion: string; dibujo: string }[] = [
  { clave: 'llena', nombre: 'Tabla llena', explicacion: 'Gana quien completa todos los números de su tabla.', dibujo: '1111111111111111111111111' },
  { clave: 'quina', nombre: 'Quina', explicacion: 'Gana la primera línea de 5: horizontal, vertical o diagonal.', dibujo: '0000000000111110000000000' },
  { clave: 'cruz', nombre: 'Cruz', explicacion: 'Gana quien completa la fila y la columna del centro.', dibujo: '0010000100111110010000100' },
  { clave: 'loco', nombre: 'Bingo loco', explicacion: 'Gana quien tenga los 5 primeros números que salgan, estén donde estén.', dibujo: '1000000010001000000101000' },
]

export const modalidadDe = (clave: Modalidad) => MODALIDADES.find((m) => m.clave === clave) ?? MODALIDADES[0]

/** La casilla del centro libre en un dibujo; las demás son 1 (hace falta) o 0. */
export const LIBRE = 'L'
const CON_LIBRE: Record<Modalidad, { dibujo: string; aviso: string }> = {
  llena: { dibujo: '111111111111L111111111111', aviso: '' },
  quina: { dibujo: '000001111100L000000000000', aviso: ' El centro libre no cuenta: las líneas que pasan por él no valen.' },
  cruz: { dibujo: '001000010011L110010000100', aviso: ' El centro libre ya está marcado.' },
  loco: { dibujo: '100000001001L000000101000', aviso: ' El centro libre no cuenta.' },
}

/** Cómo se enseña una forma de ganar para esas figuras: basta una tabla con el centro libre para avisarlo. */
export function comoSeGana(clave: Modalidad, figuras: readonly string[]): { dibujo: string; explicacion: string } {
  const { dibujo, explicacion } = modalidadDe(clave)
  if (!figuras.some((f) => f[CENTRO] !== '1')) return { dibujo, explicacion }
  return { dibujo: CON_LIBRE[clave].dibujo, explicacion: explicacion + CON_LIBRE[clave].aviso }
}

const PRIMEROS = 5
export const SIGUE: readonly Sigue[] = ['quina', 'llena']

/** Con qué se gana ahora: el bingo loco solo vale para los 5 primeros números; al salir el sexto se juega lo que sigue. */
export function enCurso({ modalidad, sigue, bolas }: Pick<Partida, 'modalidad' | 'sigue' | 'bolas'>): Modalidad {
  return modalidad === 'loco' && bolas.length > PRIMEROS ? sigue || 'quina' : modalidad
}

/** Con qué puede ganar aún una tabla: en el bingo loco, si le faltó uno de los primeros, ya solo con lo que sigue. */
export function leSirve({ modalidad, sigue, bolas }: Pick<Partida, 'modalidad' | 'sigue' | 'bolas'>, numeros: readonly number[]): Modalidad {
  return modalidad === 'loco' && bolas.slice(0, PRIMEROS).some((n) => !numeros.includes(n)) ? sigue || 'quina' : modalidad
}

/** Ya salieron los 5 primeros números del bingo loco. */
export const pasoElLoco = ({ modalidad, bolas }: Pick<Partida, 'modalidad' | 'bolas'>) => modalidad === 'loco' && bolas.length >= PRIMEROS

const CINCO = [0, 1, 2, 3, 4]
const QUINAS = [...CINCO.map((i) => CINCO.map((j) => i * 5 + j)), ...CINCO.map((i) => CINCO.map((j) => j * 5 + i)), [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]]
const CRUZ = [...'0010000100111110010000100'].flatMap((c, i) => (c === '1' ? [i] : []))

/** Si una tabla con esa figura puede ganar así: una letra X no tiene cruz, y con el centro libre tampoco quina. */
export function seJuega(modalidad: Modalidad, figura: string): boolean {
  const entera = (casillas: readonly number[]) => casillas.every((i) => figura[i] === '1' || (modalidad === 'cruz' && i === CENTRO))
  if (modalidad === 'quina') return QUINAS.some(entera)
  if (modalidad === 'cruz') return entera(CRUZ)
  if (modalidad === 'loco') return figura.split('1').length - 1 >= 5
  return true
}
