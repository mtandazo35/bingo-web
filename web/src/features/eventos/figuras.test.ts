import { alternarCasilla, ajustarFiguras, cartonDeEjemplo, CENTRO, centroDe, conCentro, elegirFigura, FIGURAS, MIN_CASILLAS, nombreDeFigura, TABLA_LLENA } from './figuras'
import { colorDeTexto, colorSobreBlanco, fechaLarga } from './papel'

it('todas las figuras de la lista son válidas para la API', () => {
  for (const { nombre, mascara } of FIGURAS) {
    expect(mascara, nombre).toMatch(/^[01]{25}$/)
    expect(mascara.split('1').length - 1, nombre).toBeGreaterThanOrEqual(MIN_CASILLAS)
  }
  expect(new Set(FIGURAS.map((f) => f.mascara)).size).toBe(FIGURAS.length)
})

it('los números de ejemplo respetan la figura, el rango de la columna y no se repiten', () => {
  for (let tabla = 0; tabla < 6; tabla++) {
    const c = cartonDeEjemplo(TABLA_LLENA, tabla)
    const usados = c.filter((n) => n > 0)
    expect(new Set(usados).size).toBe(24)
    c.forEach((n, i) => {
      if (i === CENTRO) expect(n).toBe(0)
      else expect(Math.floor((n - 1) / 15)).toBe(i % 5)
    })
  }
})

it('alterna casillas, también el centro, y ajusta la cantidad de tablas', () => {
  const sinLibre = alternarCasilla(TABLA_LLENA, CENTRO)
  expect(nombreDeFigura(sinLibre)).toBe('Llena todo, sin LIBRE')
  expect(cartonDeEjemplo(sinLibre, 0)[CENTRO]).toBeGreaterThan(30)
  expect(alternarCasilla(sinLibre, CENTRO)).toBe(TABLA_LLENA)
  const cambiada = alternarCasilla(TABLA_LLENA, 0)
  expect(cambiada[0]).toBe('0')
  expect(nombreDeFigura(cambiada)).toBe('Personalizada')
  expect(ajustarFiguras([cambiada], 2)).toEqual([cambiada, TABLA_LLENA])
  expect(ajustarFiguras([cambiada, TABLA_LLENA], 1)).toEqual([cambiada])
})

it('el centro con número no cambia la figura y se conserva al elegir otra o añadir tablas', () => {
  const x = FIGURAS.find((f) => f.nombre === 'Letra X')!.mascara
  const llena = conCentro(TABLA_LLENA, true)
  expect(nombreDeFigura(conCentro(x, true))).toBe('Letra X')
  expect(elegirFigura(x, llena)).toBe(conCentro(x, true))
  expect(elegirFigura(x, TABLA_LLENA)).toBe(x)
  expect(elegirFigura(TABLA_LLENA, llena)).toBe(TABLA_LLENA)
  expect([[x], [llena], [x, llena]].map(centroDe)).toEqual(['texto', 'numero', 'varios'])
  expect(ajustarFiguras([llena], 2)).toEqual([llena, llena])
})

it('la fecha no se corre de día y el texto contrasta con el color', () => {
  expect(fechaLarga('2027-01-02')).toBe('sábado, 2 de enero de 2027')
  expect(fechaLarga('')).toBe('')
  expect(colorDeTexto('#1e3a5f')).toBe('#ffffff')
  expect(colorDeTexto('#ffe600')).toBe('#121721')
  expect(colorSobreBlanco('#ffe600')).toBe('#121721')
  expect(colorSobreBlanco('#1e3a5f')).toBe('#1e3a5f')
})
