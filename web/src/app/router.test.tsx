/**
 * El mapa de rutas real (`AppRoutes`, con `MODULOS` tal como esté): la pantalla de inicio, el 404 dentro del
 * diseño y la guarda de sesión (`/login` fuera del diseño, todo lo demás dentro de `RequireAuth`). La sesión se
 * simula con un contexto fijo; el flujo con el proveedor real está en `features/auth/flujo.test.tsx`. Las rutas
 * de los módulos y su permiso se prueban en `modulos.test.tsx`; el menú, en `AppLayout.test.tsx`.
 */
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { SondaUbicacion } from '@/test/componentes'
import { meAdministrador, meOperador } from '@/test/fixtures'
import { renderConAplicacion, type OpcionesRender } from '@/test/render'
import { ubicacionActual } from '@/test/soporte'
import { server } from '@/test/server'
import { AppRoutes } from './router'

/** Las rutas reales con la sonda de la URL (para comprobar a dónde llevan las redirecciones). */
function renderizar(opciones: OpcionesRender) {
  return renderConAplicacion(
    <>
      <AppRoutes />
      <SondaUbicacion />
    </>,
    opciones,
  )
}

describe('router — humo', () => {
  beforeEach(() => {
    // El menú recuerda en `localStorage` su estado: cada prueba parte del menú recién abierto.
    window.localStorage.clear()
    // El Inicio enseña los bingos recientes.
    server.use(http.get('/api/eventos', () => HttpResponse.json({ items: [], page: 1, page_size: 3, total: 0 })))
  })

  it('/ es la pantalla de inicio, con un único h1 «Inicio» y el título de la pestaña', () => {
    renderizar({ ruta: '/', usuario: meAdministrador })

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Inicio' })).toBeInTheDocument()
    expect(document.title).toBe(`Inicio — ${NOMBRE_APLICACION}`)
  })

  it('la pantalla de inicio va dentro del diseño: barra superior, menú y contenido', () => {
    renderizar({ ruta: '/', usuario: meAdministrador })

    expect(screen.getByRole('banner')).toBeInTheDocument()
    const menu = screen.getByRole('navigation', { name: 'Navegación principal' })
    expect(within(menu).getByRole('link', { name: 'Inicio' })).toHaveAttribute('href', '/')
    expect(within(screen.getByRole('main')).getByRole('heading', { level: 1, name: 'Inicio' })).toBeInTheDocument()
  })

  it('«Inicio» marca la ruta actual en el menú y el selector de tema está a la vista', () => {
    renderizar({ ruta: '/', usuario: meOperador })

    const menu = screen.getByRole('navigation', { name: 'Navegación principal' })
    expect(within(menu).getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page')
    const selector = screen.getByRole('group', { name: 'Tema de la interfaz' })
    expect(within(selector).getByRole('button', { name: 'Claro' })).toBeInTheDocument()
    expect(within(selector).getByRole('button', { name: 'Oscuro' })).toBeInTheDocument()
    expect(within(selector).getByRole('button', { name: 'Sistema' })).toBeInTheDocument()
  })

  it('una ruta inexistente muestra el 404 dentro del diseño', () => {
    renderizar({ ruta: '/no-existe', usuario: meAdministrador })

    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument()
  })

  it('una subruta inexistente también es 404', () => {
    renderizar({ ruta: '/ejemplo/no/existe', usuario: meAdministrador })

    expect(screen.getByRole('heading', { name: 'Página no encontrada' })).toBeInTheDocument()
  })

  it('«Volver al inicio» lleva a la pantalla de inicio', async () => {
    const { user } = renderizar({ ruta: '/no-existe', usuario: meAdministrador })

    await user.click(screen.getByRole('link', { name: 'Volver al inicio' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Inicio' })).toBeInTheDocument()
  })

  it('en pantallas pequeñas el menú se abre en un panel con los mismos enlaces', async () => {
    const { user } = renderizar({ ruta: '/', usuario: meAdministrador })

    await user.click(screen.getByRole('button', { name: 'Abrir el menú' }))

    const panel = await screen.findByRole('dialog')
    const menu = within(panel).getByRole('navigation', { name: 'Navegación principal' })
    expect(within(menu).getByRole('link', { name: 'Inicio' })).toBeInTheDocument()
  })
})

describe('router — acceso y guarda de sesión', () => {
  beforeEach(() => {
    window.localStorage.clear()
    // El Inicio enseña los bingos recientes.
    server.use(http.get('/api/eventos', () => HttpResponse.json({ items: [], page: 1, page_size: 3, total: 0 })))
  })

  it('sin sesión, / lleva a /login y no se ve el diseño ni «Sin sesión»', () => {
    renderizar({ ruta: '/', usuario: null })

    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/login')
    expect(screen.queryByRole('navigation', { name: 'Navegación principal' })).not.toBeInTheDocument()
    expect(screen.queryByText('Sin sesión')).not.toBeInTheDocument()
  })

  it('sin sesión, una ruta protegida (también el 404) lleva a /login recordando la ruta', () => {
    renderizar({ ruta: '/no-existe?x=1', usuario: null })

    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/login?volver=%2Fno-existe%3Fx%3D1')
  })

  it('mientras se comprueba la sesión («cargando») solo se ve el indicador: ni diseño ni formulario', () => {
    renderizar({ ruta: '/', estado: 'cargando' })

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
    expect(ubicacionActual()).toBe('/')
  })

  it('/login sin sesión es el formulario, fuera del diseño (sin barra superior ni menú)', () => {
    renderizar({ ruta: '/login', usuario: null })

    expect(screen.getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })

  it('/login con sesión redirige a / (o a «volver» si es una ruta interna segura)', () => {
    const primera = renderizar({ ruta: '/login', usuario: meAdministrador })
    expect(ubicacionActual()).toBe('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Inicio' })).toBeInTheDocument()
    primera.unmount()

    renderizar({ ruta: '/login?volver=%2Fno-existe%3Fx%3D1', usuario: meAdministrador })

    expect(ubicacionActual()).toBe('/no-existe?x=1')
    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument()
  })

  it('/login con sesión y un «volver» externo no sale de la aplicación', () => {
    renderizar({ ruta: '/login?volver=https%3A%2F%2Fsitio-ajeno.test%2F', usuario: meAdministrador })

    expect(ubicacionActual()).toBe('/')
  })
})
