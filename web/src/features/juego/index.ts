import { createElement } from 'react'
import type { RouteObject } from 'react-router'
import { JuegoPage } from './JuegoPage'
import { JugarPage } from './JugarPage'

export { PantallaPage } from './PantallaPage'
export { JuegoPage, JugarPage }

export const jugarRoutes: RouteObject[] = [
  { index: true, element: createElement(JugarPage) },
  { path: ':id', element: createElement(JuegoPage) },
]
