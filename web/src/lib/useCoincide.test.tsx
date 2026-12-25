import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { simularPantallaCompacta } from '@/test/soporte'
import { PANTALLA_COMPACTA, useCoincide } from './useCoincide'

/** Un `matchMedia` que coincide solo con `consulta` y avisa a quien escucha cuando se cambia. */
function instalarMatchMediaControlable(consulta: string, inicial: boolean) {
  const original = Object.getOwnPropertyDescriptor(window, 'matchMedia')
  let coincide = inicial
  const oyentes = new Set<() => void>()
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (q: string) =>
      ({
        get matches() {
          return q === consulta && coincide
        },
        media: q,
        addEventListener: (_tipo: string, oyente: () => void) => oyentes.add(oyente),
        removeEventListener: (_tipo: string, oyente: () => void) => oyentes.delete(oyente),
      }) as unknown as MediaQueryList,
  })
  return {
    cambiar(valor: boolean) {
      coincide = valor
      oyentes.forEach((oyente) => oyente())
    },
    oyentes,
    restaurar: () => {
      if (original === undefined) Reflect.deleteProperty(window, 'matchMedia')
      else Object.defineProperty(window, 'matchMedia', original)
    },
  }
}

let deshacer: (() => void) | undefined
afterEach(() => {
  deshacer?.()
  deshacer = undefined
})

describe('useCoincide', () => {
  it('la pantalla compacta es la de menos de 80 rem (el menú lateral quita 288 px desde md y las tablas no caben)', () => {
    expect(PANTALLA_COMPACTA).toBe('(width < 80rem)')
  })

  it('lee el valor real en el primer pintado (sin parpadeo)', () => {
    const medios = instalarMatchMediaControlable(PANTALLA_COMPACTA, true)
    deshacer = medios.restaurar
    const { result } = renderHook(() => useCoincide(PANTALLA_COMPACTA))
    expect(result.current).toBe(true)
  })

  it('por defecto (jsdom) no coincide: tabla, no tarjetas', () => {
    const { result } = renderHook(() => useCoincide(PANTALLA_COMPACTA))
    expect(result.current).toBe(false)
  })

  it('se actualiza si cambia (girar el teléfono, redimensionar) y deja de escuchar al desmontar', () => {
    const medios = instalarMatchMediaControlable(PANTALLA_COMPACTA, false)
    deshacer = medios.restaurar
    const { result, unmount } = renderHook(() => useCoincide(PANTALLA_COMPACTA))
    expect(result.current).toBe(false)
    expect(medios.oyentes.size).toBe(1)

    act(() => medios.cambiar(true))
    expect(result.current).toBe(true)
    act(() => medios.cambiar(false))
    expect(result.current).toBe(false)

    unmount()
    expect(medios.oyentes.size).toBe(0)
  })

  it('una consulta distinta no coincide', () => {
    const medios = instalarMatchMediaControlable(PANTALLA_COMPACTA, true)
    deshacer = medios.restaurar
    const { result } = renderHook(() => useCoincide('(width < 10rem)'))
    expect(result.current).toBe(false)
  })

  it('tolera que matchMedia no exista (nunca coincide ni falla)', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'matchMedia')
    Reflect.deleteProperty(window, 'matchMedia')
    deshacer = () => {
      if (original !== undefined) Object.defineProperty(window, 'matchMedia', original)
    }
    const { result } = renderHook(() => useCoincide(PANTALLA_COMPACTA))
    expect(result.current).toBe(false)
  })

  it('con simularPantallaCompacta() de las pruebas coincide, y se deshace', () => {
    deshacer = simularPantallaCompacta()
    const { result } = renderHook(() => useCoincide(PANTALLA_COMPACTA))
    expect(result.current).toBe(true)
  })
})
