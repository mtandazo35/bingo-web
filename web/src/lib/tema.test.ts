import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CLAVE_TEMA,
  aplicarTema,
  establecerTema,
  guardarTema,
  leerTema,
  resolverTema,
  sistemaEsOscuro,
} from './tema'

/** matchMedia falso y controlable: jsdom no lo trae. */
function simularSistema(oscuro: boolean) {
  const oyentes = new Set<() => void>()
  let actual = oscuro
  const consulta = {
    get matches() {
      return actual
    },
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_tipo: string, fn: () => void) => oyentes.add(fn),
    removeEventListener: (_tipo: string, fn: () => void) => oyentes.delete(fn),
  }
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn(() => consulta),
  })
  return {
    cambiar(nuevo: boolean) {
      actual = nuevo
      oyentes.forEach((fn) => fn())
    },
  }
}

function quitarMatchMedia() {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: undefined })
}

const esOscura = () => document.documentElement.classList.contains('dark')

beforeEach(() => {
  window.localStorage.clear()
  document.documentElement.classList.remove('dark')
  quitarMatchMedia()
})

afterEach(() => {
  vi.restoreAllMocks()
  quitarMatchMedia()
})

describe('leerTema / guardarTema', () => {
  it('sin nada guardado es «sistema»', () => {
    expect(leerTema()).toBe('sistema')
  })

  it.each(['claro', 'oscuro', 'sistema'] as const)('recuerda «%s»', (tema) => {
    guardarTema(tema)
    expect(window.localStorage.getItem(CLAVE_TEMA)).toBe(tema)
    expect(leerTema()).toBe(tema)
  })

  it.each(['', 'negro', 'DARK', '{"tema":"oscuro"}', 'null'])('un valor inválido («%s») se trata como «sistema»', (valor) => {
    window.localStorage.setItem(CLAVE_TEMA, valor)
    expect(leerTema()).toBe('sistema')
  })

  it('si el navegador bloquea el almacenamiento no revienta (leer ni guardar)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    expect(leerTema()).toBe('sistema')
    expect(() => guardarTema('oscuro')).not.toThrow()
    // El tema se aplica igualmente en esta pestaña.
    expect(() => establecerTema('oscuro')).not.toThrow()
    expect(esOscura()).toBe(true)
  })
})

describe('resolverTema', () => {
  it('«sistema» sigue al sistema operativo', () => {
    simularSistema(true)
    expect(sistemaEsOscuro()).toBe(true)
    expect(resolverTema('sistema')).toBe('oscuro')
    simularSistema(false)
    expect(resolverTema('sistema')).toBe('claro')
  })

  it('«claro» y «oscuro» ignoran al sistema', () => {
    simularSistema(true)
    expect(resolverTema('claro')).toBe('claro')
    simularSistema(false)
    expect(resolverTema('oscuro')).toBe('oscuro')
  })

  it('sin matchMedia (entornos viejos o pruebas) «sistema» es claro y no revienta', () => {
    expect(sistemaEsOscuro()).toBe(false)
    expect(resolverTema('sistema')).toBe('claro')
  })
})

describe('aplicarTema / establecerTema', () => {
  it('pone y quita la clase dark en <html>', () => {
    aplicarTema('oscuro')
    expect(esOscura()).toBe(true)
    aplicarTema('claro')
    expect(esOscura()).toBe(false)
  })

  it('«sistema» aplica lo que diga el sistema', () => {
    simularSistema(true)
    aplicarTema('sistema')
    expect(esOscura()).toBe(true)
    simularSistema(false)
    aplicarTema('sistema')
    expect(esOscura()).toBe(false)
  })

  it('establecerTema guarda la elección y la aplica', () => {
    establecerTema('oscuro')
    expect(window.localStorage.getItem(CLAVE_TEMA)).toBe('oscuro')
    expect(esOscura()).toBe(true)

    establecerTema('claro')
    expect(window.localStorage.getItem(CLAVE_TEMA)).toBe('claro')
    expect(esOscura()).toBe(false)
  })
})

describe('iniciarTema (vigilancia de cambios externos)', () => {
  // El módulo guarda estado global y se inicia una sola vez: cada caso lo carga limpio.
  async function cargarLimpio() {
    vi.resetModules()
    return import('./tema')
  }

  it('aplica el tema guardado al arrancar', async () => {
    window.localStorage.setItem(CLAVE_TEMA, 'oscuro')
    const tema = await cargarLimpio()
    tema.iniciarTema()
    expect(esOscura()).toBe(true)
  })

  it('con «sistema», un cambio del sistema operativo cambia la interfaz sin recargar', async () => {
    const sistema = simularSistema(false)
    const tema = await cargarLimpio()
    tema.iniciarTema()
    expect(esOscura()).toBe(false)

    sistema.cambiar(true)
    expect(esOscura()).toBe(true)
    sistema.cambiar(false)
    expect(esOscura()).toBe(false)
  })

  it('con un tema forzado, el sistema operativo ya no manda', async () => {
    const sistema = simularSistema(false)
    window.localStorage.setItem(CLAVE_TEMA, 'claro')
    const tema = await cargarLimpio()
    tema.iniciarTema()

    sistema.cambiar(true)
    expect(esOscura()).toBe(false)
  })

  it('un cambio del tema en otra pestaña (evento storage) se aplica aquí', async () => {
    const tema = await cargarLimpio()
    tema.iniciarTema()
    expect(esOscura()).toBe(false)

    window.localStorage.setItem(CLAVE_TEMA, 'oscuro')
    window.dispatchEvent(new StorageEvent('storage', { key: CLAVE_TEMA, newValue: 'oscuro' }))
    expect(esOscura()).toBe(true)

    // Otra clave no es asunto del tema.
    window.localStorage.setItem(CLAVE_TEMA, 'claro')
    window.dispatchEvent(new StorageEvent('storage', { key: 'otra_cosa', newValue: 'x' }))
    expect(esOscura()).toBe(true)
  })

  it('llamarlo dos veces no duplica los oyentes', async () => {
    const sistema = simularSistema(false)
    const tema = await cargarLimpio()
    tema.iniciarTema()
    tema.iniciarTema()
    const consulta = window.matchMedia('(prefers-color-scheme: dark)')
    const alta = vi.spyOn(consulta, 'addEventListener')
    tema.iniciarTema()
    expect(alta).not.toHaveBeenCalled()
    sistema.cambiar(true)
    expect(esOscura()).toBe(true)
  })
})
