import { describe, expect, it } from 'vitest'
import {
  ESPERA_MAXIMA_SEGUNDOS,
  formatearCuentaAtras,
  formatearEspera,
  segundosDeEspera,
} from './espera'

describe('segundosDeEspera', () => {
  it('lee reintentar_en_segundos del servidor', () => {
    expect(segundosDeEspera({ reintentar_en_segundos: 90 })).toBe(90)
  })

  it('redondea hacia arriba los decimales', () => {
    expect(segundosDeEspera({ reintentar_en_segundos: 0.2 })).toBe(1)
    expect(segundosDeEspera({ reintentar_en_segundos: 59.01 })).toBe(60)
  })

  it('el tope es de 1 hora', () => {
    expect(ESPERA_MAXIMA_SEGUNDOS).toBe(3600)
  })

  it.each([
    ['justo el tope', 3600, 3600],
    ['un segundo por encima', 3601, 3600],
    ['mil millones de segundos (31 años)', 1e9, 3600],
    ['el mayor número de JavaScript', 1e308, 3600],
    ['Number.MAX_VALUE', Number.MAX_VALUE, 3600],
    ['un decimal por encima del tope', 3600.5, 3600],
  ])('limita la espera al tope: %s', (_caso, valor, esperado) => {
    expect(segundosDeEspera({ reintentar_en_segundos: valor })).toBe(esperado)
  })

  it.each([
    ['sin extra', undefined],
    ['extra vacío', {}],
    ['texto', { reintentar_en_segundos: '30' }],
    ['cero', { reintentar_en_segundos: 0 }],
    ['negativo', { reintentar_en_segundos: -5 }],
    ['infinito', { reintentar_en_segundos: Infinity }],
    ['NaN', { reintentar_en_segundos: Number.NaN }],
    ['null', { reintentar_en_segundos: null }],
  ])('devuelve null si el dato no sirve (%s)', (_caso, extra) => {
    expect(segundosDeEspera(extra)).toBeNull()
  })
})

describe('formatearEspera', () => {
  it.each([
    [1, '1 segundo'],
    [2, '2 segundos'],
    [45, '45 segundos'],
    [59, '59 segundos'],
    [60, '1 minuto'],
    [61, '1 minuto y 1 segundo'],
    [125, '2 minutos y 5 segundos'],
    [900, '15 minutos'],
    [3599, '59 minutos y 59 segundos'],
    [3600, '1 hora'],
    [3660, '1 hora y 1 minuto'],
    [7200, '2 horas'],
    [7380, '2 horas y 3 minutos'],
    [0, '0 segundos'],
    [-3, '0 segundos'],
    [1.2, '2 segundos'],
  ])('%s s → %s', (segundos, texto) => {
    expect(formatearEspera(segundos)).toBe(texto)
  })
})

describe('formatearCuentaAtras', () => {
  it.each([
    [0, '0:00'],
    [7, '0:07'],
    [59, '0:59'],
    [60, '1:00'],
    [65, '1:05'],
    [900, '15:00'],
    [3600, '60:00'],
    [-1, '0:00'],
  ])('%s s → %s', (segundos, texto) => {
    expect(formatearCuentaAtras(segundos)).toBe(texto)
  })
})
