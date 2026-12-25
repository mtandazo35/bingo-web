import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import {
  ApiError,
  apiDescargar,
  apiDescargarArchivo,
  apiFetch,
  mensajeDeError,
  nombreDeContentDisposition,
  setManejadorNoAutenticado,
} from './api'

afterEach(() => {
  setManejadorNoAutenticado(null)
})

describe('apiFetch — petición', () => {
  it('envía formulario con CSRF sin fijar Content-Type y conserva errores', async () => {
    const espia = vi.spyOn(globalThis, 'fetch')
    server.use(http.put('/api/prueba', () => HttpResponse.json({ ok: true })))
    const formulario = new FormData()
    formulario.append('archivo', new File(['prueba'], 'logo.png', { type: 'image/png' }))
    await apiFetch('/api/prueba', { method: 'PUT', formulario })
    const init = espia.mock.calls[0]?.[1]
    expect(init?.body).toBe(formulario)
    expect((init?.headers as Headers).get('X-Requested-With')).toBe('bingo-web')
    expect((init?.headers as Headers).has('Content-Type')).toBe(false)
    expect(((init?.body as FormData).get('archivo') as File).name).toBe('logo.png')
    espia.mockRestore()
    for (const status of [413, 422]) {
      server.use(http.put('/api/prueba', () => HttpResponse.json({
        error: { codigo: 'archivo_invalido', mensaje: 'Archivo rechazado.' },
      }, { status })))
      await expect(apiFetch('/api/prueba', { method: 'PUT', formulario })).rejects.toMatchObject({
        status, codigo: 'archivo_invalido', name: 'ApiError',
      })
    }
  })
  it('envía siempre X-Requested-With: bingo-web, incluso en un GET sin cuerpo', async () => {
    let cabecera: string | null = null
    let tipoContenido: string | null = 'sin-leer'
    server.use(
      http.get('/api/prueba', ({ request }) => {
        cabecera = request.headers.get('X-Requested-With')
        tipoContenido = request.headers.get('Content-Type')
        return HttpResponse.json({ ok: true })
      }),
    )

    const datos = await apiFetch<{ ok: boolean }>('/api/prueba')

    expect(datos).toEqual({ ok: true })
    expect(cabecera).toBe('bingo-web')
    expect(tipoContenido).toBeNull()
  })

  it('con cuerpo envía JSON, Content-Type y el método indicado', async () => {
    let metodo = ''
    let cabeceraCsrf: string | null = null
    let tipoContenido: string | null = null
    let recibido: unknown
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        metodo = request.method
        cabeceraCsrf = request.headers.get('X-Requested-With')
        tipoContenido = request.headers.get('Content-Type')
        recibido = await request.json()
        return HttpResponse.json({ usuario: { id: 1 } })
      }),
    )

    await apiFetch('/api/auth/login', {
      method: 'POST',
      cuerpo: { correo: 'ana@ejemplo.test', clave: 'Clave-Prueba-1' },
    })

    expect(metodo).toBe('POST')
    expect(cabeceraCsrf).toBe('bingo-web')
    expect(tipoContenido).toContain('application/json')
    expect(recibido).toEqual({ correo: 'ana@ejemplo.test', clave: 'Clave-Prueba-1' })
  })

  it('un cuerpo falsy (false, 0) también se envía', async () => {
    let recibido: unknown = 'nada'
    server.use(
      http.put('/api/prueba', async ({ request }) => {
        recibido = await request.json()
        return HttpResponse.json({})
      }),
    )
    await apiFetch('/api/prueba', { method: 'PUT', cuerpo: false })
    expect(recibido).toBe(false)
  })

  it('envía las credenciales de la cookie de sesión (same-origin)', async () => {
    const espia = vi.spyOn(globalThis, 'fetch')
    server.use(http.get('/api/prueba', () => HttpResponse.json({})))

    await apiFetch('/api/prueba')

    const init = espia.mock.calls[0]?.[1]
    expect(init?.credentials).toBe('same-origin')
    espia.mockRestore()
  })

  it('envía las cabeceras extra, pero nunca deja que pisen Accept ni la de CSRF', async () => {
    const espia = vi.spyOn(globalThis, 'fetch')
    server.use(http.post('/api/prueba', () => HttpResponse.json({})))

    await apiFetch('/api/prueba', {
      method: 'POST',
      cuerpo: {},
      cabeceras: { 'Idempotency-Key': 'clave-de-prueba-1', 'X-Requested-With': 'otro', Accept: 'text/html' },
    })

    const cabeceras = espia.mock.calls[0]?.[1]?.headers as Headers
    expect(cabeceras.get('Idempotency-Key')).toBe('clave-de-prueba-1')
    expect(cabeceras.get('X-Requested-With')).toBe('bingo-web')
    expect(cabeceras.get('Accept')).toBe('application/json')
    espia.mockRestore()
  })

  it('respeta la señal de cancelación sin convertirla en ApiError', async () => {
    server.use(http.get('/api/lenta', () => HttpResponse.json({})))
    const control = new AbortController()
    control.abort()

    const promesa = apiFetch('/api/lenta', { signal: control.signal })

    await expect(promesa).rejects.not.toBeInstanceOf(ApiError)
    await expect(promesa).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('apiFetch — respuestas correctas', () => {
  it('devuelve undefined en un 204', async () => {
    server.use(http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })))

    const resultado = await apiFetch<void>('/api/auth/logout', { method: 'POST' })

    expect(resultado).toBeUndefined()
  })

  it('devuelve el JSON de un 201', async () => {
    server.use(http.post('/api/usuarios', () => HttpResponse.json({ id: 3 }, { status: 201 })))

    await expect(apiFetch<{ id: number }>('/api/usuarios', { method: 'POST', cuerpo: {} })).resolves.toEqual({
      id: 3,
    })
  })
})

describe('apiFetch — errores del contrato (§2)', () => {
  it('mapea codigo, mensaje y status', async () => {
    server.use(
      http.get('/api/usuarios/99', () =>
        HttpResponse.json(
          { error: { codigo: 'no_encontrado', mensaje: 'El usuario no existe.' } },
          { status: 404 },
        ),
      ),
    )

    const error = await apiFetch('/api/usuarios/99').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 404,
      codigo: 'no_encontrado',
      mensaje: 'El usuario no existe.',
      message: 'El usuario no existe.',
      name: 'ApiError',
    })
    expect((error as ApiError).campos).toBeUndefined()
    expect((error as ApiError).extra).toBeUndefined()
  })

  it('mapea los campos de un error de validación (422)', async () => {
    server.use(
      http.post('/api/usuarios', () =>
        HttpResponse.json(
          {
            error: {
              codigo: 'validacion',
              mensaje: 'Revisa los datos.',
              campos: { correo: 'El correo no es válido.', telefono: 'El teléfono es obligatorio.' },
            },
          },
          { status: 422 },
        ),
      ),
    )

    const error = (await apiFetch('/api/usuarios', { method: 'POST', cuerpo: {} }).catch(
      (e: unknown) => e,
    )) as ApiError

    expect(error.status).toBe(422)
    expect(error.codigo).toBe('validacion')
    expect(error.campos).toEqual({
      correo: 'El correo no es válido.',
      telefono: 'El teléfono es obligatorio.',
    })
  })

  it('conserva los campos propios del código en `extra` (429)', async () => {
    server.use(
      http.post('/api/auth/login', () =>
        HttpResponse.json(
          {
            error: {
              codigo: 'demasiados_intentos',
              mensaje: 'Demasiados intentos. Espera un momento.',
              reintentar_en_segundos: 540,
            },
          },
          { status: 429, headers: { 'Retry-After': '540' } },
        ),
      ),
    )

    const error = (await apiFetch('/api/auth/login', { method: 'POST', cuerpo: {} }).catch(
      (e: unknown) => e,
    )) as ApiError

    expect(error.status).toBe(429)
    expect(error.codigo).toBe('demasiados_intentos')
    expect(error.extra).toEqual({ reintentar_en_segundos: 540 })
  })

  it('ignora en `campos` los valores que no son texto', async () => {
    server.use(
      http.post('/api/usuarios', () =>
        HttpResponse.json(
          { error: { codigo: 'validacion', mensaje: 'Revisa los datos.', campos: { a: 'Mal', b: 5 } } },
          { status: 422 },
        ),
      ),
    )

    const error = (await apiFetch('/api/usuarios', { method: 'POST', cuerpo: {} }).catch(
      (e: unknown) => e,
    )) as ApiError

    expect(error.campos).toEqual({ a: 'Mal' })
  })

  it('usa un mensaje genérico en español si el error no tiene el formato del contrato', async () => {
    server.use(
      http.get('/api/rota', () => HttpResponse.json({ detalle: 'algo raro' }, { status: 400 })),
    )

    const error = (await apiFetch('/api/rota').catch((e: unknown) => e)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(400)
    expect(error.codigo).toBe('error_desconocido')
    expect(error.mensaje).toBe('No se pudo completar la operación. Inténtalo de nuevo.')
  })

  it('usa un mensaje genérico si el cuerpo del error no es JSON (p. ej. HTML de un proxy)', async () => {
    server.use(
      http.get(
        '/api/caida',
        () =>
          new HttpResponse('<html>502 Bad Gateway</html>', {
            status: 502,
            headers: { 'Content-Type': 'text/html' },
          }),
      ),
    )

    const error = (await apiFetch('/api/caida').catch((e: unknown) => e)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(502)
    expect(error.codigo).toBe('error_desconocido')
    expect(error.mensaje).toBe('El servidor tuvo un problema. Inténtalo de nuevo más tarde.')
    expect(error.mensaje).not.toContain('Bad Gateway')
  })

  it('un error sin cuerpo (p. ej. 500 vacío) también se mapea', async () => {
    server.use(http.get('/api/vacio', () => new HttpResponse(null, { status: 500 })))

    const error = (await apiFetch('/api/vacio').catch((e: unknown) => e)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(500)
    expect(error.codigo).toBe('error_desconocido')
  })

  it('un fallo de red se convierte en ApiError con status 0', async () => {
    server.use(http.get('/api/sin-red', () => HttpResponse.error()))

    const error = (await apiFetch('/api/sin-red').catch((e: unknown) => e)) as ApiError

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.codigo).toBe('sin_conexion')
    expect(error.mensaje).toMatch(/conectar/)
  })
})

describe('apiFetch — manejador de 401 no_autenticado', () => {
  const respuesta401 = (codigo: string) =>
    HttpResponse.json({ error: { codigo, mensaje: 'Texto de prueba.' } }, { status: 401 })

  it('invoca el manejador y aun así lanza el ApiError', async () => {
    const manejador = vi.fn()
    setManejadorNoAutenticado(manejador)
    server.use(http.get('/api/auth/me', () => respuesta401('no_autenticado')))

    const error = (await apiFetch('/api/auth/me').catch((e: unknown) => e)) as ApiError

    expect(manejador).toHaveBeenCalledTimes(1)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(401)
    expect(error.codigo).toBe('no_autenticado')
  })

  it('no lo invoca para credenciales_invalidas (login fallido)', async () => {
    const manejador = vi.fn()
    setManejadorNoAutenticado(manejador)
    server.use(http.post('/api/auth/login', () => respuesta401('credenciales_invalidas')))

    await expect(apiFetch('/api/auth/login', { method: 'POST', cuerpo: {} })).rejects.toMatchObject({
      codigo: 'credenciales_invalidas',
    })
    expect(manejador).not.toHaveBeenCalled()
  })

  it('no lo invoca para otros errores (403 sin_permiso)', async () => {
    const manejador = vi.fn()
    setManejadorNoAutenticado(manejador)
    server.use(
      http.get('/api/usuarios', () =>
        HttpResponse.json({ error: { codigo: 'sin_permiso', mensaje: 'No puedes.' } }, { status: 403 }),
      ),
    )

    await expect(apiFetch('/api/usuarios')).rejects.toMatchObject({ codigo: 'sin_permiso' })
    expect(manejador).not.toHaveBeenCalled()
  })

  it('con el manejador en null no falla y lanza el ApiError', async () => {
    setManejadorNoAutenticado(null)
    server.use(http.get('/api/auth/me', () => respuesta401('no_autenticado')))

    await expect(apiFetch('/api/auth/me')).rejects.toMatchObject({ codigo: 'no_autenticado' })
  })
})

describe('mensajeDeError', () => {
  it('devuelve el mensaje de un ApiError', () => {
    expect(mensajeDeError(new ApiError(409, 'correo_duplicado', 'Ese correo ya existe.'))).toBe(
      'Ese correo ya existe.',
    )
  })

  it('devuelve un texto genérico en español para cualquier otro error', () => {
    expect(mensajeDeError(new Error('boom'))).toBe('No se pudo completar la operación. Inténtalo de nuevo.')
    expect(mensajeDeError('texto')).toBe('No se pudo completar la operación. Inténtalo de nuevo.')
  })
})

describe('nombreDeContentDisposition', () => {
  it.each([
    ['attachment; filename="factura-001-002-000015131.pdf"', 'factura-001-002-000015131.pdf'],
    ['attachment; filename=factura-001-002-000015131.pdf', 'factura-001-002-000015131.pdf'],
    ['attachment; filename="con espacios y ñ.pdf"; size=10', 'con espacios y ñ.pdf'],
    ['attachment; filename="comillas \\"dobles\\".pdf"', 'comillas "dobles".pdf'],
    ["attachment; filename=\"respaldo.pdf\"; filename*=UTF-8''factura%20%C3%B1.pdf", 'factura ñ.pdf'],
    ["attachment; filename*=UTF-8''factura%20%C3%B1.pdf", 'factura ñ.pdf'],
    ['ATTACHMENT; FILENAME="mayusculas.pdf"', 'mayusculas.pdf'],
  ])('lee el nombre de %s', (cabecera, esperado) => {
    expect(nombreDeContentDisposition(cabecera)).toBe(esperado)
  })

  it('solo conserva el último tramo de una ruta: el servidor no elige la carpeta', () => {
    expect(nombreDeContentDisposition('attachment; filename="../../etc/passwd"')).toBe('passwd')
    // En una cadena entrecomillada la barra invertida se escribe doble (así la manda Go con `%q`).
    expect(nombreDeContentDisposition('attachment; filename="C:\\\\Windows\\\\factura.pdf"')).toBe('factura.pdf')
  })

  it.each([
    [null],
    [''],
    ['attachment'],
    ['inline'],
    ['attachment; filename=""'],
    ['attachment; filename="  "'],
    ['attachment; filename="carpeta/"'],
  ])('sin nombre utilizable (%s) devuelve null', (cabecera) => {
    expect(nombreDeContentDisposition(cabecera)).toBeNull()
  })

  it('una codificación rota (%) no hace fallar: se usa el nombre normal', () => {
    const cabecera = "attachment; filename=\"bueno.pdf\"; filename*=UTF-8''malo%E0%A4%A.pdf"
    expect(nombreDeContentDisposition(cabecera)).toBe('bueno.pdf')
  })
})

describe('apiDescargarArchivo y apiDescargar', () => {
  it('apiDescargarArchivo devuelve el contenido y el nombre del servidor, con la cabecera anti-CSRF', async () => {
    let cabecera: string | null = null
    server.use(http.get('/api/prueba/archivo', ({ request }) => {
      cabecera = request.headers.get('X-Requested-With')
      return new HttpResponse('%PDF', {
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="uno.pdf"' },
      })
    }))

    const archivo = await apiDescargarArchivo('/api/prueba/archivo')

    expect(archivo.nombre).toBe('uno.pdf')
    expect(await archivo.blob.text()).toBe('%PDF')
    expect(cabecera).toBe('bingo-web')
  })

  it('sin Content-Disposition el nombre es null', async () => {
    server.use(http.get('/api/prueba/archivo', () => new HttpResponse('datos')))

    const archivo = await apiDescargarArchivo('/api/prueba/archivo')

    expect(archivo.nombre).toBeNull()
  })

  it('apiDescargar sigue devolviendo solo el contenido', async () => {
    server.use(http.get('/api/prueba/archivo', () => new HttpResponse('datos')))

    const blob = await apiDescargar('/api/prueba/archivo')

    expect(await blob.text()).toBe('datos')
  })

  it('un error del servidor lanza su ApiError en vez de bajar el JSON como archivo', async () => {
    server.use(http.get('/api/prueba/archivo', () => HttpResponse.json(
      { error: { codigo: 'pdf_ocupado', mensaje: 'Ocupado.' } },
      { status: 503 },
    )))

    await expect(apiDescargarArchivo('/api/prueba/archivo')).rejects.toMatchObject({
      status: 503, codigo: 'pdf_ocupado', mensaje: 'Ocupado.',
    })
  })
})
