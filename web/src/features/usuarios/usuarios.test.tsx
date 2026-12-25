import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { useRoutes } from 'react-router'
import { meAdministrador, meOperador } from '@/test/fixtures'
import { elegirOpcion, errorApi, filaDe, renderizarPantalla, ubicacionActual } from '@/test/soporte'
import { server } from '@/test/server'
import { PerfilPage, usuariosRoutes } from '.'
import type { Usuario } from './tipos'

const luis: Usuario = {
  id: 2, nombre: 'Luis', apellido: 'Gómez', correo: 'luis@ejemplo.test', telefono: '', direccion: '', rol: 2,
  rol_nombre: 'Operador', activo: true, creado_en: '2026-12-24T12:00:00Z',
}
const ana: Usuario = { ...luis, id: 1, nombre: 'Ana', apellido: 'Pérez', correo: 'ana@ejemplo.test', rol: 1, rol_nombre: 'Administrador' }
const pagina = <T,>(items: T[]) => ({ items, page: 1, page_size: 20, total: items.length })

function App() {
  return useRoutes([{ path: '/usuarios', children: usuariosRoutes }, { path: '/perfil', element: <PerfilPage /> }])
}
const abrir = (ruta: string, usuario = meAdministrador) => renderizarPantalla(<App />, { ruta, usuario })

let pedidos: string[]
beforeEach(() => {
  pedidos = []
  server.use(
    http.get('/api/usuarios', ({ request }) => {
      pedidos.push(new URL(request.url).search)
      return HttpResponse.json(pagina([ana, luis]))
    }),
    http.get('/api/usuarios/2', () => HttpResponse.json(luis)),
    http.get('/api/usuarios/2/historial', () =>
      HttpResponse.json(pagina([{
        id: 9, actor_id: 1, actor_nombre: 'Ana Pérez', accion: 'usuario_editado', ip: '192.0.2.1', creado_en: '2026-12-24T12:00:00Z',
        detalle: { cambios: { telefono: { antes: '', despues: '0990000001' } } },
      }])),
    ),
    http.get('/api/roles', () => HttpResponse.json({ items: [
      { id: 1, nombre: 'Administrador', permisos: ['usuarios:gestionar'], fijo: true, usuarios: 1 },
      { id: 2, nombre: 'Operador', permisos: ['eventos:ver'], fijo: false, usuarios: 1 },
    ] })),
    http.get('/api/perfil', () => HttpResponse.json(luis)),
  )
})

it('filtra y ordena en el servidor, y en la propia fila solo ofrece editar', async () => {
  const { user } = abrir('/usuarios')
  await screen.findByRole('link', { name: 'Luis Gómez' })
  expect(within(filaDe('Ana Pérez')).queryByRole('button')).not.toBeInTheDocument()
  expect(within(filaDe('Luis Gómez')).getAllByRole('button')).toHaveLength(2)
  await user.selectOptions(screen.getByLabelText('Estado'), 'Todos')
  await user.click(screen.getByRole('button', { name: 'Correo' }))
  await user.click(screen.getByRole('button', { name: 'Correo' }))
  await waitFor(() => expect(pedidos.at(-1)).toContain('estado=todos&orden=correo&dir=desc'))
  expect(screen.getByRole('columnheader', { name: 'Correo' })).toHaveAttribute('aria-sort', 'descending')
})

it('crea un usuario y enseña en su campo el correo repetido', async () => {
  const cuerpos: unknown[] = []
  server.use(
    http.post('/api/usuarios', async ({ request }) => {
      cuerpos.push(await request.json())
      return cuerpos.length === 1 ? errorApi(409, 'correo_duplicado', 'Ya hay un usuario con ese correo.') : HttpResponse.json(luis, { status: 201 })
    }),
  )
  const { user } = abrir('/usuarios/nuevo')
  await user.type(await screen.findByLabelText('Nombre'), 'Luis')
  await user.type(screen.getByLabelText('Apellido'), 'Gómez')
  await user.type(screen.getByLabelText('Correo'), 'luis@ejemplo.test')
  await user.type(screen.getByLabelText('Contraseña inicial'), 'Clave-de-prueba-1')
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Rol' })).toBeEnabled())
  await elegirOpcion(user, 'Rol', 'Operador')
  await user.click(screen.getByRole('button', { name: 'Crear usuario' }))
  expect(await screen.findByText('Ya hay un usuario con ese correo.')).toBeInTheDocument()
  expect(screen.getByLabelText('Correo')).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Crear usuario' }))
  await waitFor(() => expect(ubicacionActual()).toBe('/usuarios/2'))
  expect(cuerpos[1]).toEqual({
    nombre: 'Luis', apellido: 'Gómez', telefono: '', direccion: '', correo: 'luis@ejemplo.test', rol: 2, clave: 'Clave-de-prueba-1',
  })
})

it('la edición no envía ninguna clave', async () => {
  let cuerpo: unknown
  server.use(http.put('/api/usuarios/2', async ({ request }) => {
    cuerpo = await request.json()
    return HttpResponse.json(luis)
  }))
  const { user } = abrir('/usuarios/2/editar')
  await user.type(await screen.findByLabelText('Teléfono (opcional)'), '099-000 0001')
  expect(screen.queryByLabelText('Contraseña inicial')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await waitFor(() => expect(ubicacionActual()).toBe('/usuarios/2'))
  expect(cuerpo).toEqual({ nombre: 'Luis', apellido: 'Gómez', telefono: '0990000001', direccion: '', correo: 'luis@ejemplo.test', rol: 2 })
})

it('la ficha enseña el historial y desactivar no se cierra si el servidor lo rechaza', async () => {
  server.use(http.post('/api/usuarios/2/desactivar', () => errorApi(409, 'ultimo_administrador', 'Es el único administrador activo.')))
  const { user } = abrir('/usuarios/2')
  expect(await screen.findByText('Datos editados')).toBeInTheDocument()
  expect(screen.getByText(/Teléfono: vacío →/)).toHaveTextContent('0990000001')
  await user.click(screen.getByRole('button', { name: 'Desactivar' }))
  const dialogo = await screen.findByRole('alertdialog')
  await user.click(within(dialogo).getByRole('button', { name: 'Desactivar' }))
  expect(await within(dialogo).findByText('Es el único administrador activo.')).toBeInTheDocument()
})

it('el administrador cambia la contraseña de otra persona', async () => {
  let cuerpo: unknown
  server.use(http.post('/api/usuarios/2/clave', async ({ request }) => {
    cuerpo = await request.json()
    return new HttpResponse(null, { status: 204 })
  }))
  const { user } = abrir('/usuarios/2')
  await user.click(await screen.findByRole('button', { name: 'Cambiar contraseña' }))
  const dialogo = await screen.findByRole('dialog')
  await user.type(within(dialogo).getByLabelText('Contraseña nueva'), 'Otra-clave-larga-9')
  await user.click(within(dialogo).getByRole('button', { name: 'Cambiar contraseña' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(cuerpo).toEqual({ clave: 'Otra-clave-larga-9' })
})

it('en el perfil comprueba la repetición, enseña la clave actual incorrecta y vacía los campos al terminar', async () => {
  let intentos = 0
  server.use(http.post('/api/perfil/clave', () => {
    intentos += 1
    return intentos === 1
      ? errorApi(422, 'validacion', 'Revisa los campos marcados.', { clave_actual: 'La contraseña actual no es correcta.' })
      : new HttpResponse(null, { status: 204 })
  }))
  const { user } = abrir('/perfil', meOperador)
  const boton = await screen.findByRole('button', { name: 'Cambiar contraseña' })
  await user.type(screen.getByLabelText('Contraseña actual'), 'actual')
  await user.type(screen.getByLabelText('Contraseña nueva'), 'Otra-clave-larga-9')
  await user.type(screen.getByLabelText('Repite la contraseña nueva'), 'Otra-clave-larga')
  await user.click(boton)
  expect(await screen.findByText('Las contraseñas no coinciden.')).toBeInTheDocument()
  expect(intentos).toBe(0)
  await user.type(screen.getByLabelText('Repite la contraseña nueva'), '-9')
  await user.click(boton)
  expect(await screen.findByText('La contraseña actual no es correcta.')).toBeInTheDocument()
  await user.click(boton)
  await waitFor(() => expect(screen.getByLabelText('Contraseña actual')).toHaveValue(''))
  expect(screen.getByLabelText('Contraseña nueva')).toHaveValue('')
})

it('guardar el perfil actualiza el nombre de la barra', async () => {
  let cuerpo: unknown
  server.use(http.put('/api/perfil', async ({ request }) => {
    cuerpo = await request.json()
    return HttpResponse.json({ ...luis, direccion: 'Calle 1' })
  }))
  const { user, auth } = abrir('/perfil', meOperador)
  await user.type(await screen.findByLabelText('Dirección (opcional)'), 'Calle 1')
  await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await waitFor(() => expect(auth.refrescar).toHaveBeenCalled())
  expect(cuerpo).toEqual({ nombre: 'Luis', apellido: 'Gómez', telefono: '', direccion: 'Calle 1' })
})

it('crea un rol: elegir una acción incluye ver, y el nombre repetido sale en su campo', async () => {
  const cuerpos: unknown[] = []
  server.use(
    http.post('/api/roles', async ({ request }) => {
      cuerpos.push(await request.json())
      return cuerpos.length === 1 ? errorApi(409, 'rol_duplicado', 'Ya hay un rol con ese nombre.') : HttpResponse.json({}, { status: 201 })
    }),
  )
  const { user } = abrir('/usuarios/roles/nuevo')
  await user.type(await screen.findByLabelText('Nombre del rol'), 'Cantador')
  await user.click(screen.getByLabelText(/^Iniciar jugadas/))
  expect(screen.getByLabelText(/^Ver los bingos/)).toBeChecked()
  expect(screen.getByLabelText(/^Ver los bingos/)).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Crear rol' }))
  expect(await screen.findByText('Ya hay un rol con ese nombre.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Crear rol' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(cuerpos.at(-1)).toEqual({ nombre: 'Cantador', permisos: ['eventos:jugar', 'eventos:ver'] })
})

it('el Administrador es fijo, y un rol en uso explica por qué no se elimina', async () => {
  server.use(http.delete('/api/roles/2', () => errorApi(409, 'rol_en_uso', 'Hay usuarios con este rol.')))
  const { user } = abrir('/usuarios/roles')
  const fijo = await screen.findByRole('article', { name: 'Administrador' })
  expect(within(fijo).queryByRole('button')).not.toBeInTheDocument()
  expect(within(fijo).queryByRole('link')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Eliminar: Operador' }))
  await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }))
  expect(await screen.findByText(/Hay usuarios con este rol/)).toBeInTheDocument()
})

it('no abre la edición del Administrador aunque se escriba su dirección', async () => {
  abrir('/usuarios/roles/1')
  expect(await screen.findByRole('article', { name: 'Administrador' })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
