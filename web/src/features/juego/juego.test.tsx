import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useRoutes } from 'react-router'
import { crearMe, meOperador } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { server } from '@/test/server'
import { JuegoPage, JugarPage, PantallaPage } from '.'
import type { EstadoDeJuego, Partida } from './api'
import { leerHoja, nombreDeJuego } from './bolas'
import { conCentro } from '@/features/eventos/figuras'
import { comoSeGana, leSirve, LIBRE, MODALIDADES, seJuega } from './modalidades'

const llena = '1111111111110111111111111'
const partida: Partida = {
  id: 9, numero: 1, modalidad: 'llena', sigue: '', tablas: [1], hoja_desde: 1, hoja_hasta: 10, bolas: [7, 22], abierta: true, creada_en: '2027-01-02T19:00:00Z', cerrada_en: null, ganadores: [],
}
const estado = (p: Partida | null, evento: Partial<EstadoDeJuego['evento']> = {}): EstadoDeJuego => ({
  evento: { id: 5, titulo: 'Bingo de prueba', subtitulo: '', color: '#1e3a5f', tablas_por_hoja: 2, figuras: [llena, llena], archivado: false, terminado: false, sin_rotulo: false, hojas: 10, primera_hoja: 1, ultima_hoja: 10, ...evento },
  partida: p, anteriores: [],
})

function App() {
  return useRoutes([{ path: '/eventos/:id/juego', element: <JuegoPage /> }, { path: '/jugar/:id', element: <JuegoPage /> }, { path: '/jugar', element: <JugarPage /> }, { path: '/pantalla/:id', element: <PantallaPage /> }])
}
function abrir(e: EstadoDeJuego, ruta = '/eventos/5/juego', usuario = meOperador) {
  server.use(
    http.get('/api/eventos/5/juego', () => HttpResponse.json(e)),
    http.get('/api/eventos/5/juego/completos', () => HttpResponse.json({ total: 1, a_uno: 3, faltan: 0, cercanos: 1, hojas: [{ hoja: 4, tabla: 1, bola: 2 }] })),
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

it('lee el número, el código o el enlace del QR', () => {
  expect(leerHoja('00079')).toBe('79')
  expect(leerHoja('00079-2')).toBe('79')
  expect(leerHoja('2345-6789')).toBe('23456789')
  expect(leerHoja(' abcd-2345 ')).toBe('ABCD2345')
  expect(leerHoja('https://bingo.example/eventos/5/juego?hoja=ABCD2345')).toBe('ABCD2345')
  // El 0, el 1, la I, la L y la O no se usan en los códigos.
  for (const malo of ['', '12345678', 'ABCD234', 'ABCD2340', 'ABCD234I', 'ABCD23456']) expect(leerHoja(malo)).toBeNull()
  expect(nombreDeJuego({ tablas: [1, 2], modalidad: 'llena', sigue: '' }, { figuras: [llena, llena], sin_rotulo: false })).toBe('Todas las tablas')
  expect(nombreDeJuego({ tablas: [1, 2, 4], modalidad: 'llena', sigue: '' }, { figuras: [llena, llena, llena, llena], sin_rotulo: false })).toBe('Tablas 1, 2 y 4')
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

it('dice qué tabla ganó y solo la enseña al público si quien dirige lo decide', async () => {
  const anotados = alPulsar('premiar', () => HttpResponse.json(estado({ ...partida, ganadores: [{ hoja: 4, tabla: 1, bola: 2 }] })))
  const quitados = alPulsar('quitar-premio', () => HttpResponse.json(estado(partida)))
  const { user } = abrir(estado(partida))
  const aviso = await screen.findByRole('region', { name: 'Tablas ganadoras' })
  expect(aviso).toHaveTextContent('¡Hay ganador! Con la bola n.º 2')
  expect(within(aviso).getByText('Tabla 4-1')).toBeInTheDocument()
  expect(anotados).toEqual([])
  await user.click(within(aviso).getByRole('button', { name: 'Mostrar al público: Tabla 4-1' }))
  await user.click(await screen.findByRole('button', { name: 'Quitar de la pantalla: Tabla 4-1' }))
  await waitFor(() => expect(quitados).toEqual([{ partida: 9, hoja: 4, tabla: 1 }]))
  expect(anotados).toEqual([{ partida: 9, hoja: 4, tabla: 1 }])
})

it('cuenta lo que falta mientras nadie completa', async () => {
  abrir(estado(partida))
  server.use(http.get('/api/eventos/5/juego/completos', () => HttpResponse.json({ total: 0, a_uno: 0, faltan: 3, cercanos: 2, hojas: [] })))
  const aviso = await screen.findByText(/para tener un ganador/)
  expect(aviso).toHaveTextContent('Faltan 3 números para tener un ganador (2 tablas a esa distancia)')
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
    hoja: 4, codigo: 'ABCD2345', en_juego: true,
    tablas: [{ tabla: 1, numeros, faltan: [], quedan: 0, bola: 2, ganador: false }, { tabla: 2, numeros, faltan: [61], quedan: 1, bola: 0, ganador: false }],
  })))
  const cuerpos = alPulsar('premiar', () => HttpResponse.json(estado({ ...partida, ganadores: [{ hoja: 4, tabla: 1, bola: 2 }] })))
  const { user } = abrir(estado({ ...partida, tablas: [1, 2] }), '/eventos/5/juego?hoja=ABCD2345')
  const incompleta = await screen.findByRole('article', { name: 'Tabla 2' })
  expect(within(incompleta).getByText('Falta: O 61')).toBeInTheDocument()
  expect(within(incompleta).queryByRole('button')).not.toBeInTheDocument()
  await user.click(within(screen.getByRole('article', { name: 'Tabla 1' })).getByRole('button', { name: 'Anotar y mostrar al público' }))
  expect(await screen.findByRole('heading', { name: 'Ganadores' })).toBeInTheDocument()
  expect(cuerpos).toEqual([{ partida: 9, codigo: 'ABCD2345', tabla: 1 }])
})

it('comprueba por el número impreso y avisa si no existe', async () => {
  server.use(http.get('/api/eventos/5/juego/hoja/79', () => HttpResponse.json({ error: { codigo: 'no_encontrado', mensaje: 'No existe.' } }, { status: 404 })))
  const { user } = abrir(estado(partida))
  await user.type(await screen.findByLabelText('Número de tabla'), 'abc')
  await user.click(screen.getByRole('button', { name: 'Comprobar' }))
  expect(screen.getByText(/Escribe el número que sale impreso/)).toBeInTheDocument()
  await user.clear(screen.getByLabelText('Número de tabla'))
  await user.type(screen.getByLabelText('Número de tabla'), '00079')
  await user.click(screen.getByRole('button', { name: 'Comprobar' }))
  expect(await screen.findByText('No hay ninguna hoja «79» en este bingo.')).toBeInTheDocument()
})

it('propone la tabla que sigue a la última jugada', async () => {
  const cuerpos = alPulsar('abrir', () => HttpResponse.json(estado({ ...partida, id: 10, numero: 2, tablas: [2], bolas: [] })))
  const { user } = abrir(estado({ ...partida, abierta: false }))
  await user.click(await screen.findByRole('button', { name: 'Empezar' }))
  await waitFor(() => expect(cuerpos).toEqual([{ modalidad: 'llena', sigue: '', tablas: [2], desde: 1, hasta: 10 }]))
})

it('inicia una jugada desde su apartado eligiendo bingo, tablas y hojas', async () => {
  const cuerpos = alPulsar('abrir', () => HttpResponse.json(estado({ ...partida, bolas: [] })))
  server.use(http.get('/api/eventos', () => HttpResponse.json({
    items: [{ id: 6, titulo: 'Sin hojas', hojas: 0 }, { id: 5, titulo: 'Bingo de prueba', hojas: 10 }], page: 1, page_size: 100, total: 2,
  })))
  const { user } = abrir(estado(null), '/jugar')
  // Solo se ofrecen los bingos que ya tienen hojas.
  expect(await screen.findByLabelText('Bingo')).toHaveTextContent(/^Bingo de prueba$/)
  await user.click(await screen.findByRole('checkbox', { name: /Tabla 2/ }))
  await user.click(screen.getByRole('radio', { name: /Quina/ }))
  await user.clear(screen.getByLabelText('Hasta la hoja'))
  await user.type(screen.getByLabelText('Hasta la hoja'), '4')
  await user.click(screen.getByRole('button', { name: 'Empezar' }))
  await waitFor(() => expect(cuerpos).toEqual([{ modalidad: 'quina', sigue: '', tablas: [1, 2], desde: 1, hasta: 4 }]))
  // Ya empezada, lleva al tablero.
  expect(await screen.findByRole('button', { name: 'Sacar número' })).toBeInTheDocument()
})

it('solo ofrece las formas de ganar que caben en las tablas elegidas', async () => {
  const equis = '1000101010000000101010001'
  expect((['llena', 'quina', 'cruz', 'loco'] as const).map((m) => seJuega(m, equis))).toEqual([true, false, false, true])
  expect(seJuega('quina', conCentro(equis, true))).toBe(true)
  expect(MODALIDADES.every((m) => seJuega(m.clave, llena))).toBe(true)
  const { user } = abrir(estado(null, { figuras: [llena, equis] }))
  const cruz = await screen.findByRole('radio', { name: /Cruz/ })
  await user.click(cruz)
  expect(screen.getByRole('button', { name: 'Empezar' })).toBeEnabled()
  await user.click(screen.getByRole('checkbox', { name: /Tabla 2/ }))
  expect(cruz).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Empezar' })).toBeDisabled()
})

it('el dibujo y el aviso siguen lo que lleva el centro de las tablas elegidas', async () => {
  for (const m of MODALIDADES) {
    expect([...comoSeGana(m.clave, [conCentro(llena, false)]).dibujo].findIndex((c) => c === LIBRE)).toBe(12)
    expect(comoSeGana(m.clave, [conCentro(llena, true)]).dibujo).not.toContain(LIBRE)
  }
  const { user } = abrir(estado(null, { figuras: [conCentro(llena, true), conCentro(llena, false)] }))
  expect(await screen.findByRole('radio', { name: /Quina/ })).toBeInTheDocument()
  expect(screen.queryByText(/las líneas que pasan por él no valen/)).not.toBeInTheDocument()
  await user.click(screen.getByRole('checkbox', { name: /Tabla 2/ }))
  expect(screen.getByText(/las líneas que pasan por él no valen/)).toBeInTheDocument()
})

it('si la hoja es una sola tabla, se nombra por su número y sus partes son cuadros', async () => {
  const ganada = { ...partida, ganadores: [{ hoja: 4, tabla: 1, bola: 2 }] }
  const { unmount } = abrir(estado(ganada, { sin_rotulo: true }), '/pantalla/5')
  expect(await screen.findByText('¡BINGO GANADOR! Tabla 4')).toBeInTheDocument()
  expect(screen.getByText(/Jugada 1 · Cuadro 1 · Tabla llena/)).toBeInTheDocument()
  unmount()
  abrir(estado({ ...ganada, tablas: [1, 2] }, { sin_rotulo: true }))
  expect(await screen.findByRole('button', { name: 'Quitar de la pantalla: Tabla 4, cuadro 1' })).toBeInTheDocument()
  expect(screen.getByText('Todos los cuadros')).toBeInTheDocument()
})

it('con una sola tabla por hoja, la ganadora es su número en entero', async () => {
  abrir(estado({ ...partida, ganadores: [{ hoja: 2, tabla: 1, bola: 2 }] }, { figuras: [llena], tablas_por_hoja: 1 }), '/pantalla/5')
  expect(await screen.findByText('¡BINGO GANADOR! Tabla 2')).toBeInTheDocument()
})

it('el bingo loco pide con qué seguir y lo dice cuando nadie tuvo los 5 primeros', async () => {
  const cuerpos = alPulsar('abrir', () => HttpResponse.json(estado(partida)))
  const { user, unmount } = abrir(estado(null))
  expect(screen.queryByText(/se sigue con/)).not.toBeInTheDocument()
  await user.click(await screen.findByRole('radio', { name: /Bingo loco/ }))
  const grupo = screen.getByRole('group', { name: /se sigue con/ })
  expect(within(grupo).getByRole('radio', { name: 'Quina' })).toBeChecked()
  await user.click(within(grupo).getByRole('radio', { name: 'Tabla llena' }))
  await user.click(screen.getByRole('button', { name: 'Empezar' }))
  await waitFor(() => expect(cuerpos).toMatchObject([{ modalidad: 'loco', sigue: 'llena' }]))
  unmount()
  const loco: Partida = { ...partida, modalidad: 'loco', sigue: 'quina', bolas: [1, 2, 3, 4, 5] }
  const publica = abrir(estado(loco), '/pantalla/5')
  expect(await screen.findByText(/los 5 primeros números.*Si nadie los tiene, se sigue con quina/)).toBeInTheDocument()
  publica.unmount()
  const despues = abrir(estado({ ...loco, bolas: [1, 2, 3, 4, 5, 6] }), '/pantalla/5')
  expect(await screen.findByText(/^Ahora se juega quina\. Gana la primera línea/)).toBeInTheDocument()
  despues.unmount()
  expect(leSirve(loco, [1, 2, 3, 4, 5, 9])).toBe('loco')
  expect(leSirve(loco, [1, 2, 3, 4, 9])).toBe('quina')
})

it('el tablero vuelve a «Iniciar jugada», también si se entró por el bingo', async () => {
  abrir(estado(partida))
  expect(await screen.findByRole('link', { name: 'Volver a iniciar jugada' })).toHaveAttribute('href', '/jugar?bingo=5')
})

it('termina el bingo con una sola jugada y se puede continuar', async () => {
  const fin = estado({ ...partida, abierta: false }, { terminado: true })
  const terminados = alPulsar('terminar', () => HttpResponse.json(fin))
  const continuados = alPulsar('continuar', () => HttpResponse.json(estado({ ...partida, abierta: false })))
  const { user } = abrir(estado({ ...partida, abierta: false }))
  await user.click(await screen.findByRole('button', { name: 'Terminar el bingo' }))
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Terminar el bingo' }))
  await user.click(await screen.findByRole('button', { name: 'Continuar el bingo' }))
  expect(await screen.findByRole('button', { name: 'Empezar' })).toBeInTheDocument()
  expect([terminados, continuados]).toEqual([[{ partida: 9 }], [{ partida: 9 }]])
})

it('no deja empezar sin ninguna tabla', async () => {
  const { user } = abrir(estado(null))
  await user.click(await screen.findByRole('checkbox', { name: /Tabla 1/ }))
  expect(screen.getByRole('button', { name: 'Empezar' })).toBeDisabled()
})

it('quien solo puede ver sigue el juego sin poder tocarlo', async () => {
  abrir(estado(partida), undefined, crearMe({ permisos: ['eventos:ver'] }))
  expect(await screen.findByRole('status', { name: 'Último número' })).toHaveTextContent('I22')
  expect(screen.queryByRole('button', { name: /Sacar|Anular|Cerrar jugada|Marcar/ })).not.toBeInTheDocument()
})

it('la pantalla del público no cuenta cuántos cartones están completos', async () => {
  abrir(estado({ ...partida, ganadores: [{ hoja: 4, tabla: 1, bola: 2 }] }), '/pantalla/5')
  expect(await screen.findByText('¡BINGO GANADOR! Tabla 4-1')).toBeInTheDocument()
  expect(screen.getByRole('status', { name: 'Último número' })).toHaveTextContent('I22')
  expect(screen.queryByText(/A un número|Cartones completos/)).not.toBeInTheDocument()
})
