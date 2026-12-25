/**
 * Página pública `/login`.
 *
 *  - `cargando`    → indicador (sin mostrar el formulario por un instante).
 *  - `autenticado` → redirige: a `?volver=<ruta>` si es una ruta interna segura (`rutaDestinoSegura`), si no a
 *                    `/`. Es el mismo camino tanto si alguien ya tenía sesión al llegar como si acaba de
 *                    iniciarla.
 *  - `anonimo`     → el formulario.
 *
 * No hay registro, «olvidé mi contraseña» ni «recordarme»: el contrato no los incluye.
 */
import { Navigate, useSearchParams } from 'react-router'
import { CargandoSesion } from './CargandoSesion'
import { useAuth } from './contract'
import { FormularioLogin } from './FormularioLogin'
import { PARAMETRO_VOLVER, rutaDestinoSegura } from './rutaSegura'

export function LoginPage() {
  const { estado } = useAuth()
  const [parametros] = useSearchParams()

  if (estado === 'cargando') {
    return (
      <main>
        <CargandoSesion />
      </main>
    )
  }
  if (estado === 'autenticado') {
    return <Navigate to={rutaDestinoSegura(parametros.get(PARAMETRO_VOLVER))} replace />
  }
  return <FormularioLogin />
}
