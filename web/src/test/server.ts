import { setupServer } from 'msw/node'

/**
 * Servidor MSW compartido por todas las pruebas. Arranca vacío: cada prueba declara lo que necesita con
 * `server.use(http.get('/api/...', () => ...))`. Cualquier petición sin manejador hace fallar la prueba (ver
 * `setup.ts`).
 */
export const server = setupServer()
