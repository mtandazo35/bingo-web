/**
 * `AuthProvider` real contra MSW: comprobación inicial (`GET /api/auth/me`), `login`, `logout`, `refrescar`, el 401
 * a mitad de sesión, la marca de cierre voluntario y el descarte de respuestas viejas. Se prueba con `renderHook`
 * y el hook `useAuth`; las pantallas se prueban en `LoginPage.test.tsx`, `RequireAuth.test.tsx` y `flujo.test.tsx`.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { StrictMode, type ReactNode } from 'react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch, setManejadorNoAutenticado } from '@/lib/api'
import { crearMe, meAdministrador, meOperador } from '@/test/fixtures'
import { server } from '@/test/server'
import { crearPuerta, errorApi } from '@/test/soporte'
import { AuthProvider } from './AuthProvider'
import { hayCierreVoluntario, olvidarCierreVoluntario } from './cierreVoluntario'
import { useAuth } from './contract'
import {
  CLAVE_PRUEBA,
  CORREO_PRUEBA,
  credencialesInvalidas,
  loginCorrecto,
  logoutCorrecto,
  meConSesion,
  meSinSesion,
  noAutenticado,
  vigilarConsola,
} from './soporte-pruebas'

vigilarConsola()

afterEach(() => {
  olvidarCierreVoluntario()
  setManejadorNoAutenticado(null)
  localStorage.clear()
  sessionStorage.clear()
})

function montar({ estricto = false }: { estricto?: boolean } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  function Envoltorio({ children }: { children: ReactNode }) {
    const arbol = (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    )
    return estricto ? <StrictMode>{arbol}</StrictMode> : arbol
  }
  const utilidades = renderHook(() => useAuth(), { wrapper: Envoltorio })
  return { queryClient, ...utilidades }
}

type Montaje = ReturnType<typeof montar>

async function esperarEstado(montaje: Montaje, estado: 'cargando' | 'autenticado' | 'anonimo') {
  await waitFor(() => expect(montaje.result.current.estado).toBe(estado))
}

function sembrarCache(queryClient: QueryClient) {
  queryClient.setQueryData(['datos'], [{ id: 1, nombre: 'Dato de la sesión anterior' }])
}

const cacheVacia = (queryClient: QueryClient) => queryClient.getQueryCache().getAll().length === 0

/** Cede el turno a las microtareas pendientes (cadenas de promesas ya resueltas), sin esperar tiempo real. */
async function vaciarMicrotareas() {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

describe('AuthProvider — arranque', () => {
  it('empieza en «cargando» y, sin sesión (me → 401), pasa a «anonimo»', async () => {
    server.use(meSinSesion())

    const m = montar()

    expect(m.result.current.estado).toBe('cargando')
    expect(m.result.current.usuario).toBeNull()
    await esperarEstado(m, 'anonimo')
    expect(m.result.current.usuario).toBeNull()
  })

  it('con sesión (me → 200) pasa a «autenticado» con el usuario', async () => {
    server.use(meConSesion(meAdministrador))

    const m = montar()

    await esperarEstado(m, 'autenticado')
    expect(m.result.current.usuario).toEqual(meAdministrador)
  })

  it('pide /api/auth/me con la cabecera X-Requested-With', async () => {
    let cabecera: string | null = null
    server.use(
      http.get('/api/auth/me', ({ request }) => {
        cabecera = request.headers.get('X-Requested-With')
        return noAutenticado()
      }),
    )

    const m = montar()
    await esperarEstado(m, 'anonimo')

    expect(cabecera).toBe('bingo-web')
  })

  it('un fallo de red en la comprobación inicial NO deja la aplicación en «cargando»', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.error()))

    const m = montar()

    await esperarEstado(m, 'anonimo')
    expect(m.result.current.usuario).toBeNull()
  })

  it.each([
    ['un 500', () => errorApi(500, 'error_interno', 'El servidor tuvo un problema.')],
    ['HTML de un proxy', () => new HttpResponse('<html>Bad gateway</html>', { status: 502 })],
    ['un 200 que no es JSON', () => new HttpResponse('<html></html>', { status: 200 })],
    ['un 200 sin usuario', () => HttpResponse.json({})],
    ['un 200 con un usuario incompleto', () => HttpResponse.json({ usuario: { id: 1 } })],
  ])('%s en la comprobación inicial termina en «anonimo»', async (_caso, respuesta) => {
    server.use(http.get('/api/auth/me', () => respuesta()))

    const m = montar()

    await esperarEstado(m, 'anonimo')
    expect(m.result.current.usuario).toBeNull()
  })

  it('un usuario con «permisos: null» (lista nula de Go) se lee como sin permisos', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.json({ usuario: { ...meOperador, permisos: null } })))

    const m = montar()

    await esperarEstado(m, 'autenticado')
    expect(m.result.current.usuario?.permisos).toEqual([])
  })

  it('en StrictMode (monta dos veces) llega al estado correcto sin carreras', async () => {
    server.use(meConSesion(meAdministrador))

    const m = montar({ estricto: true })

    await esperarEstado(m, 'autenticado')
    expect(m.result.current.usuario).toEqual(meAdministrador)
  })

  it('en StrictMode sin sesión termina en «anonimo» (la petición cancelada no decide nada)', async () => {
    server.use(meSinSesion())

    const m = montar({ estricto: true })

    await esperarEstado(m, 'anonimo')
  })

  it('el 401 de la comprobación inicial no vacía la caché ni provoca nada raro', async () => {
    server.use(meSinSesion())

    const m = montar()
    sembrarCache(m.queryClient)
    await esperarEstado(m, 'anonimo')

    expect(m.queryClient.getQueryData(['datos'])).toBeDefined()
  })
})

describe('AuthProvider — login', () => {
  it('envía exactamente { correo, clave } con la cabecera CSRF y pasa a «autenticado»', async () => {
    let cuerpo: unknown
    let cabecera: string | null = null
    let metodo = ''
    server.use(
      meSinSesion(),
      http.post('/api/auth/login', async ({ request }) => {
        metodo = request.method
        cabecera = request.headers.get('X-Requested-With')
        cuerpo = await request.json()
        return HttpResponse.json({ usuario: meAdministrador })
      }),
    )
    const m = montar()
    await esperarEstado(m, 'anonimo')

    await act(() => m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA))

    expect(metodo).toBe('POST')
    expect(cabecera).toBe('bingo-web')
    expect(cuerpo).toStrictEqual({ correo: CORREO_PRUEBA, clave: CLAVE_PRUEBA })
    expect(m.result.current.estado).toBe('autenticado')
    expect(m.result.current.usuario).toEqual(meAdministrador)
  })

  it('no guarda la clave en almacenamiento, en la URL ni en el valor del contexto', async () => {
    server.use(meSinSesion(), loginCorrecto(meAdministrador))
    const m = montar()
    await esperarEstado(m, 'anonimo')

    await act(() => m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA))

    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
    expect(window.location.href).not.toContain(CLAVE_PRUEBA)
    const { estado, usuario } = m.result.current
    expect(JSON.stringify({ estado, usuario })).not.toContain(CLAVE_PRUEBA)
  })

  it('relanza el ApiError del servidor (credenciales) y sigue «anonimo» sin tocar la caché', async () => {
    server.use(
      meSinSesion(),
      http.post('/api/auth/login', () => credencialesInvalidas()),
    )
    const m = montar()
    await esperarEstado(m, 'anonimo')
    sembrarCache(m.queryClient)

    let capturado: unknown
    await act(async () => {
      capturado = await m.result.current.login(CORREO_PRUEBA, 'otra-clave').catch((e: unknown) => e)
    })

    expect(capturado).toBeInstanceOf(ApiError)
    expect(capturado).toMatchObject({
      status: 401,
      codigo: 'credenciales_invalidas',
      mensaje: 'Correo o contraseña incorrectos.',
    })
    expect(m.result.current.estado).toBe('anonimo')
    expect(m.result.current.usuario).toBeNull()
    // Un login fallido no es un «401 a mitad de sesión»: no toca la caché.
    expect(m.queryClient.getQueryData(['datos'])).toBeDefined()
  })

  it.each([
    [429, 'demasiados_intentos'],
    [422, 'validacion'],
    [400, 'solicitud_invalida'],
    [503, 'servidor_ocupado'],
    [500, 'error_interno'],
  ])('relanza un %s %s', async (status, codigo) => {
    server.use(
      meSinSesion(),
      http.post('/api/auth/login', () => errorApi(status, codigo, 'Mensaje del servidor.')),
    )
    const m = montar()
    await esperarEstado(m, 'anonimo')

    let capturado: unknown
    await act(async () => {
      capturado = await m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA).catch((e: unknown) => e)
    })

    expect(capturado).toMatchObject({ status, codigo })
    expect(m.result.current.estado).toBe('anonimo')
  })

  it('relanza un error de red como ApiError «sin_conexion»', async () => {
    server.use(
      meSinSesion(),
      http.post('/api/auth/login', () => HttpResponse.error()),
    )
    const m = montar()
    await esperarEstado(m, 'anonimo')

    let capturado: unknown
    await act(async () => {
      capturado = await m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA).catch((e: unknown) => e)
    })

    expect(capturado).toMatchObject({ status: 0, codigo: 'sin_conexion' })
    expect(m.result.current.estado).toBe('anonimo')
  })

  it('un 200 con forma inesperada se trata como error y no autentica', async () => {
    server.use(
      meSinSesion(),
      http.post('/api/auth/login', () => HttpResponse.json({ usuario: null })),
    )
    const m = montar()
    await esperarEstado(m, 'anonimo')

    let capturado: unknown
    await act(async () => {
      capturado = await m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA).catch((e: unknown) => e)
    })

    expect(capturado).toMatchObject({ codigo: 'respuesta_invalida' })
    expect(m.result.current.estado).toBe('anonimo')
  })

  it('un login correcto vacía la caché: los datos de una sesión no se ven en la siguiente', async () => {
    server.use(meSinSesion(), loginCorrecto(meOperador))
    const m = montar()
    await esperarEstado(m, 'anonimo')
    sembrarCache(m.queryClient)

    await act(() => m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA))

    expect(cacheVacia(m.queryClient)).toBe(true)
    expect(m.result.current.usuario).toEqual(meOperador)
  })
})

describe('AuthProvider — logout', () => {
  it('avisa si el servidor no confirmó el cierre, y no si la sesión ya no existía', async () => {
    const aviso = vi.spyOn(toast, 'error')
    for (const [respuesta, veces] of [[() => noAutenticado(), 0], [() => HttpResponse.error(), 1]] as const) {
      server.use(meConSesion(meAdministrador), http.post('/api/auth/logout', () => respuesta()))
      const m = montar()
      await esperarEstado(m, 'autenticado')
      await act(() => m.result.current.logout())
      expect(aviso).toHaveBeenCalledTimes(veces)
      m.unmount()
    }
    aviso.mockRestore()
  })

  it('al volver a la pestaña descarta lo de quien ya salió o cambió en otra', async () => {
    server.use(meConSesion(meAdministrador))
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)
    server.use(meConSesion({ ...meOperador, id: meAdministrador.id + 1 }))
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(m.result.current.usuario?.id).toBe(meAdministrador.id + 1))
    expect(cacheVacia(m.queryClient)).toBe(true)
    server.use(meSinSesion())
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    await esperarEstado(m, 'anonimo')
  })

  it('llama a POST /api/auth/logout (con CSRF), vuelve a «anonimo» y vacía la caché', async () => {
    let metodo = ''
    let cabecera: string | null = null
    server.use(
      meConSesion(meAdministrador),
      http.post('/api/auth/logout', ({ request }) => {
        metodo = request.method
        cabecera = request.headers.get('X-Requested-With')
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)

    await act(() => m.result.current.logout())

    expect(metodo).toBe('POST')
    expect(cabecera).toBe('bingo-web')
    expect(m.result.current.estado).toBe('anonimo')
    expect(m.result.current.usuario).toBeNull()
    expect(cacheVacia(m.queryClient)).toBe(true)
  })

  it.each([
    ['sin red', () => HttpResponse.error()],
    ['con un 500', () => errorApi(500, 'error_interno', 'El servidor tuvo un problema.')],
    ['con un 403', () => errorApi(403, 'sin_permiso', 'Petición no permitida.')],
    ['con un 401', () => noAutenticado()],
  ])('%s: no rechaza y termina en «anonimo» con la caché vacía', async (_caso, respuesta) => {
    server.use(
      meConSesion(meAdministrador),
      http.post('/api/auth/logout', () => respuesta()),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)

    await act(() => m.result.current.logout())

    expect(m.result.current.estado).toBe('anonimo')
    expect(m.result.current.usuario).toBeNull()
    expect(cacheVacia(m.queryClient)).toBe(true)
  })

  it('es idempotente: cerrar sesión sin sesión también termina en «anonimo»', async () => {
    server.use(meSinSesion(), logoutCorrecto())
    const m = montar()
    await esperarEstado(m, 'anonimo')

    await act(() => m.result.current.logout())

    expect(m.result.current.estado).toBe('anonimo')
  })
})

describe('AuthProvider — marca de cierre voluntario', () => {
  it('logout la activa solo si había sesión (y la deja hasta que alguien redirija o se inicie sesión)', async () => {
    server.use(meConSesion(meAdministrador), logoutCorrecto())
    const m = montar()
    await esperarEstado(m, 'autenticado')
    expect(hayCierreVoluntario()).toBe(false)

    await act(() => m.result.current.logout())

    // No hay ninguna ruta protegida montada que la consuma: sigue activa.
    expect(m.result.current.estado).toBe('anonimo')
    expect(hayCierreVoluntario()).toBe(true)
  })

  it('un logout sin sesión no la activa (no habría nada que «no recordar»)', async () => {
    server.use(meSinSesion(), logoutCorrecto())
    const m = montar()
    await esperarEstado(m, 'anonimo')

    await act(() => m.result.current.logout())

    expect(hayCierreVoluntario()).toBe(false)
  })

  it('un login correcto la apaga: no se arrastra a la sesión siguiente', async () => {
    server.use(meConSesion(meAdministrador), logoutCorrecto(), loginCorrecto(meOperador))
    const m = montar()
    await esperarEstado(m, 'autenticado')
    await act(() => m.result.current.logout())
    expect(hayCierreVoluntario()).toBe(true)

    await act(() => m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA))

    expect(m.result.current.estado).toBe('autenticado')
    expect(hayCierreVoluntario()).toBe(false)
  })

  it('al desmontar el proveedor se apaga (no se filtra a otras pantallas ni pruebas)', async () => {
    server.use(meConSesion(meAdministrador), logoutCorrecto())
    const m = montar()
    await esperarEstado(m, 'autenticado')
    await act(() => m.result.current.logout())
    expect(hayCierreVoluntario()).toBe(true)

    m.unmount()

    expect(hayCierreVoluntario()).toBe(false)
  })
})

describe('AuthProvider — 401 a mitad de sesión', () => {
  it('pasa a «anonimo» y vacía la caché cuando cualquier petición recibe 401 no_autenticado', async () => {
    server.use(
      meConSesion(meAdministrador),
      http.get('/api/datos', () => noAutenticado()),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)

    await act(async () => {
      await expect(apiFetch('/api/datos')).rejects.toBeInstanceOf(ApiError)
    })

    expect(m.result.current.estado).toBe('anonimo')
    expect(m.result.current.usuario).toBeNull()
    expect(cacheVacia(m.queryClient)).toBe(true)
    // Una sesión perdida no es un cierre voluntario: la ruta de origen sí se recuerda.
    expect(hayCierreVoluntario()).toBe(false)
  })

  it('un 403 sin_permiso NO cierra la sesión', async () => {
    server.use(
      meConSesion(meOperador),
      http.get('/api/usuarios', () => errorApi(403, 'sin_permiso', 'No tienes permiso.')),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')

    await act(async () => {
      await expect(apiFetch('/api/usuarios')).rejects.toMatchObject({ codigo: 'sin_permiso' })
    })

    expect(m.result.current.estado).toBe('autenticado')
  })

  it('un 401 credenciales_invalidas de otra petición NO cierra la sesión', async () => {
    server.use(
      meConSesion(meAdministrador),
      http.post('/api/perfil/clave', () => credencialesInvalidas()),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')

    await act(async () => {
      await expect(apiFetch('/api/perfil/clave', { method: 'POST', cuerpo: {} })).rejects.toBeInstanceOf(ApiError)
    })

    expect(m.result.current.estado).toBe('autenticado')
  })

  it('al desmontar quita su manejador: un 401 posterior ya no toca la caché', async () => {
    server.use(
      meConSesion(meAdministrador),
      http.get('/api/datos', () => noAutenticado()),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)

    m.unmount()
    await expect(apiFetch('/api/datos')).rejects.toBeInstanceOf(ApiError)

    expect(m.queryClient.getQueryData(['datos'])).toBeDefined()
  })
})

describe('AuthProvider — refrescar', () => {
  it('vuelve a pedir me y actualiza el rol y los permisos', async () => {
    let llamadas = 0
    server.use(
      http.get('/api/auth/me', () => {
        llamadas += 1
        // La misma persona (mismo id) a la que le cambiaron el rol.
        const usuario = llamadas === 1 ? meOperador : crearMe({ id: meOperador.id })
        return HttpResponse.json({ usuario })
      }),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')
    expect(m.result.current.usuario?.permisos).not.toContain('usuarios:gestionar')

    await act(() => m.result.current.refrescar())

    expect(llamadas).toBe(2)
    expect(m.result.current.usuario?.rol_nombre).toBe('Administrador')
    expect(m.result.current.usuario?.permisos).toContain('usuarios:gestionar')
  })

  it.each([
    ['sin red', () => HttpResponse.error()],
    ['con un 500', () => errorApi(500, 'error_interno', 'El servidor tuvo un problema.')],
  ])('%s: no rechaza y conserva la sesión que ya había', async (_caso, respuesta) => {
    let llamadas = 0
    server.use(
      http.get('/api/auth/me', () => {
        llamadas += 1
        return llamadas === 1 ? HttpResponse.json({ usuario: meAdministrador }) : respuesta()
      }),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')

    await act(() => m.result.current.refrescar())

    expect(llamadas).toBe(2)
    expect(m.result.current.estado).toBe('autenticado')
    expect(m.result.current.usuario).toEqual(meAdministrador)
  })

  it('con un 401 la sesión ha terminado: «anonimo» y caché vacía', async () => {
    let llamadas = 0
    server.use(
      http.get('/api/auth/me', () => {
        llamadas += 1
        return llamadas === 1 ? HttpResponse.json({ usuario: meAdministrador }) : noAutenticado()
      }),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)

    await act(() => m.result.current.refrescar())

    expect(m.result.current.estado).toBe('anonimo')
    expect(m.result.current.usuario).toBeNull()
    expect(cacheVacia(m.queryClient)).toBe(true)
  })

  it('si me devuelve OTRA persona, vacía la caché y sus consultas en vuelo no sobreviven', async () => {
    let llamadas = 0
    server.use(
      http.get('/api/auth/me', () => {
        llamadas += 1
        return HttpResponse.json({ usuario: llamadas === 1 ? meAdministrador : meOperador })
      }),
    )
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)
    // Una consulta de la primera persona que aún no ha terminado cuando cambia la identidad.
    const puerta = crearPuerta()
    const enVuelo = m.queryClient
      .fetchQuery({ queryKey: ['lenta'], queryFn: () => puerta.cerrada.then(() => 'datos de la anterior') })
      .catch(() => 'cancelada')

    await act(() => m.result.current.refrescar())

    expect(m.result.current.usuario).toEqual(meOperador)
    expect(m.queryClient.getQueryData(['datos'])).toBeUndefined()
    puerta.abrir()
    await enVuelo
    expect(m.queryClient.getQueryData(['lenta'])).toBeUndefined()
    expect(cacheVacia(m.queryClient)).toBe(true)
  })

  it('si me devuelve a la MISMA persona (mismo id), la caché se conserva', async () => {
    server.use(meConSesion(meAdministrador))
    const m = montar()
    await esperarEstado(m, 'autenticado')
    sembrarCache(m.queryClient)

    await act(() => m.result.current.refrescar())

    expect(m.result.current.usuario).toEqual(meAdministrador)
    expect(m.queryClient.getQueryData(['datos'])).toBeDefined()
  })

  it('desde «anonimo» recupera una sesión que sí existía (p. ej. tras un corte de red inicial)', async () => {
    let llamadas = 0
    server.use(
      http.get('/api/auth/me', () => {
        llamadas += 1
        return llamadas === 1 ? HttpResponse.error() : HttpResponse.json({ usuario: meAdministrador })
      }),
    )
    const m = montar()
    await esperarEstado(m, 'anonimo')

    await act(() => m.result.current.refrescar())

    expect(m.result.current.estado).toBe('autenticado')
    expect(hayCierreVoluntario()).toBe(false)
  })
})

describe('AuthProvider — respuestas viejas', () => {
  /**
   * `fetch` simulado cuyo `me` NO obedece la cancelación (la respuesta ya venía en camino cuando se canceló): así
   * la protección que se prueba es la comparación de generaciones, no el `AbortController`.
   */
  function meQueIgnoraLaCancelacion() {
    const pendientes: ((respuesta: Response) => void)[] = []
    const original = globalThis.fetch
    const espia = vi.spyOn(globalThis, 'fetch').mockImplementation((entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
      if (url.endsWith('/api/auth/me')) {
        return new Promise<Response>((resolver) => {
          pendientes.push(resolver)
        })
      }
      return original(entrada, init)
    })
    const responder = (usuario: unknown) => {
      const respuesta = new Response(JSON.stringify({ usuario }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
      pendientes.shift()?.(respuesta)
    }
    return { responder, restaurar: () => espia.mockRestore() }
  }

  it('un 200 viejo de me que llega DESPUÉS de cerrar sesión se descarta (sigue «anonimo»)', async () => {
    server.use(logoutCorrecto())
    const falso = meQueIgnoraLaCancelacion()
    try {
      const m = montar()
      expect(m.result.current.estado).toBe('cargando') // la comprobación inicial sigue en vuelo

      await act(() => m.result.current.logout())
      expect(m.result.current.estado).toBe('anonimo')

      await act(async () => {
        falso.responder(meAdministrador) // llega tarde: es de la sesión que ya se cerró
        await vaciarMicrotareas()
      })

      expect(m.result.current.estado).toBe('anonimo')
      expect(m.result.current.usuario).toBeNull()
    } finally {
      falso.restaurar()
    }
  })

  it('un 200 viejo de me que llega DESPUÉS de un login no pisa al usuario que entró', async () => {
    server.use(loginCorrecto(meOperador))
    const falso = meQueIgnoraLaCancelacion()
    try {
      const m = montar()

      await act(() => m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA))
      expect(m.result.current.usuario).toEqual(meOperador)

      await act(async () => {
        falso.responder(meAdministrador)
        await vaciarMicrotareas()
      })

      expect(m.result.current.estado).toBe('autenticado')
      expect(m.result.current.usuario).toEqual(meOperador)
    } finally {
      falso.restaurar()
    }
  })
})

describe('AuthProvider — valor del contexto', () => {
  it('es estable entre renderizaciones: no cambia si no cambia la sesión', async () => {
    server.use(meConSesion(meAdministrador))
    const m = montar()
    await esperarEstado(m, 'autenticado')
    const antes = m.result.current

    m.rerender()
    m.rerender()

    expect(m.result.current).toBe(antes)
  })

  it('las funciones conservan su identidad aunque cambie el estado', async () => {
    server.use(meSinSesion(), loginCorrecto(meAdministrador))
    const m = montar()
    await esperarEstado(m, 'anonimo')
    const { login, logout, refrescar } = m.result.current

    await act(() => m.result.current.login(CORREO_PRUEBA, CLAVE_PRUEBA))

    expect(m.result.current.estado).toBe('autenticado')
    expect(m.result.current.login).toBe(login)
    expect(m.result.current.logout).toBe(logout)
    expect(m.result.current.refrescar).toBe(refrescar)
  })
})
