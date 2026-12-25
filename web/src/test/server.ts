import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

/**
 * Servidor MSW compartido por todas las pruebas. Solo trae lo que pide el menú en toda pantalla (la versión y si hay otra nueva): cada prueba declara lo que necesita con
 * `server.use(http.get('/api/...', () => ...))`. Cualquier petición sin manejador hace fallar la prueba (ver
 * `setup.ts`).
 */
export const server = setupServer(
  http.get('/api/sistema/version', () => HttpResponse.json({ version: 'v0.0.0', commit: '', fecha: '' })),
  http.get('/api/sistema/actualizacion', () => HttpResponse.json({ hay_nueva: false, en_curso: null })),
)
