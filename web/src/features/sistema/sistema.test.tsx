import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useRoutes } from 'react-router'
import { errorApi, renderizarPantalla } from '@/test/soporte'
import { server } from '@/test/server'
import { actualizacionRoutes, InsigniaDeVersion, VersionInstalada } from '.'
import type { Actualizacion, EstadoDelSistema } from './api'

const disponible = { version: 'v1.3.0', commit: 'abc', fecha: '2026-12-25T15:00:00Z', notas: 'Tablas movibles\n\nY más', comprobado_en: '2026-12-25T15:00:00Z', error: '' }
const alDia: EstadoDelSistema = {
  instalada: { version: 'v1.2.0', commit: 'def', fecha: '2026-12-20T15:00:00Z' }, disponible: { ...disponible, version: 'v1.2.0' },
  hay_nueva: false, actualizador: true, en_curso: null, ultima: null,
}
const conNueva: EstadoDelSistema = { ...alDia, disponible, hay_nueva: true }
const revertida: Actualizacion = {
  id: 4, version_desde: 'v1.2.0', version_hasta: 'v1.3.0', pedido_por: 1, pedido_por_nombre: 'Ana Pérez', origen: 'panel', inicio: '2026-12-25T15:00:00Z',
  fin: '2026-12-25T15:05:00Z', resultado: 'revertida', paso_fallido: 'salud', mensaje: 'La versión nueva no responde bien.', respaldo: 'copia.dump',
}

/** Recién comprobado: así la pantalla no busca sola al entrar. */
const ahora = () => new Date().toISOString()

let estado: EstadoDelSistema | null
let historial: Actualizacion[]
let pedidos: unknown[]
beforeEach(() => {
  estado = { ...alDia, disponible: { ...alDia.disponible!, comprobado_en: ahora() } }
  historial = []
  pedidos = []
  server.use(
    // `null`: el sistema se está reiniciando.
    http.get('/api/sistema/actualizacion', () => (estado === null ? new HttpResponse(null, { status: 502 }) : HttpResponse.json(estado))),
    http.get('/api/sistema/actualizacion/historial', () => HttpResponse.json({ items: historial, page: 1, page_size: 20, total: historial.length })),
    http.post('/api/sistema/actualizacion', async ({ request }) => {
      pedidos.push(await request.json())
      estado = { ...conNueva, en_curso: { desde: 'v1.2.0', hasta: 'v1.3.0', inicio: '2026-12-25T15:00:00Z', pasos: [] } }
      return HttpResponse.json({}, { status: 202 })
    }),
  )
})
function App() {
  return useRoutes([{ path: '/sistema/actualizacion', children: actualizacionRoutes }])
}
const abrir = () => renderizarPantalla(<App />, { ruta: '/sistema/actualizacion' })

it('al día no ofrece actualizar', async () => {
  abrir()
  expect(await screen.findByText('Estás al día')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Actualizar/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Historial' })).not.toBeInTheDocument()
})

it('actualiza con un aviso y un clic, enseña los pasos, aguanta el reinicio y ofrece recargar', async () => {
  estado = { ...conNueva, disponible: { ...disponible, comprobado_en: ahora() } }
  const { user } = abrir()
  expect(await screen.findByText(/Tablas movibles/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Actualizar a v1.3.0' }))
  const dialogo = screen.getByRole('alertdialog')
  expect(within(dialogo).getByText(/no la instales durante una jugada/)).toBeInTheDocument()
  expect(within(dialogo).queryByRole('textbox')).not.toBeInTheDocument()
  await user.click(within(dialogo).getByRole('button', { name: 'Actualizar' }))
  const marcha = await screen.findByRole('region', { name: 'Actualización en curso' })
  expect(pedidos).toEqual([{ version: 'v1.3.0' }])
  expect(within(marcha).getByText('Avisar al servidor')).toBeInTheDocument()
  estado = { ...estado, en_curso: { ...estado.en_curso!, pasos: [{ nombre: 'respaldo', estado: 'hecho' }, { nombre: 'recrear', estado: 'en_curso' }] } }
  await waitFor(() => expect(within(marcha).getAllByRole('listitem')).toHaveLength(2), { timeout: 4000 })
  estado = null
  expect(await screen.findByText(/se está reiniciando/, {}, { timeout: 4000 })).toBeInTheDocument()
  expect(within(marcha).getAllByRole('listitem')).toHaveLength(2)
  estado = { ...alDia, instalada: { ...alDia.instalada, version: 'v1.3.0' }, ultima: { ...revertida, resultado: 'correcta', mensaje: '' } }
  expect(await screen.findByRole('button', { name: 'Recargar' }, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByText('Se instaló la versión v1.3.0')).toBeInTheDocument()
}, 20_000)

it('si falla, dice por qué, dónde está el respaldo y queda en el historial', async () => {
  estado = { ...conNueva, disponible: { ...disponible, comprobado_en: ahora() }, ultima: revertida }
  historial = [revertida, { ...revertida, id: 3, origen: 'comando', pedido_por: null, pedido_por_nombre: '', resultado: 'correcta', mensaje: 'Instalada.' }]
  abrir()
  const aviso = await screen.findByRole('alert')
  expect(within(aviso).getByText('La versión v1.3.0 falló y se volvió a la anterior')).toBeInTheDocument()
  expect(within(aviso).getByText('copia.dump')).toBeInTheDocument()
  const tabla = await screen.findByRole('table')
  expect(within(tabla).getByText('Volvió a la anterior')).toBeInTheDocument()
  expect(within(tabla).getByText('Consola del servidor')).toBeInTheDocument()
  // El motivo es para lo que no salió bien.
  expect(within(tabla).queryByText('Instalada.')).not.toBeInTheDocument()
})

it('comprobar espera la respuesta del servidor', async () => {
  server.use(http.post('/api/sistema/actualizacion/comprobar', () => HttpResponse.json({}, { status: 202 })))
  const { user } = abrir()
  await user.click(await screen.findByRole('button', { name: 'Comprobar' }))
  expect(await screen.findByRole('button', { name: 'Comprobando…' })).toBeDisabled()
  estado = { ...conNueva, disponible: { ...disponible, comprobado_en: new Date(Date.now() + 1000).toISOString() } }
  expect(await screen.findByText('Hay una versión nueva: v1.3.0', {}, { timeout: 4000 })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Comprobar' })).toBeEnabled()
}, 10_000)

it('al entrar busca sola una vez, sin pulsar «Comprobar»', async () => {
  let comprobaciones = 0
  server.use(http.post('/api/sistema/actualizacion/comprobar', () => {
    comprobaciones++
    estado = { ...conNueva, disponible: { ...disponible, comprobado_en: ahora() } }
    return HttpResponse.json({}, { status: 202 })
  }))
  estado = { ...alDia, disponible: { ...alDia.disponible!, comprobado_en: new Date(Date.now() - 60_000).toISOString() } }
  abrir()
  expect(await screen.findByRole('button', { name: 'Actualizar a v1.3.0' }, { timeout: 4000 })).toBeInTheDocument()
  expect(comprobaciones).toBe(1)
}, 10_000)

it('explica los rechazos y el servidor sin actualizador', async () => {
  server.use(http.post('/api/sistema/actualizacion/comprobar', () => errorApi(503, 'actualizador_no_disponible', 'El servicio no responde.')))
  const { user, unmount } = abrir()
  await user.click(await screen.findByRole('button', { name: 'Comprobar' }))
  expect(await screen.findByText('El servicio no responde.')).toBeInTheDocument()
  unmount()
  estado = { ...alDia, actualizador: false, disponible: null }
  abrir()
  expect(await screen.findByText(/no tiene activado el servicio/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Comprobar' })).not.toBeInTheDocument()
})

it('la insignia solo sale con versión nueva, y el pie dice la instalada', async () => {
  server.use(http.post('/api/sistema/actualizacion/comprobar', () => HttpResponse.json({}, { status: 202 })))
  estado = conNueva
  const { unmount } = renderizarPantalla(<><InsigniaDeVersion contraido={false} /><VersionInstalada /></>)
  expect(await screen.findByText('Nueva')).toBeInTheDocument()
  expect(await screen.findByText('Versión v0.0.0')).toBeInTheDocument()
  unmount()
  estado = alDia
  renderizarPantalla(<><InsigniaDeVersion contraido={false} /><VersionInstalada /></>)
  expect(await screen.findByText('Versión v0.0.0')).toBeInTheDocument()
  expect(screen.queryByText('Nueva')).not.toBeInTheDocument()
})

it('el menú pide la comprobación solo si la última es vieja, una vez, y entonces avisa', async () => {
  let comprobaciones = 0
  server.use(http.post('/api/sistema/actualizacion/comprobar', () => {
    comprobaciones++
    estado = { ...conNueva, disponible: { ...disponible, comprobado_en: new Date().toISOString() } }
    return HttpResponse.json({}, { status: 202 })
  }))
  estado = { ...alDia, disponible: { ...alDia.disponible!, comprobado_en: new Date(Date.now() - 3 * 60_000).toISOString() } }
  const { unmount } = renderizarPantalla(<><InsigniaDeVersion contraido={false} /><InsigniaDeVersion contraido /></>)
  await waitFor(() => expect(screen.getAllByText('Nueva')).toHaveLength(2), { timeout: 4000 })
  expect(comprobaciones).toBe(1)
  unmount()

  estado = { ...conNueva, disponible: { ...disponible, comprobado_en: new Date(Date.now() - 60_000).toISOString() } }
  renderizarPantalla(<InsigniaDeVersion contraido={false} />)
  expect(await screen.findByText('Nueva')).toBeInTheDocument()
  expect(comprobaciones).toBe(1)
}, 10_000)

it('sin tocar nada también avisa, y deja de preguntar a los 10 minutos', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    let lecturas = 0
    server.use(
      http.get('/api/sistema/actualizacion', () => { lecturas++; return HttpResponse.json(estado) }),
      http.post('/api/sistema/actualizacion/comprobar', () => {
        estado = { ...conNueva, disponible: { ...disponible, comprobado_en: ahora() } }
        return HttpResponse.json({}, { status: 202 })
      }),
    )
    renderizarPantalla(<InsigniaDeVersion contraido={false} />)
    await waitFor(() => expect(lecturas).toBe(1))
    expect(screen.queryByText('Nueva')).not.toBeInTheDocument()
    for (let i = 0; i < 16; i++) await act(() => vi.advanceTimersByTimeAsync(15_000))
    expect(await screen.findByText('Nueva')).toBeInTheDocument()
    for (let i = 0; i < 30; i++) await act(() => vi.advanceTimersByTimeAsync(15_000))
    const alIrse = lecturas
    for (let i = 0; i < 20; i++) await act(() => vi.advanceTimersByTimeAsync(15_000))
    expect(lecturas).toBe(alIrse)
  } finally {
    vi.useRealTimers()
  }
}, 20_000)

it('sin actualizador o con una actualización en marcha, el menú no pide nada', async () => {
  let comprobaciones = 0
  server.use(http.post('/api/sistema/actualizacion/comprobar', () => { comprobaciones++; return HttpResponse.json({}, { status: 202 }) }))
  // Con el aviso a la vista, el estado ya se leyó.
  for (const e of [{ ...conNueva, actualizador: false }, { ...conNueva, en_curso: { desde: 'v1.2.0', hasta: 'v1.3.0', inicio: '2026-12-25T15:00:00Z', pasos: [] } }]) {
    estado = e
    const { unmount } = renderizarPantalla(<InsigniaDeVersion contraido={false} />)
    expect(await screen.findByText('Nueva')).toBeInTheDocument()
    unmount()
  }
  expect(comprobaciones).toBe(0)
})
