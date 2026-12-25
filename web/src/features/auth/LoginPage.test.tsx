/**
 * Pantalla de acceso (`/login`) con el `AuthProvider` real contra MSW: estructura y accesibilidad, redirecciones
 * según la sesión, `?volver=` seguro, los errores del servidor (401, 422, 429, 503, 5xx, red), la validación del
 * cliente, el doble envío, el aviso de Bloq Mayús, el selector de tema y que la clave nunca se conserva ni se filtra.
 * Sin esperas por tiempo real: la cuenta atrás usa temporizadores simulados y las respuestas «lentas», una puerta.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { CLAVE_TEMA, establecerTema } from '@/lib/tema'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { meAdministrador } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { server } from '@/test/server'
import { crearPuerta, errorApi } from '@/test/soporte'
import { AuthProvider } from './AuthProvider'
import { LoginPage } from './LoginPage'
import { RequireAuth } from './RequireAuth'
import {
  CLAVE_PRUEBA,
  CORREO_PRUEBA,
  credencialesInvalidas,
  demasiadosIntentos,
  meConSesion,
  meSinSesion,
  servidorOcupado,
  vigilarConsola,
} from './soporte-pruebas'

vigilarConsola()

afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  sessionStorage.clear()
})

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------

function Aterrizaje() {
  const { pathname, search, hash } = useLocation()
  return <p>{`Aterrizaje: ${pathname}${search}${hash}`}</p>
}

/**
 * Rutas de prueba: `/login` real; `/privada` protegida con `RequireAuth` (el flujo natural); cualquier otra ruta es
 * el «aterrizaje» que se comprueba.
 */
function Rutas() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/privada"
        element={
          <RequireAuth>
            <Aterrizaje />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Aterrizaje />} />
    </Routes>
  )
}

/** Las mismas rutas dentro del `AuthProvider` real (contra MSW). */
function Aplicacion() {
  return (
    <AuthProvider>
      <Rutas />
    </AuthProvider>
  )
}

interface PeticionLogin {
  cuerpo: unknown
  cabecera: string | null
}

/** Manejador de `POST /api/auth/login` que registra lo que recibe. */
function loginRegistrado(respuesta: () => Response | Promise<Response>) {
  const peticiones: PeticionLogin[] = []
  const manejador = http.post('/api/auth/login', async ({ request }) => {
    peticiones.push({
      cuerpo: await request.json(),
      cabecera: request.headers.get('X-Requested-With'),
    })
    return respuesta()
  })
  return { peticiones, manejador }
}

/** Una URL de acceso que vuelve a `destino` (como la que arma `RequireAuth`). */
const conVolver = (destino: string) => `/login?volver=${encodeURIComponent(destino)}`

async function mostrarFormulario(ruta = '/login') {
  server.use(meSinSesion())
  const resultado = renderConAplicacion(<Aplicacion />, { ruta })
  await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })
  return resultado
}

const campoCorreo = () => screen.getByLabelText('Correo electrónico')
const campoClave = () => screen.getByLabelText('Contraseña')
const botonEntrar = () => screen.getByRole('button', { name: 'Entrar' })

async function escribir(user: UserEvent, correo: string, clave: string) {
  if (correo !== '') await user.type(campoCorreo(), correo)
  if (clave !== '') await user.type(campoClave(), clave)
}

async function entrar(user: UserEvent, correo = CORREO_PRUEBA, clave = CLAVE_PRUEBA) {
  await escribir(user, correo, clave)
  await user.click(botonEntrar())
}

// ---------------------------------------------------------------------------
// Estructura y accesibilidad
// ---------------------------------------------------------------------------

describe('LoginPage — estructura y accesibilidad', () => {
  it('tiene un h1 «Iniciar sesión», el nombre de la aplicación y el título del documento', async () => {
    await mostrarFormulario()

    const principal = screen.getByRole('main') // falla si hubiera más de uno
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(within(principal).getByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(within(principal).getByText(NOMBRE_APLICACION)).toBeInTheDocument()
    expect(document.title).toBe(`Iniciar sesión — ${NOMBRE_APLICACION}`)
  })

  it('al salir de la página se restaura el título del documento', async () => {
    document.title = 'Título anterior'
    const { unmount } = await mostrarFormulario()
    expect(document.title).toBe(`Iniciar sesión — ${NOMBRE_APLICACION}`)

    unmount()

    expect(document.title).toBe('Título anterior')
  })

  it('cada campo tiene su etiqueta asociada y el autocompletado correcto', async () => {
    await mostrarFormulario()

    expect(campoCorreo()).toHaveAttribute('type', 'email')
    expect(campoCorreo()).toHaveAttribute('inputmode', 'email')
    expect(campoCorreo()).toHaveAttribute('autocomplete', 'username')
    expect(campoClave()).toHaveAttribute('type', 'password')
    expect(campoClave()).toHaveAttribute('autocomplete', 'current-password')
  })

  it('los iconos de los campos son decorativos (aria-hidden) y no cambian el nombre accesible', async () => {
    await mostrarFormulario()

    for (const campo of [campoCorreo(), campoClave()]) {
      const iconos = campo.parentElement?.querySelectorAll('svg') ?? []
      expect(iconos.length).toBeGreaterThan(0)
      for (const icono of iconos) expect(icono).toHaveAttribute('aria-hidden', 'true')
    }
    expect(campoCorreo()).toHaveAccessibleName('Correo electrónico')
    expect(campoClave()).toHaveAccessibleName('Contraseña')
  })

  it('los controles tienen objetivo táctil de al menos 44 px (h-11 / zona ampliada)', async () => {
    await mostrarFormulario()

    expect(campoCorreo()).toHaveClass('h-11')
    expect(campoClave()).toHaveClass('h-11')
    expect(botonEntrar()).toHaveClass('h-11')
    // El «ojo» se ve de 36 px dentro del campo y su zona pulsable se amplía a 44 px (36 + 4 + 4).
    const ojo = screen.getByRole('button', { name: 'Mostrar contraseña' })
    expect(ojo).toHaveClass('size-9', 'after:absolute', 'after:-inset-1', 'focus-visible:ring-inset')
  })

  it('a 390 px no hay desbordamiento: gutter de 16 px y tarjeta con ancho máximo', async () => {
    await mostrarFormulario()

    expect(screen.getByRole('main')).toHaveClass('px-4')
    const tarjeta = screen.getByRole('heading', { level: 1 }).closest('.max-w-md')
    expect(tarjeta).toHaveClass('w-full', 'max-w-md')
  })

  it('las animaciones de entrada respetan prefers-reduced-motion (motion-reduce)', async () => {
    await mostrarFormulario()

    const tarjeta = screen.getByRole('heading', { level: 1 }).closest('.animate-in')
    expect(tarjeta).not.toBeNull()
    expect(tarjeta).toHaveClass('motion-reduce:animate-none')
  })

  it('el botón de mostrar la contraseña es accesible, alterna el tipo y no envía el formulario', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()
    const alternar = screen.getByRole('button', { name: 'Mostrar contraseña' })
    expect(alternar).toHaveAttribute('aria-pressed', 'false')
    expect(alternar).toHaveAttribute('type', 'button')

    await user.click(alternar)

    expect(alternar).toHaveAttribute('aria-pressed', 'true')
    expect(campoClave()).toHaveAttribute('type', 'text')
    expect(alternar).toHaveFocus()

    await user.click(alternar)

    expect(alternar).toHaveAttribute('aria-pressed', 'false')
    expect(campoClave()).toHaveAttribute('type', 'password')
    expect(peticiones).toHaveLength(0)
  })

  it('no ofrece registro, «olvidé mi contraseña» ni «recordarme» (no están en el contrato)', async () => {
    await mostrarFormulario()

    expect(screen.queryByText(/olvid|regístr|registr|recuérdame|recordarme/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('se puede usar solo con el teclado: Tab recorre los campos y Intro envía', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await user.tab()
    expect(campoCorreo()).toHaveFocus()
    await user.keyboard(CORREO_PRUEBA)
    await user.tab()
    expect(campoClave()).toHaveFocus()
    await user.keyboard(`${CLAVE_PRUEBA}{Enter}`)

    await screen.findByText('Correo o contraseña incorrectos.')
    expect(peticiones).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// Según el estado de la sesión
// ---------------------------------------------------------------------------

describe('LoginPage — según el estado de la sesión', () => {
  it('«cargando»: muestra el indicador y NO el formulario', () => {
    renderConAplicacion(<LoginPage />, { estado: 'cargando' })

    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
  })

  it('«autenticado»: redirige a / sin mostrar el formulario', () => {
    renderConAplicacion(<Rutas />, { ruta: '/login', usuario: meAdministrador })

    expect(screen.getByText('Aterrizaje: /')).toBeInTheDocument()
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument()
  })

  it('«autenticado» con ?volver=: va a esa ruta segura, con su consulta', () => {
    renderConAplicacion(<Rutas />, { ruta: conVolver('/ejemplo?q=ana&page=2'), usuario: meAdministrador })

    expect(screen.getByText('Aterrizaje: /ejemplo?q=ana&page=2')).toBeInTheDocument()
  })

  it('con una sesión que se descubre al arrancar (me → 200) acaba en / sin pasar por el formulario', async () => {
    server.use(meConSesion(meAdministrador))
    renderConAplicacion(<Aplicacion />, { ruta: '/login' })

    // Mientras se comprueba la sesión no se ve el formulario ni un instante.
    expect(screen.getByRole('status')).toHaveTextContent('Cargando…')
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument()
    expect(await screen.findByText('Aterrizaje: /')).toBeInTheDocument()
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument()
  })

  it('si la comprobación inicial falla por red, muestra el formulario (no se queda cargando)', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.error()))
    renderConAplicacion(<Aplicacion />, { ruta: '/login' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: /cargando/i })).not.toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
// Inicio de sesión correcto y ruta de vuelta
// ---------------------------------------------------------------------------

describe('LoginPage — inicio de sesión correcto', () => {
  it('envía exactamente { correo, clave } con la cabecera CSRF y navega a /', async () => {
    const { peticiones, manejador } = loginRegistrado(() => HttpResponse.json({ usuario: meAdministrador }))
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByText('Aterrizaje: /')).toBeInTheDocument()
    expect(peticiones).toHaveLength(1)
    expect(peticiones[0]?.cuerpo).toStrictEqual({ correo: CORREO_PRUEBA, clave: CLAVE_PRUEBA })
    expect(peticiones[0]?.cabecera).toBe('bingo-web')
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument()
  })

  it('recorta los espacios del correo pero no toca la clave', async () => {
    const { peticiones, manejador } = loginRegistrado(() => HttpResponse.json({ usuario: meAdministrador }))
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await entrar(user, `  ${CORREO_PRUEBA}  `, ' clave con espacios ')

    await screen.findByText('Aterrizaje: /')
    expect(peticiones[0]?.cuerpo).toStrictEqual({ correo: CORREO_PRUEBA, clave: ' clave con espacios ' })
  })

  it('vuelve a la ruta de origen (?volver=) cuando es segura, con su consulta', async () => {
    const { manejador } = loginRegistrado(() => HttpResponse.json({ usuario: meAdministrador }))
    server.use(manejador)
    const { user } = await mostrarFormulario(conVolver('/ejemplo?q=ana&page=2'))

    await entrar(user)

    expect(await screen.findByText('Aterrizaje: /ejemplo?q=ana&page=2')).toBeInTheDocument()
  })

  it('flujo natural: una ruta protegida → /login?volver= → vuelve a la ruta protegida', async () => {
    const { manejador } = loginRegistrado(() => HttpResponse.json({ usuario: meAdministrador }))
    server.use(manejador)
    const { user } = await mostrarFormulario('/privada?x=1')

    await entrar(user)

    expect(await screen.findByText('Aterrizaje: /privada?x=1')).toBeInTheDocument()
  })

  it.each([
    ['protocolo relativo', '//sitio-ajeno.test'],
    ['protocolo relativo con ruta', '//sitio-ajeno.test/inicio'],
    ['barra y barra invertida', '/\\sitio-ajeno.test'],
    ['https', 'https://sitio-ajeno.test/inicio'],
    ['http', 'http://sitio-ajeno.test'],
    ['javascript', 'javascript:alert(1)'],
    ['data', 'data:text/html,hola'],
    ['sin barra inicial', 'sitio-ajeno.test'],
    ['tabulador entre barras', '/\t/sitio-ajeno.test'],
    ['punto y doble barra', '/.//sitio-ajeno.test'],
    ['la propia pantalla de acceso', '/login'],
    ['vacío', ''],
  ])('un «volver» malicioso o inválido (%s) se ignora y va a /', async (_caso, volver) => {
    const { manejador } = loginRegistrado(() => HttpResponse.json({ usuario: meAdministrador }))
    server.use(manejador)
    const { user } = await mostrarFormulario(conVolver(volver))

    await entrar(user)

    expect(await screen.findByText('Aterrizaje: /')).toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
// Errores del servidor
// ---------------------------------------------------------------------------

describe('LoginPage — errores del servidor', () => {
  it('401: muestra EXACTAMENTE el mensaje del servidor, devuelve el foco a la clave y la vacía', async () => {
    server.use(http.post('/api/auth/login', () => credencialesInvalidas()))
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent(/^Correo o contraseña incorrectos\.$/)
    await waitFor(() => expect(campoClave()).toHaveFocus())
    expect(campoClave()).toHaveValue('')
    expect(campoCorreo()).toHaveValue(CORREO_PRUEBA)
    // El error no es de un campo concreto (mensaje único, no se distingue la causa).
    expect(campoCorreo()).not.toHaveAttribute('aria-invalid', 'true')
    expect(campoClave()).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(botonEntrar()).toBeEnabled()
  })

  it('401: usa el mensaje que mande el servidor, no uno propio', async () => {
    server.use(
      http.post('/api/auth/login', () => errorApi(401, 'credenciales_invalidas', 'Texto distinto del servidor.')),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Texto distinto del servidor.')
  })

  it('401: el aviso se retira al volver a enviar y se puede entrar al siguiente intento', async () => {
    let intento = 0
    server.use(
      http.post('/api/auth/login', () => {
        intento += 1
        return intento === 1 ? credencialesInvalidas() : HttpResponse.json({ usuario: meAdministrador })
      }),
    )
    const { user } = await mostrarFormulario()
    await entrar(user)
    await screen.findByRole('alert')

    await escribir(user, '', CLAVE_PRUEBA)
    await user.click(botonEntrar())

    expect(await screen.findByText('Aterrizaje: /')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('422: lleva «campos» a los campos del formulario, con foco y accesibilidad', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        errorApi(422, 'validacion', 'Hay datos que corregir.', {
          correo: 'Máximo 100 caracteres.',
          clave: 'Máximo 72 bytes.',
        }),
      ),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    await waitFor(() => expect(campoCorreo()).toHaveAccessibleDescription('Máximo 100 caracteres.'))
    expect(campoCorreo()).toHaveAttribute('aria-invalid', 'true')
    expect(campoClave()).toHaveAttribute('aria-invalid', 'true')
    expect(campoClave()).toHaveAccessibleDescription('Máximo 72 bytes.')
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([
      'Máximo 100 caracteres.',
      'Máximo 72 bytes.',
    ])
    expect(campoCorreo()).toHaveFocus()
  })

  it('422 con un solo campo: el foco va a ese campo', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        errorApi(422, 'validacion', 'Hay datos que corregir.', { clave: 'Máximo 72 bytes.' }),
      ),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    await waitFor(() => expect(campoClave()).toHaveFocus())
    expect(campoCorreo()).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('422 con campos que el formulario no tiene: cae al aviso general con el mensaje', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        errorApi(422, 'validacion', 'Hay datos que corregir.', { otro_campo: 'No aplica.' }),
      ),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Hay datos que corregir.')
  })

  it('un error de red muestra el aviso de conexión y vacía la clave (el correo se conserva)', async () => {
    server.use(http.post('/api/auth/login', () => HttpResponse.error()))
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
    )
    expect(campoCorreo()).toHaveValue(CORREO_PRUEBA)
    expect(campoClave()).toHaveValue('')
    expect(botonEntrar()).toBeEnabled()
  })

  it('un 4xx (no 5xx) sigue mostrando el mensaje en español que manda el servidor', async () => {
    server.use(
      http.post('/api/auth/login', () => errorApi(400, 'solicitud_invalida', 'La solicitud no es válida.')),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('La solicitud no es válida.')
  })

  it('un 200 con otra forma (respuesta inválida) muestra el mensaje genérico y no entra', async () => {
    server.use(http.post('/api/auth/login', () => HttpResponse.json({ usuario: null })))
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No se pudo completar la operación. Inténtalo de nuevo.')
    expect(screen.queryByText(/Aterrizaje/)).not.toBeInTheDocument()
  })

  it('un error inesperado que no es de la API muestra un mensaje genérico, nunca el detalle', async () => {
    const login = vi.fn(() => Promise.reject(new TypeError('Cannot read properties of undefined')))
    const { user } = renderConAplicacion(<LoginPage />, { auth: { login } })

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No se pudo completar la operación. Inténtalo de nuevo.')
    expect(aviso).not.toHaveTextContent(/undefined|TypeError/)
  })
})

describe('LoginPage — un 5xx nunca enseña el mensaje del servidor', () => {
  const DETALLE = 'panic: runtime error en handler.go:142 (sql: Error 1045 en 10.0.0.5:3306)'

  it.each([500, 502, 504, 599])('un %s con detalles técnicos muestra un texto fijo', async (status) => {
    server.use(http.post('/api/auth/login', () => errorApi(status, 'error_interno', DETALLE)))
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('El servidor tuvo un problema. Inténtalo de nuevo más tarde.')
    expect(aviso).not.toHaveTextContent(/panic|sql|handler\.go|10\.0\.0\.5|1045/i)
    expect(document.body.textContent).not.toContain('10.0.0.5')
  })

  it('una respuesta que no es del formato del contrato (HTML de un proxy) no filtra detalles', async () => {
    server.use(
      http.post('/api/auth/login', () => new HttpResponse('<html>502 Bad Gateway nginx/1.2.3</html>', { status: 502 })),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('El servidor tuvo un problema. Inténtalo de nuevo más tarde.')
    expect(aviso).not.toHaveTextContent(/nginx|html|502/i)
  })
})

describe('LoginPage — 503 servidor_ocupado', () => {
  const OCUPADO = 'El servidor está atendiendo muchas solicitudes. Espera unos segundos e inténtalo de nuevo.'
  const GENERICO = 'El servidor tuvo un problema. Inténtalo de nuevo más tarde.'

  it('muestra un aviso propio sin detalles técnicos, con el foco en el aviso y el botón habilitado', async () => {
    server.use(http.post('/api/auth/login', () => servidorOcupado()))
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent(OCUPADO)
    expect(aviso).not.toHaveTextContent(GENERICO)
    expect(document.body.textContent).not.toMatch(/bcrypt|worker|10\.0\.0\.5|8081|64\/64/i)
    await waitFor(() => expect(aviso).toHaveFocus())
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(botonEntrar()).toBeEnabled()
    expect(campoCorreo()).toHaveValue(CORREO_PRUEBA)
  })

  it('el código servidor_ocupado con un status distinto de 503 no cuenta como tal', async () => {
    server.use(http.post('/api/auth/login', () => errorApi(500, 'servidor_ocupado', 'Detalle técnico interno.')))
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent(GENERICO)
    expect(aviso).not.toHaveTextContent(/Detalle técnico/)
  })
})

// ---------------------------------------------------------------------------
// 429: espera con cuenta atrás
// ---------------------------------------------------------------------------

describe('LoginPage — 429 demasiados intentos', () => {
  it('avisa de la espera, bloquea el botón con cuenta atrás y no deja enviar hasta que pase', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const { peticiones, manejador } = loginRegistrado(() => demasiadosIntentos(3))
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('Demasiados intentos fallidos. Vuelve a intentarlo en 3 segundos.')
    expect(screen.getByRole('timer')).toHaveTextContent('0:03')
    expect(botonEntrar()).toBeDisabled()
    // El foco va al aviso (el botón está deshabilitado) y la clave no se queda en el DOM durante la espera.
    await waitFor(() => expect(aviso).toHaveFocus())
    expect(campoClave()).toHaveValue('')
    expect(campoCorreo()).toHaveValue(CORREO_PRUEBA)

    // Con el botón bloqueado, Intro tampoco envía (aunque haya clave escrita).
    await user.type(campoClave(), `${CLAVE_PRUEBA}{Enter}`)
    expect(peticiones).toHaveLength(1)

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByRole('timer')).toHaveTextContent('0:02')
    expect(botonEntrar()).toBeDisabled()
    // El aviso con el tiempo se anunció una vez; la cuenta atrás no cambia el aviso.
    expect(screen.getByRole('alert')).toHaveTextContent('Vuelve a intentarlo en 3 segundos.')

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(botonEntrar()).toBeEnabled()
    // El aviso de bloqueo deja de ser cierto y se retira; un aviso cortés lo anuncia.
    expect(screen.queryByText(/Demasiados intentos/)).not.toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.getByText('Ya puedes intentarlo de nuevo.')).toHaveAttribute('role', 'status')
  })

  it('la barra de la cuenta atrás se vacía con el tiempo', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    server.use(http.post('/api/auth/login', () => demasiadosIntentos(4)))
    const { user } = await mostrarFormulario()

    await entrar(user)
    await screen.findByRole('timer')

    const barra = screen.getByRole('timer').closest('div.rounded-lg')?.querySelector('[style]')
    expect(barra).toHaveStyle({ width: '100%' })
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(barra).toHaveStyle({ width: '50%' })
  })

  it('la espera se muestra en minutos cuando pasa de 60 segundos', async () => {
    server.use(http.post('/api/auth/login', () => demasiadosIntentos(125)))
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Vuelve a intentarlo en 2 minutos y 5 segundos.')
    expect(screen.getByRole('timer')).toHaveTextContent('2:05')
    expect(botonEntrar()).toBeDisabled()
  })

  it.each([
    ['mil millones de segundos (31 años)', 1e9],
    ['1e308', 1e308],
    ['un día', 86_400],
  ])('respeta el tope de 1 hora: %s se queda en 1 hora', async (_caso, segundos) => {
    server.use(http.post('/api/auth/login', () => demasiadosIntentos(segundos)))
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Vuelve a intentarlo en 1 hora.')
    expect(screen.getByRole('timer')).toHaveTextContent('60:00')
  })

  it('sin «reintentar_en_segundos»: muestra el mensaje del servidor y no inventa una espera', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        errorApi(429, 'demasiados_intentos', 'Demasiados intentos. Inténtalo más tarde.'),
      ),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('Demasiados intentos. Inténtalo más tarde.')
    await waitFor(() => expect(aviso).toHaveFocus())
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(campoClave()).toHaveValue('')
    expect(botonEntrar()).toBeEnabled()
  })

  it('el 429 del proxy (mismo formato, 5 s) usa el aviso de espera de siempre', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        errorApi(429, 'demasiados_intentos', 'Demasiadas peticiones en poco tiempo.', undefined, {
          reintentar_en_segundos: 5,
        }),
      ),
    )
    const { user } = await mostrarFormulario()

    await entrar(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Vuelve a intentarlo en 5 segundos.')
    expect(screen.getByRole('timer')).toHaveTextContent('0:05')
  })
})

// ---------------------------------------------------------------------------
// La clave nunca se conserva tras enviar
// ---------------------------------------------------------------------------

describe('LoginPage — la clave no se conserva tras enviar', () => {
  it.each([
    ['un 401', () => credencialesInvalidas()],
    ['un 429', () => demasiadosIntentos(90)],
    ['un 503', () => servidorOcupado()],
    ['un 500', () => errorApi(500, 'error_interno', 'Error interno.')],
    ['un 400', () => errorApi(400, 'solicitud_invalida', 'La solicitud no es válida.')],
    ['un error de red', () => HttpResponse.error()],
    ['un 422 sin campos del formulario', () => errorApi(422, 'validacion', 'Hay datos que corregir.', { otro: 'x' })],
  ])('tras %s el campo queda vacío, también en el DOM, y el correo se conserva', async (_caso, respuesta) => {
    server.use(http.post('/api/auth/login', () => respuesta()))
    const { user } = await mostrarFormulario()

    await entrar(user)

    await screen.findByRole('alert')
    expect(campoClave()).toHaveValue('')
    expect(campoCorreo()).toHaveValue(CORREO_PRUEBA)
    expect(document.documentElement.outerHTML).not.toContain(CLAVE_PRUEBA)
  })

  it('con un aviso sin campo al que volver, el foco va al aviso y no a <body>', async () => {
    server.use(http.post('/api/auth/login', () => errorApi(500, 'error_interno', 'Error interno.')))
    const { user } = await mostrarFormulario()
    await entrar(user)

    const aviso = await screen.findByRole('alert')

    await waitFor(() => expect(aviso).toHaveFocus())
    expect(document.body).not.toHaveFocus()
    // El aviso con foco no entra en el orden de Tab (tabindex -1): Tab sale hacia el siguiente control.
    expect(aviso).toHaveAttribute('tabindex', '-1')
    await user.tab()
    expect(campoCorreo()).toHaveFocus()
  })

  it('no aparece como texto en el DOM, ni en el almacenamiento, ni en la URL (acierte o falle)', async () => {
    server.use(http.post('/api/auth/login', () => credencialesInvalidas()))
    const { user } = await mostrarFormulario()
    await escribir(user, CORREO_PRUEBA, CLAVE_PRUEBA)
    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))

    expect(campoClave()).toHaveAttribute('type', 'text') // visible a petición, en el campo
    expect(document.body.textContent).not.toContain(CLAVE_PRUEBA)

    await user.click(botonEntrar())
    await screen.findByRole('alert')

    expect(document.body.textContent).not.toContain(CLAVE_PRUEBA)
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(window.location.href).not.toContain(CLAVE_PRUEBA)
  })

  it('tras un login correcto tampoco queda en el almacenamiento', async () => {
    const { manejador } = loginRegistrado(() => HttpResponse.json({ usuario: meAdministrador }))
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await entrar(user)
    await screen.findByText('Aterrizaje: /')

    expect(document.body.textContent).not.toContain(CLAVE_PRUEBA)
    expect(JSON.stringify({ ...localStorage })).not.toContain(CLAVE_PRUEBA)
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(CLAVE_PRUEBA)
  })

  it('un ApiError no deja la clave en el mensaje que se muestra', async () => {
    const login = vi.fn(() =>
      Promise.reject(new ApiError(401, 'credenciales_invalidas', 'Correo o contraseña incorrectos.')),
    )
    const { user } = renderConAplicacion(<LoginPage />, { auth: { login } })

    await entrar(user)

    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).not.toContain(CLAVE_PRUEBA)
    expect(login).toHaveBeenCalledWith(CORREO_PRUEBA, CLAVE_PRUEBA)
  })
})

// ---------------------------------------------------------------------------
// Validación del cliente
// ---------------------------------------------------------------------------

describe('LoginPage — validación del cliente', () => {
  it('con los campos vacíos no llama al servidor, anuncia los errores y enfoca el primero', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await user.click(botonEntrar())

    const alertas = await screen.findAllByRole('alert')
    expect(alertas.map((a) => a.textContent)).toEqual(['Escribe tu correo electrónico.', 'Escribe tu contraseña.'])
    expect(campoCorreo()).toHaveAttribute('aria-invalid', 'true')
    expect(campoCorreo()).toHaveAccessibleDescription('Escribe tu correo electrónico.')
    expect(campoClave()).toHaveAttribute('aria-invalid', 'true')
    expect(campoClave()).toHaveAccessibleDescription('Escribe tu contraseña.')
    expect(campoCorreo()).toHaveFocus()
    expect(peticiones).toHaveLength(0)
  })

  it('si solo falta la clave, el foco va a la clave', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await entrar(user, CORREO_PRUEBA, '')

    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe tu contraseña.')
    expect(campoClave()).toHaveFocus()
    expect(peticiones).toHaveLength(0)
  })

  it('un correo de solo espacios cuenta como vacío', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await entrar(user, '    ', CLAVE_PRUEBA)

    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe tu correo electrónico.')
    expect(peticiones).toHaveLength(0)
  })

  it.each(['admin@servidor', 'josé@ejemplo.test', 'Ana@Ejemplo.TEST', 'usuario sin arroba'])(
    'el correo %j NO se filtra en el cliente: se envía y decide el servidor',
    async (correo) => {
      const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
      server.use(manejador)
      const { user } = await mostrarFormulario()

      await entrar(user, correo, CLAVE_PRUEBA)

      expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeInTheDocument()
      expect(peticiones).toHaveLength(1)
      expect(peticiones[0]?.cuerpo).toStrictEqual({ correo, clave: CLAVE_PRUEBA })
      expect(campoCorreo()).not.toHaveAttribute('aria-invalid', 'true')
    },
  )

  it('el formulario no usa la validación nativa del navegador (noValidate)', async () => {
    await mostrarFormulario()

    expect(screen.getByRole('main').querySelector('form')).toHaveAttribute('novalidate')
  })

  async function pegarCorreo(user: UserEvent, texto: string) {
    await user.click(campoCorreo())
    await user.paste(texto)
    await user.type(campoClave(), CLAVE_PRUEBA)
    await user.click(botonEntrar())
  }

  it('un correo de más de 100 caracteres no se envía y se explica', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await pegarCorreo(user, `${'a'.repeat(88)}@ejemplo.test`) // 101

    expect(await screen.findByRole('alert')).toHaveTextContent('El correo es demasiado largo (máximo 100 caracteres).')
    expect(campoCorreo()).toHaveAttribute('aria-invalid', 'true')
    expect(campoCorreo()).toHaveFocus()
    expect(peticiones).toHaveLength(0)
  })

  it('un correo de exactamente 100 caracteres sí se envía', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await pegarCorreo(user, `${'a'.repeat(87)}@ejemplo.test`) // 100

    await screen.findByText('Correo o contraseña incorrectos.')
    expect(peticiones).toHaveLength(1)
  })

  it('los caracteres se cuentan como los cuenta el servidor (por carácter, no por unidad UTF-16)', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()

    await pegarCorreo(user, '😀'.repeat(100)) // 100 caracteres, 200 unidades UTF-16

    await screen.findByText('Correo o contraseña incorrectos.')
    expect(peticiones).toHaveLength(1)
  })

  it('al corregir un campo con error, su mensaje desaparece', async () => {
    const { user } = await mostrarFormulario()
    await user.click(botonEntrar())
    await screen.findAllByRole('alert')

    await user.type(campoCorreo(), CORREO_PRUEBA)

    await waitFor(() => expect(campoCorreo()).not.toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// Envío
// ---------------------------------------------------------------------------

describe('LoginPage — envío', () => {
  it('mientras envía el botón dice «Entrando…» y está deshabilitado; no hay doble envío', async () => {
    const puerta = crearPuerta()
    const { peticiones, manejador } = loginRegistrado(async () => {
      await puerta.cerrada
      return credencialesInvalidas()
    })
    server.use(manejador)
    const { user } = await mostrarFormulario()
    await escribir(user, CORREO_PRUEBA, CLAVE_PRUEBA)

    await user.dblClick(botonEntrar())

    const boton = await screen.findByRole('button', { name: 'Entrando…' })
    expect(boton).toBeDisabled()
    // «Entrando…» es el único indicador de progreso: conserva el contraste (`disabled:opacity-90`, no 50 %).
    expect(boton).toHaveClass('disabled:opacity-90')
    expect(boton.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('main').querySelector('form')).toHaveAttribute('aria-busy', 'true')
    // Intro mientras se envía tampoco duplica la petición.
    await user.type(campoCorreo(), '{Enter}')
    puerta.abrir()
    await screen.findByRole('alert')
    expect(peticiones).toHaveLength(1)
    expect(botonEntrar()).toBeEnabled()
  })
})

// ---------------------------------------------------------------------------
// Bloq Mayús
// ---------------------------------------------------------------------------

describe('LoginPage — aviso de Bloq Mayús', () => {
  const TEXTO = 'Bloq Mayús activado'

  it('no hay aviso visible al principio, pero el espacio de anuncios (role=status) ya existe', async () => {
    await mostrarFormulario()

    expect(screen.queryByText(TEXTO)).not.toBeInTheDocument()
    const avisos = screen.getAllByRole('status')
    expect(avisos.length).toBeGreaterThan(0)
    for (const aviso of avisos) expect(aviso).toBeEmptyDOMElement()
  })

  it('aparece al teclear la clave con Bloq Mayús activo, se anuncia (role=status) y no muestra la clave', async () => {
    await mostrarFormulario()

    fireEvent.keyDown(campoClave(), { key: 'A', modifierCapsLock: true })

    const aviso = await screen.findByText(TEXTO)
    expect(aviso).toHaveAttribute('role', 'status')
    expect(aviso).not.toHaveClass('sr-only')
    expect(aviso.textContent).not.toContain(CLAVE_PRUEBA)
  })

  it('desaparece al soltar la tecla cuando Bloq Mayús ya no está activo', async () => {
    await mostrarFormulario()
    fireEvent.keyDown(campoClave(), { key: 'A', modifierCapsLock: true })
    await screen.findByText(TEXTO)

    fireEvent.keyUp(campoClave(), { key: 'CapsLock', modifierCapsLock: false })

    await waitFor(() => expect(screen.queryByText(TEXTO)).not.toBeInTheDocument())
  })

  it('sigue visible mientras se sueltan teclas con Bloq Mayús activo', async () => {
    await mostrarFormulario()
    fireEvent.keyDown(campoClave(), { key: 'A', modifierCapsLock: true })

    fireEvent.keyUp(campoClave(), { key: 'A', modifierCapsLock: true })

    expect(screen.getByText(TEXTO)).toBeInTheDocument()
  })

  it('no aparece al teclear con normalidad', async () => {
    const { user } = await mostrarFormulario()

    await user.type(campoClave(), 'abc')

    expect(screen.queryByText(TEXTO)).not.toBeInTheDocument()
  })

  it('se retira al salir del campo', async () => {
    const { user } = await mostrarFormulario()
    await user.click(campoClave())
    fireEvent.keyDown(campoClave(), { key: 'A', modifierCapsLock: true })
    await screen.findByText(TEXTO)

    await user.tab()

    await waitFor(() => expect(screen.queryByText(TEXTO)).not.toBeInTheDocument())
  })

  it('el campo del correo no muestra el aviso', async () => {
    await mostrarFormulario()

    fireEvent.keyDown(campoCorreo(), { key: 'A', modifierCapsLock: true })

    expect(screen.queryByText(TEXTO)).not.toBeInTheDocument()
  })
})

// ---------------------------------------------------------------------------
// Selector de tema y colores
// ---------------------------------------------------------------------------

describe('LoginPage — selector de tema', () => {
  function restablecerTema() {
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
    act(() => establecerTema('claro'))
    window.localStorage.clear()
  }
  beforeEach(restablecerTema)
  afterEach(restablecerTema)

  const grupoTema = () => screen.getByRole('group', { name: 'Tema de la interfaz' })

  it('está en la pantalla con su nombre de grupo y sus tres opciones, fuera del formulario', async () => {
    await mostrarFormulario()

    const botones = within(grupoTema()).getAllByRole('button')
    expect(botones.map((b) => b.textContent)).toEqual(['Claro', 'Oscuro', 'Sistema'])
    expect(grupoTema()).toHaveClass('absolute', 'top-4', 'right-4', 'w-72')
    // `main` reserva espacio arriba (pt-20) para que el selector no tape la tarjeta.
    expect(screen.getByRole('main')).toHaveClass('pt-20')
    expect(screen.getByRole('main')).not.toContainElement(grupoTema())
  })

  it('va después del formulario en el DOM: el orden de Tab acaba en Entrar → Claro → Oscuro → Sistema', async () => {
    const { user } = await mostrarFormulario()

    const recorrido: (string | null)[] = []
    for (let i = 0; i < 7; i++) {
      await user.tab()
      recorrido.push(document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? null)
    }

    // correo (sin texto) → clave (sin texto) → ojo → Entrar → Claro → Oscuro → Sistema
    expect(recorrido).toEqual(['', '', 'Mostrar contraseña', 'Entrar', 'Claro', 'Oscuro', 'Sistema'])
  })

  it('elegir «Oscuro» pone la clase dark en <html>, lo recuerda y no envía ni borra lo escrito', async () => {
    const { peticiones, manejador } = loginRegistrado(() => credencialesInvalidas())
    server.use(manejador)
    const { user } = await mostrarFormulario()
    await escribir(user, CORREO_PRUEBA, CLAVE_PRUEBA)

    await user.click(within(grupoTema()).getByRole('button', { name: 'Oscuro' }))

    expect(document.documentElement).toHaveClass('dark')
    expect(window.localStorage.getItem(CLAVE_TEMA)).toBe('oscuro')
    expect(within(grupoTema()).getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'true')
    expect(peticiones).toHaveLength(0)
    expect(campoCorreo()).toHaveValue(CORREO_PRUEBA)
    expect(campoClave()).toHaveValue(CLAVE_PRUEBA)
  })

  it('la pantalla solo usa colores del tema (tokens), sin colores fijos que rompan el modo oscuro', async () => {
    server.use(http.post('/api/auth/login', () => demasiadosIntentos(90)))
    const { user } = await mostrarFormulario()
    await entrar(user)
    await screen.findByRole('timer')

    const marcado = document.body.innerHTML
    const colores = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|pink|rose'
    const grises = 'slate|gray|zinc|neutral|stone'
    const prefijos = 'bg|text|border|ring|from|via|to|fill|stroke'
    const escalaFija = new RegExp(`\\b(?:${prefijos})-(?:${colores}|${grises})-\\d{2,3}\\b`)
    expect(marcado).not.toMatch(escalaFija)
    expect(marcado).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })
})
