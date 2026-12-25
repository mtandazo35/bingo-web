import { createElement } from 'react'
import type { RouteObject } from 'react-router'
import { AccesosPage } from './AccesosPage'
import { AuditoriaPage } from './AuditoriaPage'

export const auditoriaRoutes: RouteObject[] = [{ index: true, element: createElement(AuditoriaPage) }]
export const accesosRoutes: RouteObject[] = [{ index: true, element: createElement(AccesosPage) }]
