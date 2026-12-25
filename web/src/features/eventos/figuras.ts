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

export function nombreDeFigura(m: string): string {
  return FIGURAS.find((f) => f.mascara === m)?.nombre ?? 'Personalizada'
}

/** Cambia una casilla de la figura. En el centro alterna entre LIBRE y un número. */
export function alternarCasilla(m: string, i: number): string {
  return m.slice(0, i) + (m[i] === '1' ? '0' : '1') + m.slice(i + 1)
}

/** Ajusta la lista de figuras a la cantidad de tablas: conserva las que hay y completa con tabla llena. */
export function ajustarFiguras(figuras: readonly string[], tablas: number): string[] {
  return Array.from({ length: tablas }, (_, i) => figuras[i] ?? TABLA_LLENA)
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
