/**
 * Ayudantes de prueba COMUNES a todas las funcionalidades (Usuarios, Zonas, Sucursales…).
 * Cada módulo conserva en su `soporte-pruebas.tsx` lo propio: datos inventados, manejadores
 * de MSW de su API y su `renderizar` con sus rutas reales.
 *
 *  - `errorApi`                  respuesta de error del servidor con el formato único.
 *  - `crearPuerta`               promesa diferida para probar «en curso» sin esperar tiempo real.
 *  - `simularPantallaCompacta`   `matchMedia` de teléfono/tableta (la lista pasa a tarjetas).
 *  - `renderizarPantalla`        monta tus rutas con avisos (`Toaster`) y la sonda de la URL.
 *  - `ubicacionActual`           ruta y consulta actuales (con la sonda de `renderizarPantalla`).
 *  - `elegirOpcion`, `filaDe`, `abrirAcciones`   gestos habituales con selectores, tablas y menús.
 */
import type { ReactNode } from 'react'
import { screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { HttpResponse } from 'msw'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import { PANTALLA_COMPACTA } from '@/lib/useCoincide'
import { SondaUbicacion } from './componentes'
import { meAdministrador } from './fixtures'
import { renderConAplicacion, type OpcionesRender } from './render'

/** Errores del §2 con el formato único del servidor. */
export function errorApi(
  status: number,
  codigo: string,
  mensaje: string,
  campos?: Record<string, string>,
  /** Campos propios del código, p. ej. `{ reintentar_en_segundos: 45 }` en un 429 o `{ uso: {…} }` en un 409. */
  extra?: Record<string, unknown>,
): Response {
  return HttpResponse.json(
    { error: { codigo, mensaje, ...(campos ? { campos } : {}), ...extra } },
    { status },
  )
}

/**
 * Una respuesta que se queda esperando hasta que la PRUEBA la libere con `abrir()`.
 * Sustituye a los retardos reales (`delay(150)`): no depende del reloj ni de la carga
 * de la máquina, y la prueba comprueba el estado «en curso» con total calma.
 *
 *   const puerta = crearPuerta()
 *   server.use(http.post('/api/…', async () => { await puerta.cerrada; return … }))
 *   … acciones y aserciones del estado «guardando» …
 *   puerta.abrir()
 */
export function crearPuerta() {
  let abrir: () => void = () => undefined
  const cerrada = new Promise<void>((resolver) => {
    abrir = resolver
  })
  return { cerrada, abrir: () => abrir() }
}

/**
 * Simula una pantalla compacta (teléfono o tableta): `matchMedia` cumple la consulta
 * de «pantalla compacta» y la lista se pinta como tarjetas. Devuelve la función que
 * deshace la simulación; llámala en `afterEach`.
 */
export function simularPantallaCompacta(): () => void {
  const original = Object.getOwnPropertyDescriptor(window, 'matchMedia')
  const simulado = (consulta: string): MediaQueryList => ({
    matches: consulta === PANTALLA_COMPACTA,
    media: consulta,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: simulado })
  return () => {
    if (original === undefined) Reflect.deleteProperty(window, 'matchMedia')
    else Object.defineProperty(window, 'matchMedia', original)
  }
}

/**
 * Monta `rutas` (las rutas reales del módulo, p. ej. `<RutasDePrueba />`) con avisos
 * (`Toaster`) y la sonda de la URL, por defecto como administrador.
 */
export function renderizarPantalla(rutas: ReactNode, opciones: OpcionesRender = {}) {
  // Sonner guarda los avisos activos en un almacén global y los reproduce al montarse
  // un `Toaster` nuevo: sin esto, el aviso de una prueba aparecería en la siguiente.
  toast.dismiss()
  return renderConAplicacion(
    <>
      {rutas}
      <SondaUbicacion />
      <Toaster />
    </>,
    { usuario: meAdministrador, ...opciones },
  )
}

/** Ruta y consulta actuales (`/usuarios?estado=todos`). */
export function ubicacionActual(): string {
  return screen.getByTestId('ubicacion').textContent ?? ''
}

/** Abre un selector de Radix por su nombre accesible y elige la opción. */
export async function elegirOpcion(user: UserEvent, selector: string | RegExp, opcion: string | RegExp) {
  await user.click(screen.getByRole('combobox', { name: selector }))
  await user.click(await screen.findByRole('option', { name: opcion }))
}

/** Fila de la tabla que contiene el texto dado. */
export function filaDe(texto: string | RegExp): HTMLElement {
  const celda = screen.getByText(texto)
  const fila = celda.closest('tr')
  if (fila === null) throw new Error(`«${String(texto)}» no está dentro de una fila de la tabla.`)
  return fila
}

/** Abre el menú de acciones de la fila de `nombre` («Acciones de {nombre}») y devuelve el menú. */
export async function abrirAcciones(user: UserEvent, nombre: string): Promise<HTMLElement> {
  await user.click(screen.getByRole('button', { name: `Acciones de ${nombre}` }))
  return screen.findByRole('menu')
}
