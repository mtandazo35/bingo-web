/**
 * `RequireAuth`: indicador mientras se comprueba la sesión, redirección a `/login?volver=<ruta>` sin sesión (salvo
 * tras un cierre voluntario) y paso libre con sesión, tanto envolviendo hijos como siendo ruta de diseño.
 */
import { screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { Route, Routes, useSearchParams } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { meAdministrador } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { hayCierreVoluntario, marcarCierreVoluntario, olvidarCierreVoluntario } from './cierreVoluntario'
import { RequireAuth } from './RequireAuth'
import { PARAMETRO_VOLVER } from './rutaSegura'
import { vigilarConsola } from './soporte-pruebas'

vigilarConsola()

afterEach(() => {
  olvidarCierreVoluntario()
})

function PaginaLogin() {
  const [parametros] = useSearchParams()
  return (
    <div>
      <h1>Pantalla de acceso</h1>
      <p data-testid="volver">{parametros.get(PARAMETRO_VOLVER) ?? 'sin-volver'}</p>
    </div>
  )
}

function ConHijos() {
  return (
    <Routes>
      <Route path="/login" element={<PaginaLogin />} />
      <Route
        path="/privada"
        element={
          <RequireAuth>
            <h1>Contenido privado (hijos)</h1>
          </RequireAuth>
        }
      />
    </Routes>
  )
}

function ConOutlet() {
  return (
    <Routes>
      <Route path="/login" element={<PaginaLogin />} />
      <Route element={<RequireAuth />}>
        <Route path="/privada" element={<h1>Contenido privado (outlet)</h1>} />
        <Route path="/otra" element={<h1>Otra privada (outlet)</h1>} />
        <Route path="/" element={<h1>Inicio privado (outlet)</h1>} />
      </Route>
    </Routes>
  )
}

describe.each([
  ['con children', ConHijos, 'Contenido privado (hijos)'],
  ['como ruta de diseño con <Outlet />', ConOutlet, 'Contenido privado (outlet)'],
])('RequireAuth %s', (_modo, Aplicacion, titulo) => {
  it('«cargando»: muestra un indicador accesible y no redirige ni enseña el contenido', () => {
    renderConAplicacion(<Aplicacion />, { ruta: '/privada', estado: 'cargando' })

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(screen.queryByRole('heading', { name: titulo })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Pantalla de acceso' })).not.toBeInTheDocument()
  })

  it('«anonimo»: redirige a /login guardando la ruta de origen en «volver»', () => {
    renderConAplicacion(<Aplicacion />, { ruta: '/privada' })

    expect(screen.getByRole('heading', { name: 'Pantalla de acceso' })).toBeInTheDocument()
    expect(screen.getByTestId('volver')).toHaveTextContent('/privada')
    expect(screen.queryByRole('heading', { name: titulo })).not.toBeInTheDocument()
  })

  it('«anonimo»: la ruta de origen incluye la consulta', () => {
    renderConAplicacion(<Aplicacion />, { ruta: '/privada?q=ana&page=2' })

    expect(screen.getByTestId('volver')).toHaveTextContent('/privada?q=ana&page=2')
  })

  it('«autenticado»: muestra el contenido', () => {
    renderConAplicacion(<Aplicacion />, { ruta: '/privada', usuario: meAdministrador })

    expect(screen.getByRole('heading', { name: titulo })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Pantalla de acceso' })).not.toBeInTheDocument()
  })
})

describe('RequireAuth con <Outlet />', () => {
  it('protege todas las rutas hijas y recuerda cuál se pidió', () => {
    renderConAplicacion(<ConOutlet />, { ruta: '/otra?x=1' })

    expect(screen.getByTestId('volver')).toHaveTextContent('/otra?x=1')
  })

  it('con sesión deja pasar a cualquier hija', () => {
    renderConAplicacion(<ConOutlet />, { ruta: '/otra', usuario: meAdministrador })

    expect(screen.getByRole('heading', { name: 'Otra privada (outlet)' })).toBeInTheDocument()
  })

  it('desde el inicio va a /login a secas: no hay nada que recordar', () => {
    renderConAplicacion(<ConOutlet />, { ruta: '/' })

    expect(screen.getByRole('heading', { name: 'Pantalla de acceso' })).toBeInTheDocument()
    expect(screen.getByTestId('volver')).toHaveTextContent('sin-volver')
  })

  it('la ruta de origen viaja codificada: una consulta con «&» no se trocea', () => {
    renderConAplicacion(<ConOutlet />, { ruta: '/otra?a=1&b=2#no-viaja' })

    expect(screen.getByTestId('volver')).toHaveTextContent('/otra?a=1&b=2')
  })
})

describe('RequireAuth tras un cierre de sesión voluntario', () => {
  it('redirige a /login SIN guardar la ruta de origen', () => {
    marcarCierreVoluntario()

    renderConAplicacion(<ConHijos />, { ruta: '/privada?q=busqueda-de-otra-persona' })

    expect(screen.getByRole('heading', { name: 'Pantalla de acceso' })).toBeInTheDocument()
    expect(screen.getByTestId('volver')).toHaveTextContent('sin-volver')
  })

  it('la marca se apaga una vez hecha la redirección: la siguiente sí guarda «volver»', () => {
    marcarCierreVoluntario()
    const primera = renderConAplicacion(<ConHijos />, { ruta: '/privada' })
    expect(hayCierreVoluntario()).toBe(false)
    primera.unmount()

    renderConAplicacion(<ConHijos />, { ruta: '/privada?q=ahora-si' })

    expect(screen.getByTestId('volver')).toHaveTextContent('/privada?q=ahora-si')
  })

  it('es estable en StrictMode (el renderizado doble no la consume antes de redirigir)', () => {
    marcarCierreVoluntario()

    renderConAplicacion(
      <StrictMode>
        <ConHijos />
      </StrictMode>,
      { ruta: '/privada?q=x' },
    )

    expect(screen.getByTestId('volver')).toHaveTextContent('sin-volver')
  })

  it('con la sesión «cargando» no toca la marca', () => {
    marcarCierreVoluntario()

    renderConAplicacion(<ConHijos />, { ruta: '/privada', estado: 'cargando' })

    expect(hayCierreVoluntario()).toBe(true)
  })
})
