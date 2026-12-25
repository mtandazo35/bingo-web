/**
 * Flujo de sesión de punta a punta con las piezas reales: `AuthProvider` + rutas de la aplicación (`AppRoutes`, con
 * `RequireAuth`, `LoginPage` y el menú de la persona de `AppLayout`), contra MSW. Solo se visitan `/` y rutas que no
 * existen (404 dentro del diseño), que no dependen de ningún módulo.
 */
import { act, screen, waitFor } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Link } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from '@/app/router'
import { ApiError, apiFetch } from '@/lib/api'
import { SondaUbicacion } from '@/test/componentes'
import { meAdministrador } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { server } from '@/test/server'
import { errorApi, ubicacionActual } from '@/test/soporte'
import { AuthProvider } from './AuthProvider'
import { olvidarCierreVoluntario } from './cierreVoluntario'
import { CLAVE_PRUEBA, CORREO_PRUEBA, noAutenticado, servidorConSesion, vigilarConsola } from './soporte-pruebas'

vigilarConsola()

beforeEach(() => {
  // El menú recuerda en `localStorage` su estado: cada prueba parte del menú recién abierto.
  localStorage.clear()
  // El Inicio enseña los bingos recientes.
  server.use(http.get('/api/eventos', () => HttpResponse.json({ items: [], page: 1, page_size: 3, total: 0 })))
})

afterEach(() => {
  olvidarCierreVoluntario()
})

function Aplicacion() {
  return (
    <AuthProvider>
      <AppRoutes />
      {/* Un enlace fuera de las rutas para poder cambiar de pantalla con la sesión ya abierta. */}
      <Link to="/no-existe?y=2">Ir a otra ruta</Link>
      <SondaUbicacion />
    </AuthProvider>
  )
}

/** Un servidor con `me`, `login` y `logout` que obedece a una sesión abierta o cerrada. */
function servidor({ abierta }: { abierta: boolean }) {
  const { estado, manejadores } = servidorConSesion(meAdministrador, { abierta })
  server.use(...manejadores)
  return estado
}

async function escribirCredencialesYEntrar(user: UserEvent) {
  await user.type(screen.getByLabelText('Correo electrónico'), CORREO_PRUEBA)
  await user.type(screen.getByLabelText('Contraseña'), CLAVE_PRUEBA)
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
}

async function cerrarSesionDesdeElMenu(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Cuenta de Ana Pérez' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }))
}

const tituloInicio = () => screen.findByRole('heading', { level: 1, name: 'Inicio' })
const tituloLogin = () => screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })

/** Provoca un 401 `no_autenticado` en una petición cualquiera, como si la sesión hubiera caducado. */
async function perderLaSesion() {
  server.use(http.get('/api/datos', () => noAutenticado()))
  await act(async () => {
    await expect(apiFetch('/api/datos')).rejects.toBeInstanceOf(ApiError)
  })
}

describe('flujo de sesión', () => {
  it('sin sesión, / lleva a /login; al entrar se llega al inicio', async () => {
    const estado = servidor({ abierta: false })
    const { user } = renderConAplicacion(<Aplicacion />, { ruta: '/' })

    await tituloLogin()
    expect(ubicacionActual()).toBe('/login')
    await escribirCredencialesYEntrar(user)

    expect(await tituloInicio()).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/')
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument()
    expect(estado.logins).toBe(1)
  })

  it('con una sesión abierta, / muestra el inicio sin pasar por el formulario', async () => {
    servidor({ abierta: true })
    renderConAplicacion(<Aplicacion />, { ruta: '/' })

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(await tituloInicio()).toBeInTheDocument()
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument()
    expect(screen.queryByText('Sin sesión')).not.toBeInTheDocument()
  })

  it('con sesión abierta, /login lleva al inicio', async () => {
    servidor({ abierta: true })
    renderConAplicacion(<Aplicacion />, { ruta: '/login' })

    expect(await tituloInicio()).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/')
  })

  it('una ruta protegida sin sesión recuerda la ruta y, al entrar, vuelve a ella (el 404)', async () => {
    servidor({ abierta: false })
    const { user } = renderConAplicacion(<Aplicacion />, { ruta: '/no-existe?x=1' })

    await tituloLogin()
    expect(ubicacionActual()).toBe('/login?volver=%2Fno-existe%3Fx%3D1')
    await escribirCredencialesYEntrar(user)

    expect(await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/no-existe?x=1')
    expect(screen.getByRole('navigation', { name: 'Navegación principal' })).toBeInTheDocument()
  })

  it('«Cerrar sesión» llama al servidor, vacía la caché y vuelve al formulario sin guardar la ruta', async () => {
    const estado = servidor({ abierta: true })
    const { user, queryClient } = renderConAplicacion(<Aplicacion />, { ruta: '/' })
    await tituloInicio()
    queryClient.setQueryData(['datos'], [{ id: 1 }])

    await cerrarSesionDesdeElMenu(user)

    expect(await tituloLogin()).toBeInTheDocument()
    expect(estado.logouts).toBe(1)
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
    expect(screen.queryByRole('heading', { name: 'Inicio' })).not.toBeInTheDocument()
    expect(ubicacionActual()).toBe('/login')
  })

  it('tras «Cerrar sesión» desde una ruta con búsqueda, la persona siguiente no hereda esa ruta', async () => {
    servidor({ abierta: true })
    const { user } = renderConAplicacion(<Aplicacion />, { ruta: '/no-existe?q=busqueda-de-la-persona-anterior' })
    await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' })

    await cerrarSesionDesdeElMenu(user)

    await tituloLogin()
    expect(ubicacionActual()).toBe('/login')
    await escribirCredencialesYEntrar(user)
    expect(await tituloInicio()).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/')
  })

  it('un 401 a mitad de sesión lleva al formulario CON la ruta, vacía la caché y, al entrar, vuelve', async () => {
    servidor({ abierta: true })
    const { user, queryClient } = renderConAplicacion(<Aplicacion />, { ruta: '/no-existe?x=1' })
    await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' })
    queryClient.setQueryData(['datos'], [{ id: 1 }])

    await perderLaSesion()

    await tituloLogin()
    await waitFor(() => expect(ubicacionActual()).toBe('/login?volver=%2Fno-existe%3Fx%3D1'))
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
    await escribirCredencialesYEntrar(user)
    expect(await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/no-existe?x=1')
  })

  it('después de un cierre voluntario, una sesión perdida más tarde vuelve a guardar la ruta', async () => {
    servidor({ abierta: true })
    const { user } = renderConAplicacion(<Aplicacion />, { ruta: '/' })
    await tituloInicio()
    await cerrarSesionDesdeElMenu(user)
    await tituloLogin()
    await escribirCredencialesYEntrar(user)
    await tituloInicio()
    await user.click(screen.getByRole('link', { name: 'Ir a otra ruta' }))
    await screen.findByRole('heading', { level: 1, name: 'Página no encontrada' })

    await perderLaSesion()

    await tituloLogin()
    await waitFor(() => expect(ubicacionActual()).toBe('/login?volver=%2Fno-existe%3Fy%3D2'))
  })

  it('un 403 sin permiso a mitad de sesión NO expulsa a nadie', async () => {
    servidor({ abierta: true })
    server.use(http.get('/api/datos', () => errorApi(403, 'sin_permiso', 'No tienes permiso.')))
    renderConAplicacion(<Aplicacion />, { ruta: '/' })
    await tituloInicio()

    await act(async () => {
      await expect(apiFetch('/api/datos')).rejects.toMatchObject({ codigo: 'sin_permiso' })
    })

    expect(screen.getByRole('heading', { level: 1, name: 'Inicio' })).toBeInTheDocument()
  })
})
