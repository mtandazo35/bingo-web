/** Figuras de las tablas: máscaras de 25 casillas por filas (1 = lleva número). El centro en 0 es la casilla LIBRE. */
export const CENTRO = 12
export const MIN_CASILLAS = 4

const mascara = (...filas: string[]) => filas.join('')

export const FIGURAS: readonly { nombre: string; mascara: string }[] = [
  { nombre: 'Tabla llena', mascara: mascara('11111', '11111', '11011', '11111', '11111') },
  { nombre: 'Llena todo, sin LIBRE', mascara: mascara('11111', '11111', '11111', '11111', '11111') },
  { nombre: 'Letra O', mascara: mascara('11111', '10001', '10001', '10001', '11111') },
  { nombre: 'Letra X', mascara: mascara('10001', '01010', '00000', '01010', '10001') },
  { nombre: 'Letra N', mascara: mascara('10001', '11001', '10001', '10011', '10001') },
  { nombre: 'Letra Z', mascara: mascara('11111', '00010', '00000', '01000', '11111') },
  { nombre: 'Letra L', mascara: mascara('10000', '10000', '10000', '10000', '11111') },
  { nombre: 'Letra T', mascara: mascara('11111', '00100', '00000', '00100', '00100') },
  { nombre: 'Letra H', mascara: mascara('10001', '10001', '11011', '10001', '10001') },
  { nombre: 'Letra U', mascara: mascara('10001', '10001', '10001', '10001', '11111') },
  { nombre: 'Letra E', mascara: mascara('11111', '10000', '11010', '10000', '11111') },
  { nombre: 'Cruz', mascara: mascara('00100', '00100', '11011', '00100', '00100') },
]

export const TABLA_LLENA = FIGURAS[0].mascara

/** Pone o quita el número del centro sin tocar el resto de la figura. */
export function conCentro(m: string, numero: boolean): string {
  return m.slice(0, CENTRO) + (numero ? '1' : '0') + m.slice(CENTRO + 1)
}

/** Qué lleva el centro de las tablas: el texto (LIBRE), un número, o unas una cosa y otras otra. */
export function centroDe(figuras: readonly string[]): 'texto' | 'numero' | 'varios' {
  const numeros = figuras.filter((f) => f[CENTRO] === '1').length
  return numeros === 0 ? 'texto' : numeros === figuras.length ? 'numero' : 'varios'
}

/** Figura de la lista que corresponde a una máscara; una letra sigue siendo esa letra aunque lleve número en el centro. */
export function figuraDeLista(m: string) {
  return FIGURAS.find((f) => f.mascara === m) ?? FIGURAS.find((f) => f.mascara === conCentro(m, false))
}

export function nombreDeFigura(m: string): string {
  return figuraDeLista(m)?.nombre ?? 'Personalizada'
}

/** Cambia de figura conservando lo que lleva el centro, salvo en las dos tablas llenas, que ya lo dicen en su nombre. */
export function elegirFigura(nueva: string, actual: string): string {
  return nueva === TABLA_LLENA || nueva === conCentro(TABLA_LLENA, true) ? nueva : conCentro(nueva, actual[CENTRO] === '1')
}

/** Cambia una casilla de la figura. En el centro alterna entre LIBRE y un número. */
export function alternarCasilla(m: string, i: number): string {
  return m.slice(0, i) + (m[i] === '1' ? '0' : '1') + m.slice(i + 1)
}

/** Ajusta la lista de figuras a la cantidad de tablas: conserva las que hay y completa con tabla llena, con el mismo centro. */
export function ajustarFiguras(figuras: readonly string[], tablas: number): string[] {
  const llena = conCentro(TABLA_LLENA, figuras.length > 0 && centroDe(figuras) === 'numero')
  return Array.from({ length: tablas }, (_, i) => figuras[i] ?? llena)
}

/** Números de ejemplo para la vista previa: fijos, dentro del rango de cada columna y sin repetir. */
export function cartonDeEjemplo(m: string, tabla: number): number[] {
  return Array.from({ length: 25 }, (_, i) => {
    if (m[i] !== '1') return 0
    const columna = i % 5
    const fila = Math.floor(i / 5)
    return columna * 15 + 1 + ((fila * 4 + columna * 3 + tabla * 2) % 15)
  })
}
