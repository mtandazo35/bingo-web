import { createElement } from 'react'
import type { RouteObject } from 'react-router'
import { ActualizacionPage } from './ActualizacionPage'

export { InsigniaDeVersion } from './InsigniaDeVersion'
export { VersionInstalada } from './VersionInstalada'
export const actualizacionRoutes: RouteObject[] = [{ index: true, element: createElement(ActualizacionPage) }]
