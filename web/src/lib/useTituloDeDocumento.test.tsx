import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { NOMBRE_APLICACION, useTituloDeDocumento } from './useTituloDeDocumento'

describe('useTituloDeDocumento', () => {
  afterEach(() => {
    document.title = ''
  })

  it('pone «<título> — <aplicación>» y restaura el anterior al desmontar', () => {
    document.title = 'Antes'
    const { unmount } = renderHook(() => useTituloDeDocumento('Hola'))
    expect(document.title).toBe(`Hola — ${NOMBRE_APLICACION}`)
    unmount()
    expect(document.title).toBe('Antes')
  })

  it('actualiza el título si cambia con la pantalla montada', () => {
    const { rerender } = renderHook(({ titulo }) => useTituloDeDocumento(titulo), {
      initialProps: { titulo: 'Uno' },
    })
    expect(document.title).toBe(`Uno — ${NOMBRE_APLICACION}`)
    rerender({ titulo: 'Dos' })
    expect(document.title).toBe(`Dos — ${NOMBRE_APLICACION}`)
  })
})
