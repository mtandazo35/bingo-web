import { createElement } from 'react'
import type { RouteObject } from 'react-router'
import { EventoEditarPage, EventoNuevoPage } from './EventoFormPage'
import { EventoPage } from './EventoPage'
import { EventosPage } from './EventosPage'

export const eventosRoutes: RouteObject[] = [
  { index: true, element: createElement(EventosPage) },
  { path: 'nuevo', element: createElement(EventoNuevoPage) },
  { path: ':id', element: createElement(EventoPage) },
  { path: ':id/editar', element: createElement(EventoEditarPage) },
]
