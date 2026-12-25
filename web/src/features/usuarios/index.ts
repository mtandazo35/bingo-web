import { createElement, Fragment } from 'react'
import type { RouteObject } from 'react-router'
import { RolesPage } from './RolesPage'
import { UsuarioFormulario } from './UsuarioFormulario'
import { UsuarioPage } from './UsuarioPage'
import { UsuariosPage } from './UsuariosPage'

export { PerfilPage } from './PerfilPage'

export const usuariosRoutes: RouteObject[] = [
  { index: true, element: createElement(UsuariosPage) },
  // El alta se abre encima de la lista.
  { path: 'nuevo', element: createElement(Fragment, null, createElement(UsuariosPage), createElement(UsuarioFormulario, { usuario: null })) },
  { path: 'roles', element: createElement(RolesPage) },
  { path: 'roles/nuevo', element: createElement(RolesPage, { nuevo: true }) },
  { path: 'roles/:rolId', element: createElement(RolesPage) },
  { path: ':id', element: createElement(UsuarioPage) },
  { path: ':id/editar', element: createElement(UsuarioPage, { editando: true }) },
]
