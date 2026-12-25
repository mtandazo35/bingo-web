import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useRoutes } from 'react-router'
import { crearMe, meOperador } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { server } from '@/test/server'
import { JuegoPage, PantallaPage } from '.'
import type { EstadoDeJuego, Partida } from './api'
import { leerCodigo, nombreDeJuego } from './bolas'

const llena = '1111111111110111111111111'
const partida: Partida = {
  id: 9, numero: 1, tabla: 1, bolas: [7, 22], abierta: true, creada_en: '2027-01-02T19:00:00Z', cerrada_en: null, ganadores: [],
}
const estado = (p: Partida | null, evento: Partial<EstadoDeJuego['evento']> = {}): EstadoDeJuego => ({
  evento: { id: 5, titulo: 'Bingo de prueba', subtitulo: '', color: '#1e3a5f', tablas_por_hoja: 2, figuras: [llena, llena], archivado: false, hojas: 10, ...evento },
  partida: p, anteriores: [],
})

function App() {
  return useRoutes([{ path: '/eventos/:id/juego', element: <JuegoPage /> }, { path: '/pantalla/:id', element: <PantallaPage /> }])
}
function abrir(e: EstadoDeJuego, ruta = '/eventos/5/juego', usuario = meOperador) {
  server.use(
    http.get('/api/eventos/5/juego', () => HttpResponse.json(e)),
    http.get('/api/eventos/5/juego/completos', () => HttpResponse.json({ total: 1, a_uno: 3, hojas: [{ hoja: 4, tabla: 1, bola: 2 }] })),
  )
  return renderConAplicacion(<App />, { ruta, usuario })
}
function alPulsar(accion: string, respuesta: () => Response) {
  const cuerpos: unknown[] = []
  server.use(http.post(`/api/eventos/5/juego/${accion}`, async ({ request }) => {
    cuerpos.push(await request.json())
    return respuesta()
  }))
  return cuerpos
}

it('lee el código tecleado, con guiones o desde el enlace del QR', () => {
  expect(leerCodigo(' abcd-2345 ')).toBe('ABCD2345')
  expect(leerCodigo('https://bingo.example/eventos/5/juego?hoja=ABCD2345')).toBe('ABCD2345')
  // El 0, el 1, la I, la L y la O no se usan en los códigos.
  for (const malo of ['', 'ABCD234', 'ABCD2340', 'ABCD234I', 'ABCD23456']) expect(leerCodigo(malo)).toBeNull()
  expect(nombreDeJuego(0, [llena])).toBe('Todas las tablas')
})

it('saca un número al azar o marca el del bombo diciendo cuántos iban', async () => {
  const cuerpos = alPulsar('cantar', () => HttpResponse.json(estado({ ...partida, bolas: [7, 22, 75] })))
  const { user } = abrir(estado(partida))
  await user.click(await screen.findByRole('button', { name: 'Sacar número' }))
  await waitFor(() => expect(screen.getByRole('status', { name: 'Último número' })).toHaveTextContent('O75'))
  // Lo ya cantado deja de ser un botón: no se puede marcar dos veces.
  expect(screen.queryByRole('button', { name: 'Marcar B 7' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Marcar B 3' }))
  await waitFor(() => expect(cuerpos).toEqual([
    { partida: 9, numero: 0, cantadas: 2 },
    { partida: 9, numero: 3, cantadas: 3 },
  ]))
})

it('enseña el motivo cuando el servidor rechaza el número', async () => {
  alPulsar('cantar', () => HttpResponse.json({ error: { codigo: 'partida_cambio', mensaje: 'La partida cambió en otro equipo.' } }, { status: 409 }))
  const { user } = abrir(estado(partida))
  await user.click(await screen.findByRole('button', { name: 'Sacar número' }))
  expect(await screen.findByText('La partida cambió en otro equipo.')).toBeInTheDocument()
})

it('comprueba un cartón desde el QR y solo deja anotar la tabla completa', async () => {
  const numeros = Array.from({ length: 25 }, (_, i) => (i === 12 ? 0 : (i % 5) * 15 + Math.floor(i / 5) + 1))
  server.use(http.get('/api/eventos/5/juego/hoja/ABCD2345', () => HttpResponse.json({
    hoja: 4, codigo: 'ABCD2345',
    tablas: [{ tabla: 1, numeros, faltan: [], bola: 2, ganador: false }, { tabla: 2, numeros, faltan: [61], bola: 0, ganador: false }],
  })))
  const cuerpos = alPulsar('premiar', () => HttpResponse.json(estado({ ...partida, ganadores: [{ hoja: 4, tabla: 1, bola: 2 }] })))
  const { user } = abrir(estado({ ...partida, tabla: 0 }), '/eventos/5/juego?hoja=ABCD2345')
  const incompleta = await screen.findByRole('article', { name: 'Tabla 2' })
  expect(within(incompleta).getByText('Falta: O 61')).toBeInTheDocument()
  expect(within(incompleta).queryByRole('button')).not.toBeInTheDocument()
  await user.click(within(screen.getByRole('article', { name: 'Tabla 1' })).getByRole('button', { name: 'Anotar como ganador' }))
  expect(await screen.findByRole('heading', { name: 'Ganadores' })).toBeInTheDocument()
  expect(cuerpos).toEqual([{ partida: 9, codigo: 'ABCD2345', tabla: 1 }])
})

it('avisa de un código que no es de este bingo', async () => {
  server.use(http.get('/api/eventos/5/juego/hoja/ABCD2345', () => HttpResponse.json({ error: { codigo: 'no_encontrado', mensaje: 'No existe.' } }, { status: 404 })))
  const { user } = abrir(estado(partida))
  await user.type(await screen.findByLabelText('Código de la hoja'), 'abc')
  await user.click(screen.getByRole('button', { name: 'Comprobar' }))
  expect(screen.getByText(/tiene 8 letras y números/)).toBeInTheDocument()
  await user.clear(screen.getByLabelText('Código de la hoja'))
  await user.type(screen.getByLabelText('Código de la hoja'), 'abcd2345')
  await user.click(screen.getByRole('button', { name: 'Comprobar' }))
  expect(await screen.findByText('El código ABCD2345 no es de ninguna hoja de este bingo.')).toBeInTheDocument()
})

it('propone la tabla que sigue a la última jugada', async () => {
  const cuerpos = alPulsar('abrir', () => HttpResponse.json(estado({ ...partida, id: 10, numero: 2, tabla: 2, bolas: [] })))
  const { user } = abrir(estado({ ...partida, abierta: false }))
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  await waitFor(() => expect(cuerpos).toEqual([{ tabla: 2 }]))
})

it('quien solo puede ver sigue el juego sin poder tocarlo', async () => {
  abrir(estado(partida), undefined, crearMe({ permisos: ['eventos:ver'] }))
  expect(await screen.findByRole('status', { name: 'Último número' })).toHaveTextContent('I22')
  expect(screen.queryByRole('button', { name: /Sacar|Anular|Cerrar partida|Marcar/ })).not.toBeInTheDocument()
})

it('la pantalla del público no cuenta cuántos cartones están completos', async () => {
  abrir(estado({ ...partida, ganadores: [{ hoja: 4, tabla: 1, bola: 2 }] }), '/pantalla/5')
  expect(await screen.findByText('¡BINGO! Hoja 00004')).toBeInTheDocument()
  expect(screen.getByRole('status', { name: 'Último número' })).toHaveTextContent('I22')
  expect(screen.queryByText(/A un número|Cartones completos/)).not.toBeInTheDocument()
})
