import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useRoutes } from 'react-router'
import { errorApi, renderizarPantalla, simularPantallaCompacta, ubicacionActual } from '@/test/soporte'
import { server } from '@/test/server'
import { accesosRoutes, auditoriaRoutes } from '.'
import type { Acceso, Cambio } from './api'
import { equipo, lineasDeDetalle } from './textos'

const editado: Cambio = {
  id: 2, actor_id: 1, actor_nombre: 'Ana Pérez', accion: 'evento_editado', objetivo_tipo: 'evento', objetivo_id: 7,
  objetivo_nombre: 'Gran bingo', objetivo_existe: true, ip: '192.0.2.1', creado_en: '2026-12-25T03:00:00Z',
  detalle: { antes: { titulo: 'Bingo', lugar: 'Sala', figuras: ['1'] }, despues: { titulo: 'Gran bingo', lugar: 'Sala', figuras: ['0'] } },
}
const eliminado: Cambio = {
  ...editado, id: 1, actor_id: null, actor_nombre: '', accion: 'evento_eliminado', objetivo_nombre: 'Viejo', objetivo_existe: false,
  detalle: { titulo: 'Viejo', hojas: 3 },
}
const revocada: Acceso = {
  id: 5, correo: 'luis@ejemplo.test', usuario_id: 2, nombre: 'Luis Gómez', resultado: 'sesion_revocada', motivo: 'clave_fijada',
  ip: '192.0.2.4', user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537 Edg/140', creado_en: '2026-12-25T03:00:00Z',
}
const pagina = <T,>(items: T[], total = items.length) => ({ items, page: 1, page_size: 20, total })

function App() {
  return useRoutes([{ path: '/auditoria', children: auditoriaRoutes }, { path: '/accesos', children: accesosRoutes }])
}
const abrir = (ruta: string) => renderizarPantalla(<App />, { ruta })

let pedidos: URLSearchParams[]
beforeEach(() => {
  pedidos = []
  server.use(
    http.get('/api/auditoria', ({ request }) => {
      pedidos.push(new URL(request.url).searchParams)
      return HttpResponse.json(pagina([editado, eliminado], 45))
    }),
    http.get('/api/accesos', ({ request }) => {
      pedidos.push(new URL(request.url).searchParams)
      return HttpResponse.json(pagina([revocada]))
    }),
  )
})

it('enseña cada cambio y abre solo lo que varió', async () => {
  const { user } = abrir('/auditoria')
  expect(await screen.findByRole('link', { name: 'Gran bingo' })).toHaveAttribute('href', '/eventos/7')
  // Lo eliminado no enlaza a ninguna ficha, y sin actor lo hizo el sistema.
  expect(screen.queryByRole('link', { name: 'Viejo' })).not.toBeInTheDocument()
  expect(screen.getByText('Sistema')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Bingo editado' }))
  const modal = screen.getByRole('dialog', { name: 'Bingo editado' })
  expect(within(modal).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['TítuloBingo → Gran bingo', 'Figurasmodificadas'])
  // Las 03:00 UTC del 25 son las 22:00 del 24 en Ecuador.
  expect(within(modal).getByText(/24 dic 2026.*22:00/)).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('filtra en el servidor, vuelve a la primera página y quita la acción que ya no encaja', async () => {
  const { user } = abrir('/auditoria?page=2&accion=usuario_creado')
  await screen.findByRole('link', { name: 'Gran bingo' })
  expect(pedidos[0]?.toString()).toBe('page=2&page_size=20&accion=usuario_creado')
  await user.selectOptions(screen.getByLabelText('Objeto'), 'Bingos')
  await waitFor(() => expect(pedidos.at(-1)?.toString()).toBe('page=1&page_size=20&tipo=evento'))
  expect(within(screen.getByLabelText('Acción')).queryByRole('option', { name: 'Cuenta creada' })).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Desde'), '2026-12-01')
  await waitFor(() => expect(pedidos.at(-1)?.get('desde')).toBe('2026-12-01'))
  await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
  await waitFor(() => expect(ubicacionActual()).toBe('/auditoria'))
})

it('no manda al servidor lo que la URL trae mal', async () => {
  abrir('/auditoria?tipo=otro&accion=x&desde=ayer&page=abc')
  await screen.findByRole('link', { name: 'Gran bingo' })
  expect(pedidos[0]?.toString()).toBe('page=1&page_size=20')
})

it('enseña los accesos con su motivo y su equipo', async () => {
  const { user } = abrir('/accesos')
  expect(await screen.findByText('Sesión cerrada')).toBeInTheDocument()
  expect(screen.getByText('Un administrador cambió la contraseña')).toBeInTheDocument()
  expect(screen.getByText('Edge en Windows')).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('Resultado'), 'Intentos fallidos')
  await waitFor(() => expect(pedidos.at(-1)?.get('resultado')).toBe('fallidos'))
})

it('distingue vacío, vacío con filtros y error', async () => {
  let respuesta = () => HttpResponse.json(pagina([])) as Response
  server.use(http.get('/api/accesos', () => respuesta()))
  const { user } = abrir('/accesos?q=nadie')
  expect(await screen.findByText('Nada coincide')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
  expect(await screen.findByText('Todavía no hay registros')).toBeInTheDocument()
  respuesta = () => errorApi(422, 'validacion', 'Revisa los campos marcados.')
  await user.selectOptions(screen.getByLabelText('Resultado'), 'Entradas')
  expect(await screen.findByText('No se pudieron cargar los registros')).toBeInTheDocument()
})

describe('en el teléfono', () => {
  let deshacer: () => void
  beforeEach(() => { deshacer = simularPantallaCompacta() })
  afterEach(() => deshacer())

  it('pasa a tarjetas y los filtros van en una hoja', async () => {
    const { user } = abrir('/auditoria?tipo=evento')
    expect(await screen.findByRole('button', { name: 'Bingo editado' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Filtros.*1 activo/ }))
    expect(screen.getByLabelText('Objeto')).toHaveValue('evento')
  })
})

it('lee todas las formas del detalle', () => {
  expect(lineasDeDetalle(null)).toEqual([])
  expect(lineasDeDetalle({ cambios: { telefono: { antes: '', despues: '099' } } })).toEqual([{ campo: 'Teléfono', antes: 'vacío', despues: '099' }])
  expect(lineasDeDetalle({ desde: 1, hasta: 30 })).toEqual([{ campo: 'Desde la hoja', despues: '1' }, { campo: 'Hasta la hoja', despues: '30' }])
  expect(lineasDeDetalle({ recortado: true, bytes: 9000 })).toHaveLength(1)
  expect(lineasDeDetalle({ antes: { premios: ['A'] }, despues: { premios: ['A', 'B'] } })).toEqual([{ campo: 'Premios', antes: 'A', despues: 'A, B' }])
})

it('reconoce el equipo', () => {
  expect(equipo('')).toBe('—')
  expect(equipo('curl/8.0')).toBe('Otro programa')
  expect(equipo('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18 Safari/604')).toBe('Safari en iOS')
  expect(equipo('Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile Safari/537')).toBe('Chrome en Android')
})
