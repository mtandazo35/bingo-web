/**
 * Mapa de rutas de la aplicación:
 *
 *  - `/login`     pública, fuera del diseño. Con sesión iniciada redirige a `?volver=<ruta>` (si es una ruta
 *                 interna segura) o a `/`.
 *  - `/pantalla/:id` el tablero para el proyector: con sesión, pero fuera del diseño (ocupa todo).
 *  - Todo lo demás va dentro de `RequireAuth` (sin sesión lleva a `/login?volver=<ruta>`) y del diseño
 *    (`AppLayout`):
 *      - `/`      la pantalla de inicio.
 *      - `/perfil` los datos y la contraseña propios: basta con haber iniciado sesión.
 *      - módulos  una ruta por cada entrada de `MODULOS` (`app/modulos.tsx`), protegida con el permiso del
 *                 módulo; sus rutas hijas llevan paths relativos.
 *      - cualquier otra ruta: 404 dentro del diseño.
 */
import { useRoutes, type RouteObject } from 'react-router'
import { LoginPage, RequireAuth } from '@/features/auth'
import { PantallaPage } from '@/features/juego'
import { PerfilPage } from '@/features/usuarios'
import { AppLayout } from './AppLayout'
import { InicioPage } from './InicioPage'
import { MODULOS, rutasDeModulos } from './modulos'
import { NotFoundPage } from './NotFoundPage'

const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/pantalla/:id', element: <RequireAuth><PantallaPage /></RequireAuth> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { path: '/', element: <InicioPage /> },
      { path: '/perfil', element: <PerfilPage /> },
      ...rutasDeModulos(MODULOS),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

/** Pinta las rutas. Debe montarse dentro de un router (BrowserRouter / MemoryRouter). */
export function AppRoutes() {
  return useRoutes(rutas)
}
