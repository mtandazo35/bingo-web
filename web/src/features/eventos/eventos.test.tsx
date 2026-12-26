import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useRoutes } from 'react-router'
import { meOperador, crearMe } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { server } from '@/test/server'
import { eventosRoutes } from '.'
import { reducirImagen } from './imagen'
import { ajustarFiguras } from './figuras'
import { ENCABEZADO_NORMAL } from './papel'
import type { Evento } from './tipos'
import { VistaHoja } from './VistaHoja'

// jsdom no tiene lienzo: la reducción de verdad se comprueba en el navegador.
vi.mock('./imagen', () => ({ reducirImagen: vi.fn() }))

const evento: Evento = {
  id: 5, titulo: 'Bingo de prueba', subtitulo: '', organizador: '', lugar: 'Cancha', fecha: '2027-01-02', hora: '14:00',
  valor: '$ 2,00', nota: '', centro: '', premios: ['Canasta'], color: '#1e3a5f', tablas_por_hoja: 2,
  figuras: ajustarFiguras([], 2), numero_inicial: 1, numeros_iguales: false, encabezado: ENCABEZADO_NORMAL, imagenes: [], archivado: false, hojas: 0, ultimo_numero: 0,
  creado_en: '2026-12-24T12:00:00Z', actualizado_en: '2026-12-24T12:00:00Z',
}

function App() {
  return useRoutes([{ path: '/eventos', children: eventosRoutes }])
}
const abrir = (ruta: string, usuario = meOperador) => renderConAplicacion(<App />, { ruta, usuario })
const conEvento = (e: Evento) => server.use(http.get('/api/eventos/5', () => HttpResponse.json(e)))

it('lista los bingos y busca en el servidor', async () => {
  const pedidos: string[] = []
  server.use(
    http.get('/api/eventos', ({ request }) => {
      pedidos.push(new URL(request.url).search)
      return HttpResponse.json({ items: [evento], page: 1, page_size: 20, total: 1 })
    }),
  )
  const { user } = abrir('/eventos')
  expect(await screen.findByRole('link', { name: 'Bingo de prueba' })).toHaveAttribute('href', '/eventos/5')
  await user.type(screen.getByLabelText('Buscar bingos'), 'cancha')
  await waitFor(() => expect(pedidos.at(-1)).toContain('q=cancha'))
})

it('crea un bingo con una figura por tabla y los premios sin líneas vacías', async () => {
  let cuerpo: Record<string, unknown> = {}
  server.use(
    http.post('/api/eventos', async ({ request }) => {
      cuerpo = (await request.json()) as Record<string, unknown>
      return HttpResponse.json(evento, { status: 201 })
    }),
  )
  conEvento(evento)
  const { user } = abrir('/eventos/nuevo')
  await user.type(screen.getByLabelText('Título'), 'Mi bingo')
  await user.selectOptions(screen.getByLabelText('Tablas por hoja'), '2')
  // Al principio hay una sola figura para todas; se pide elegir la de cada una.
  expect(screen.queryByLabelText('Tabla 2')).not.toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('Figura'), 'Elegir la de cada tabla')
  await user.selectOptions(screen.getByLabelText('Tabla 2'), 'Letra X')
  // El texto del centro se ve en cada tabla del editor y en la vista previa.
  await user.type(screen.getByLabelText('Texto del centro'), 'MAAT')
  expect(screen.getAllByText('MAAT')).toHaveLength(4)
  await user.type(screen.getByLabelText('Premios'), 'Uno{Enter}{Enter}Dos')
  await user.click(screen.getByRole('button', { name: 'Crear bingo' }))
  expect(await screen.findByRole('heading', { name: 'Bingo de prueba' })).toBeInTheDocument()
  expect(cuerpo).toMatchObject({ titulo: 'Mi bingo', tablas_por_hoja: 2, premios: ['Uno', 'Dos'] })
  expect(cuerpo.figuras).toEqual([ajustarFiguras([], 1)[0], '1000101010000000101010001'])
})

it('muestra el error del servidor en su campo', async () => {
  server.use(
    http.post('/api/eventos', () =>
      HttpResponse.json({ error: { codigo: 'validacion', mensaje: 'Hay datos que corregir.', campos: { lugar: 'Muy largo.' } } }, { status: 422 }),
    ),
  )
  const { user } = abrir('/eventos/nuevo')
  await user.type(screen.getByLabelText('Título'), 'x')
  await user.click(screen.getByRole('button', { name: 'Crear bingo' }))
  expect(await screen.findByText('Muy largo.')).toBeInTheDocument()
  expect(screen.getByLabelText('Lugar')).toHaveFocus()
})

it('genera hojas y ofrece el rango completo para imprimir', async () => {
  conEvento(evento)
  server.use(
    http.post('/api/eventos/5/hojas', async ({ request }) => {
      const { cantidad } = (await request.json()) as { cantidad: number }
      return HttpResponse.json({ ...evento, hojas: cantidad, ultimo_numero: cantidad }, { status: 201 })
    }),
  )
  server.use(http.get('/api/eventos/5/revision', () => HttpResponse.json({ hojas: 300, tablas: 600, copias: 0, repetidas: 0, mal_formadas: 0, lista: [] })))
  const { user } = abrir('/eventos/5')
  const campo = await screen.findByLabelText('Cantidad')
  await user.clear(campo)
  await user.type(campo, '300')
  await user.click(screen.getByRole('button', { name: 'Generar' }))
  expect(await screen.findByLabelText('Hasta la hoja')).toHaveValue(300)
  expect(screen.getByLabelText('Desde la hoja')).toHaveValue(1)
  expect(screen.getByText('600 cartones')).toBeInTheDocument()
  // Al generar se comprueba solo que nada se repite.
  expect(await screen.findByText(/600 tablas comparadas entre sí y ninguna se repite/)).toBeInTheDocument()
})

it('con hojas generadas bloquea la forma de las tablas pero no los textos', async () => {
  conEvento({ ...evento, hojas: 10, ultimo_numero: 10 })
  abrir('/eventos/5/editar')
  expect(await screen.findByLabelText('Tablas por hoja')).toBeDisabled()
  expect(screen.getByLabelText('Todas las tablas')).toBeDisabled()
  expect(screen.getByLabelText('Números de las tablas')).toBeDisabled()
  expect(screen.getByLabelText('Título')).toBeEnabled()
})

it('consulta una hoja y enseña su código', async () => {
  conEvento({ ...evento, hojas: 10, ultimo_numero: 10 })
  const c = Array.from({ length: 25 }, (_, i) => (i === 12 ? 0 : (i % 5) * 15 + Math.floor(i / 5) + 1))
  server.use(http.get('/api/eventos/5/hojas/7', () => HttpResponse.json({ numero: 7, codigo: 'ABCD2345', cartones: [c, c] })))
  const { user } = abrir('/eventos/5')
  await user.type(await screen.findByLabelText('Hoja n.º'), '7')
  await user.click(screen.getByRole('button', { name: 'Ver hoja' }))
  expect(await screen.findByText('ABCD2345')).toBeInTheDocument()
  expect(within(screen.getByRole('img', { name: 'Hoja 7' })).getByText('Hoja N.º 00007')).toBeInTheDocument()
})

it('quien solo puede ver no recibe acciones de gestión', async () => {
  conEvento(evento)
  abrir('/eventos/5', crearMe({ permisos: ['eventos:ver'] }))
  expect(await screen.findByRole('heading', { name: 'Bingo de prueba' })).toBeInTheDocument()
  for (const n of ['Generar', 'Duplicar', 'Archivar', 'Eliminar']) {
    expect(screen.queryByRole('button', { name: n })).not.toBeInTheDocument()
  }
})

it('avisa de las tablas repetidas y dice cuáles son', async () => {
  conEvento({ ...evento, hojas: 10, ultimo_numero: 10 })
  server.use(http.get('/api/eventos/5/revision', () =>
    HttpResponse.json({ hojas: 10, tablas: 20, copias: 0, repetidas: 1, mal_formadas: 0, lista: [{ hoja: 9, tabla: 2, otra_hoja: 3, otra_tabla: 1 }] })))
  const { user } = abrir('/eventos/5')
  await user.click(await screen.findByRole('button', { name: 'Comprobar todas las tablas' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('No imprimas estas hojas')
  expect(screen.getByText('Hoja 9, tabla 2: igual que la hoja 3, tabla 1')).toBeInTheDocument()
})

it('guarda números iguales, centro con número, estilo e imágenes con su lugar', async () => {
  let cuerpo: Record<string, unknown> = {}
  server.use(http.put('/api/eventos/5', async ({ request }) => {
    cuerpo = (await request.json()) as Record<string, unknown>
    return HttpResponse.json(evento)
  }))
  conEvento({ ...evento, imagenes: [{ id: 8, lugar: 'izquierda', tabla: 0, tamano: 'normal' }] })
  vi.mocked(reducirImagen).mockResolvedValueOnce('AAAA').mockResolvedValueOnce('BBBB')
  const { user } = abrir('/eventos/5/editar')
  await user.selectOptions(await screen.findByLabelText('Números de las tablas'), 'Los mismos en todas')
  await user.selectOptions(screen.getByLabelText('Casilla del centro'), 'Un número')
  expect(screen.queryByLabelText('Texto del centro')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Todas las tablas')).toHaveDisplayValue('Llena todo, sin LIBRE')
  await user.selectOptions(screen.getByLabelText('Alineación'), 'Derecha')
  await user.selectOptions(screen.getByLabelText('Título: tamaño'), 'Grande')
  expect(screen.getByTitle(/código QR/)).toBeInTheDocument()
  await user.click(screen.getByRole('checkbox', { name: /Imprimir el código QR/ }))
  expect(screen.queryByTitle(/código QR/)).not.toBeInTheDocument()
  await user.upload(screen.getByLabelText('Archivos de imagen'), [new File(['a'], 'a.png', { type: 'image/png' }), new File(['b'], 'b.jpg', { type: 'image/jpeg' })])
  const nueva = await screen.findByRole('listitem', { name: 'Imagen 2' })
  await user.selectOptions(within(nueva).getByLabelText('Lugar'), 'Sobre las tablas')
  await user.selectOptions(within(nueva).getByLabelText('En qué tabla'), 'Tabla 2')
  await user.click(screen.getByRole('button', { name: 'Subir la imagen 3' }))
  await user.click(screen.getByRole('button', { name: 'Quitar la imagen 1' }))
  await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await waitFor(() => expect(cuerpo).toMatchObject({
    numeros_iguales: true,
    figuras: ['1'.repeat(25), '1'.repeat(25)],
    encabezado: { ...ENCABEZADO_NORMAL, alineacion: 'derecha', titulo_tamano: 'grande', sin_qr: true },
  }))
  expect(cuerpo.imagenes).toEqual([
    { imagen: 'BBBB', lugar: 'izquierda', tabla: 0, tamano: 'normal' },
    { imagen: 'AAAA', lugar: 'tabla', tabla: 2, tamano: 'normal' },
  ])
})

it('sin rótulo, el número sale una sola vez arriba', () => {
  const datos = { ...evento, encabezado: { ...ENCABEZADO_NORMAL, sin_rotulo: true } }
  renderConAplicacion(<VistaHoja datos={datos} eventoId={5} hoja={{ numero: 7, codigo: 'ABCD2345', cartones: [Array<number>(25).fill(1), Array<number>(25).fill(2)] }} />, { ruta: '/' })
  expect(screen.getByText('Tabla N.º 00007')).toBeInTheDocument()
  expect(screen.queryByText('Tabla 1')).not.toBeInTheDocument()
  expect(screen.queryByText('N.º 00007-1')).not.toBeInTheDocument()
})

it('con números iguales no caben dos figuras distintas sin elegirlo', async () => {
  conEvento({ ...evento, figuras: [evento.figuras[0], '1000101010000000101010001'] })
  const { user } = abrir('/eventos/5/editar')
  // Un bingo guardado con figuras distintas las enseña todas; al pedir una sola, manda la primera.
  expect(await screen.findByLabelText('Tabla 2')).toHaveDisplayValue('Letra X')
  await user.selectOptions(screen.getByLabelText('Figura'), 'La misma en todas las tablas')
  expect(screen.getByLabelText('Todas las tablas')).toHaveDisplayValue('Tabla llena')
})

it('elimina un bingo desde la lista; con hojas avisa de lo que se pierde', async () => {
  let borrado = false
  server.use(
    http.get('/api/eventos', () => HttpResponse.json({ items: borrado ? [] : [{ ...evento, hojas: 10 }], page: 1, page_size: 20, total: borrado ? 0 : 1 })),
    http.delete('/api/eventos/5', () => {
      borrado = true
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = abrir('/eventos')
  expect(await screen.findByRole('link', { name: 'Editar: Bingo de prueba' })).toHaveAttribute('href', '/eventos/5/editar')
  await user.click(screen.getByRole('button', { name: 'Eliminar: Bingo de prueba' }))
  expect(screen.getByText(/Se borrarán también sus 10 hojas/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Eliminar' }))
  expect(await screen.findByText('Todavía no hay bingos')).toBeInTheDocument()
})
