import { describe, expect, it } from 'vitest'
import { formatearFecha, leerIdDeRuta } from './formato'

describe('formatearFecha', () => {
  it('formatea la fecha en español y rechaza lo que no es fecha', () => {
    expect(formatearFecha('2026-11-06T12:00:00Z')).toMatch(/^6 nov\.? 2026/)
    expect(formatearFecha('no es una fecha')).toBe('—')
    expect(formatearFecha('')).toBe('—')
  })

  it('muestra SIEMPRE la hora de Ecuador (UTC-5), sea cual sea la zona del navegador', () => {
    // 01/12 03:30 UTC = 30/11 22:30 en Ecuador: el día y la hora son los de Ecuador.
    const texto = formatearFecha('2026-12-01T03:30:00Z')
    expect(texto).toMatch(/^30 nov\.? 2026/)
    expect(texto).toMatch(/22:30/)
    // 01/11 05:00 UTC = 01/11 00:00 en Ecuador (sin horario de verano: el desfase es fijo todo el año).
    expect(formatearFecha('2026-11-01T05:00:00Z')).toMatch(/^1 nov\.? 2026.*0?0:00/)
    expect(formatearFecha('2026-07-01T05:00:00Z')).toMatch(/^1 jul\.? 2026.*0?0:00/)
  })
})

describe('leerIdDeRuta', () => {
  it('el id de la ruta solo admite enteros positivos', () => {
    expect(leerIdDeRuta('8')).toBe(8)
    expect(leerIdDeRuta(undefined)).toBeNull()
    for (const malo of ['abc', '0', '-3', '1.5', '8abc', '', ' 8', '99999999999999999999']) {
      expect(leerIdDeRuta(malo)).toBeNull()
    }
  })
})
