/**
 * El script en línea de `index.html` aplica el tema ANTES de pintar (para que no haya un
 * destello claro). Su lógica está duplicada a propósito en `lib/tema.ts`: esta prueba
 * ejecuta el script real del HTML (inyectado como <script> en jsdom) y exige que decida
 * igual que el módulo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import html from '../../index.html?raw'
import { CLAVE_TEMA, resolverTema, type Tema } from './tema'

function extraerScript(): string {
  const m = /<script>([\s\S]*?)<\/script>/.exec(html)
  if (m?.[1] === undefined) throw new Error('index.html no tiene el script en línea del tema')
  return m[1]
}

/**
 * Los <script> inyectados corren dentro de la ventana de jsdom, que no es exactamente el
 * `window` global de vitest: se simula `matchMedia` en las dos.
 */
function ventanas(): Window[] {
  const dentro = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom?.window
  return dentro === undefined ? [window] : [window, dentro]
}

function simularSistema(oscuro: boolean | undefined) {
  for (const v of ventanas()) {
    Object.defineProperty(v, 'matchMedia', {
      configurable: true,
      writable: true,
      value: oscuro === undefined ? undefined : () => ({ matches: oscuro }),
    })
  }
}

/** Ejecuta el script de index.html en el documento y devuelve si puso la clase `dark`. */
function ejecutarScript(): boolean {
  document.documentElement.classList.remove('dark')
  const script = document.createElement('script')
  script.textContent = extraerScript()
  document.head.appendChild(script)
  script.remove()
  return document.documentElement.classList.contains('dark')
}

beforeEach(() => {
  window.localStorage.clear()
  document.documentElement.classList.remove('dark')
})

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
  document.documentElement.classList.remove('dark')
  simularSistema(undefined)
})

describe('script de index.html (tema antes de pintar)', () => {
  const casos: { guardado: string | null; sistemaOscuro: boolean; oscuro: boolean }[] = [
    { guardado: null, sistemaOscuro: false, oscuro: false },
    { guardado: null, sistemaOscuro: true, oscuro: true },
    { guardado: 'sistema', sistemaOscuro: true, oscuro: true },
    { guardado: 'sistema', sistemaOscuro: false, oscuro: false },
    { guardado: 'oscuro', sistemaOscuro: false, oscuro: true },
    { guardado: 'oscuro', sistemaOscuro: true, oscuro: true },
    { guardado: 'claro', sistemaOscuro: true, oscuro: false },
    { guardado: 'claro', sistemaOscuro: false, oscuro: false },
    { guardado: 'basura', sistemaOscuro: true, oscuro: true },
    { guardado: 'basura', sistemaOscuro: false, oscuro: false },
  ]

  it.each(casos)('guardado=%j, sistema oscuro=%j → oscuro=%j', ({ guardado, sistemaOscuro, oscuro }) => {
    if (guardado !== null) window.localStorage.setItem(CLAVE_TEMA, guardado)
    simularSistema(sistemaOscuro)

    expect(ejecutarScript()).toBe(oscuro)
  })

  it.each(casos)('decide igual que lib/tema.ts (guardado=%j, sistema oscuro=%j)', ({ guardado, sistemaOscuro }) => {
    if (guardado !== null) window.localStorage.setItem(CLAVE_TEMA, guardado)
    simularSistema(sistemaOscuro)
    const tema: Tema = guardado === 'claro' || guardado === 'oscuro' ? guardado : 'sistema'

    expect(ejecutarScript()).toBe(resolverTema(tema) === 'oscuro')
  })

  it('si el almacenamiento está bloqueado no falla y deja el tema claro', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError')
    })
    simularSistema(true)

    expect(ejecutarScript()).toBe(false)
  })
})
