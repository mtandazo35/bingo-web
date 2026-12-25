/**
 * Indicador accesible mientras se comprueba la sesión. Lo comparten `RequireAuth` y `LoginPage`: así no se ve el
 * formulario de acceso ni una redirección por un instante.
 */
import { LoaderCircle } from 'lucide-react'

export function CargandoSesion() {
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center gap-2 text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
      <span>Cargando…</span>
    </div>
  )
}
