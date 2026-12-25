import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { server } from './server'

// jsdom no implementa varias APIs del navegador que usan Radix UI y shadcn
// (menús, selectores, paneles). Se simulan para que las pruebas no fallen.
if (typeof window !== 'undefined') {
  if (!Reflect.has(window, 'matchMedia')) {
    window.matchMedia = ((consulta: string) => ({
      matches: false,
      media: consulta,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }))
  }

  if (!Reflect.has(globalThis, 'ResizeObserver')) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }

  if (!Reflect.has(Element.prototype, 'scrollIntoView')) {
    Element.prototype.scrollIntoView = vi.fn()
  }
  if (!Reflect.has(Element.prototype, 'hasPointerCapture')) {
    Element.prototype.hasPointerCapture = () => false
    Element.prototype.setPointerCapture = () => {}
    Element.prototype.releasePointerCapture = () => {}
  }
}

// Toda petición debe estar declarada en la prueba: si no, falla en voz alta.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))

afterEach(() => {
  cleanup()
  server.resetHandlers()
})

afterAll(() => server.close())
