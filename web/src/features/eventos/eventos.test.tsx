import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useRoutes } from 'react-router'
import { meOperador, crearMe } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { server } from '@/test/server'
import { eventosRoutes } from '.'
import { ajustarFiguras } from './figuras'
import type { Evento } from './tipos'

const evento: Evento = {
  id: 5, titulo: 'Bingo de prueba', subtitulo: '', organizador: '', lugar: 'Cancha', fecha: '2027-01-02', hora: '14:00',
  valor: '$ 2,00', nota: '', centro: '', premios: ['Canasta'], color: '#1e3a5f', tablas_por_hoja: 2,
  figuras: ajustarFiguras([], 2), numero_inicial: 1, archivado: false, tiene_logo: false, hojas: 0, ultimo_numero: 0,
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
  const { user } = abrir('/eventos/5')
  const campo = await screen.findByLabelText('Cantidad')
  await user.clear(campo)
  await user.type(campo, '300')
  await user.click(screen.getByRole('button', { name: 'Generar' }))
  expect(await screen.findByLabelText('Hasta la hoja')).toHaveValue(300)
  expect(screen.getByLabelText('Desde la hoja')).toHaveValue(1)
  expect(screen.getByText('600 cartones')).toBeInTheDocument()
})

it('con hojas generadas bloquea la forma de las tablas pero no los textos', async () => {
  conEvento({ ...evento, hojas: 10, ultimo_numero: 10 })
  abrir('/eventos/5/editar')
  expect(await screen.findByLabelText('Tablas por hoja')).toBeDisabled()
  expect(screen.getByLabelText('Tabla 1')).toBeDisabled()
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
  for (const n of ['Generar', 'Duplicar', 'Archivar', 'Subir logo']) {
    expect(screen.queryByRole('button', { name: n })).not.toBeInTheDocument()
  }
})
