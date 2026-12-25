import { createElement } from 'react'
import type { RouteObject } from 'react-router'
import { JugarPage } from './JugarPage'

export { JuegoPage } from './JuegoPage'
export { PantallaPage } from './PantallaPage'
export { JugarPage }

export const jugarRoutes: RouteObject[] = [{ index: true, element: createElement(JugarPage) }]
