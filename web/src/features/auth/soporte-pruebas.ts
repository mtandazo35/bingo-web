/**
 * Ayudas compartidas por las pruebas de `features/auth` (no forman parte de la aplicación: solo las importan
 * archivos `*.test.*`). Datos inventados y genéricos (dominio `.test`).
 */
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, vi, type MockInstance } from 'vitest'
import { errorApi } from '@/test/soporte'
import type { Me } from './contract'

/** Credenciales de prueba (inventadas). */
export const CORREO_PRUEBA = 'ana@ejemplo.test'
export const CLAVE_PRUEBA = 'Clave-Prueba-1'

export function noAutenticado(): Response {
  return errorApi(401, 'no_autenticado', 'Necesitas iniciar sesión.')
}

export function credencialesInvalidas(): Response {
  return errorApi(401, 'credenciales_invalidas', 'Correo o contraseña incorrectos.')
}

/** 429 `demasiados_intentos` con la espera en `reintentar_en_segundos`, como lo manda la API. */
export function demasiadosIntentos(segundos: number): Response {
  return errorApi(429, 'demasiados_intentos', 'Demasiados intentos. Inténtalo más tarde.', undefined, {
    reintentar_en_segundos: segundos,
  })
}

/**
 * 503 `servidor_ocupado`: demasiados inicios de sesión esperando la comprobación de la clave. El `mensaje` lleva a
 * propósito detalles técnicos: la interfaz no debe pintarlo.
 */
export function servidorOcupado(): Response {
  return errorApi(503, 'servidor_ocupado', 'cola de bcrypt llena (64/64) en worker-3 10.0.0.5:8081')
}

/** `GET /api/auth/me` sin sesión. */
export function meSinSesion() {
  return http.get('/api/auth/me', () => noAutenticado())
}

/** `GET /api/auth/me` con sesión de `usuario`. */
export function meConSesion(usuario: Me) {
  return http.get('/api/auth/me', () => HttpResponse.json({ usuario }))
}

/** `POST /api/auth/login` correcto, que devuelve `usuario`. */
export function loginCorrecto(usuario: Me) {
  return http.post('/api/auth/login', () => HttpResponse.json({ usuario }))
}

/** `POST /api/auth/logout` (204). */
export function logoutCorrecto() {
  return http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 }))
}

/** Lo que cuenta el servidor simulado de `servidorConSesion`. */
export interface EstadoServidor {
  abierta: boolean
  logins: number
  logouts: number
}

/**
 * Servidor simulado con una sesión: `me` responde según haya o no sesión abierta, `login` la abre y `logout` la
 * cierra. Devuelve el estado para poder comprobar cuántas veces se llamó a cada ruta.
 */
export function servidorConSesion(usuario: Me, { abierta }: { abierta: boolean }) {
  const estado: EstadoServidor = { abierta, logins: 0, logouts: 0 }
  const manejadores = [
    http.get('/api/auth/me', () => (estado.abierta ? HttpResponse.json({ usuario }) : noAutenticado())),
    http.post('/api/auth/login', () => {
      estado.abierta = true
      estado.logins += 1
      return HttpResponse.json({ usuario })
    }),
    http.post('/api/auth/logout', () => {
      estado.abierta = false
      estado.logouts += 1
      return new HttpResponse(null, { status: 204 })
    }),
  ]
  return { estado, manejadores }
}

/**
 * Registra `beforeEach`/`afterEach` que hacen fallar la prueba si algo escribió en la consola (`error`, `warn`,
 * `log`, `info`, `debug`): avisos de `act(...)`, de React, de rutas, peticiones sin manejador de MSW… Así tampoco
 * puede imprimirse la clave de prueba. Llamar a nivel de módulo.
 */
export function vigilarConsola(): void {
  const espias: MockInstance[] = []

  beforeEach(() => {
    espias.length = 0
    for (const metodo of ['error', 'warn', 'log', 'info', 'debug'] as const) {
      espias.push(vi.spyOn(console, metodo).mockImplementation(() => {}))
    }
  })

  afterEach(() => {
    const llamadas = espias.flatMap((espia) => espia.mock.calls as unknown[][])
    for (const espia of espias) espia.mockRestore()
    const texto = llamadas.map((argumentos) => argumentos.map(String).join(' '))
    expect(texto, 'no debe haber salida en la consola').toEqual([])
  })
}
