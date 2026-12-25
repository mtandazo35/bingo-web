/**
 * Protege rutas que exigen sesión.
 *
 * Uso: como ruta de diseño (`<RequireAuth />` pinta el `<Outlet />`) o envolviendo hijos
 * (`<RequireAuth><Pagina /></RequireAuth>`).
 *
 *  - `cargando`    → indicador accesible (no redirige: así no hay parpadeo de `/login`).
 *  - `anonimo`     → `/login?volver=<ruta>`, con la ruta pedida y su consulta, para volver a ella tras entrar
 *                    (`LoginPage` valida ese valor con `rutaDestinoSegura`). EXCEPCIÓN: tras un «Cerrar sesión»
 *                    voluntario va a `/login` a secas (ver `cierreVoluntario.ts`); un 401 a mitad de sesión sí
 *                    conserva la ruta.
 *  - `autenticado` → los hijos, o `<Outlet />` si no hay.
 */
import { useEffect, type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { CargandoSesion } from './CargandoSesion'
import { hayCierreVoluntario, olvidarCierreVoluntario } from './cierreVoluntario'
import { useAuth } from './contract'
import { RUTA_LOGIN, rutaDeAcceso } from './rutaSegura'

export function RequireAuth({ children }: { children?: ReactNode }) {
  const { estado } = useAuth()
  const ubicacion = useLocation()

  // Ya hecha la redirección, la marca de cierre voluntario cumplió su función.
  useEffect(() => {
    if (estado === 'anonimo') olvidarCierreVoluntario()
  }, [estado])

  if (estado === 'cargando') return <CargandoSesion />
  if (estado === 'anonimo') {
    if (hayCierreVoluntario()) return <Navigate to={RUTA_LOGIN} replace />
    return <Navigate to={rutaDeAcceso(`${ubicacion.pathname}${ubicacion.search}`)} replace />
  }
  return children ?? <Outlet />
}
