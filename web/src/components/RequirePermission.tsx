/**
 * Guarda de permiso de la interfaz: pinta los hijos solo si la persona autenticada tiene el permiso; si no,
 * una pantalla de «sin permiso» que lo dice con texto. Es una ayuda de interfaz: el servidor sigue rechazando
 * lo que no corresponda.
 */
import type { ReactNode } from 'react'
import { ShieldAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { tienePermiso, useAuth } from '@/features/auth/contract'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'

interface RequirePermissionProps {
  /** Permiso exigido, p. ej. `usuarios:gestionar`. */
  permiso: string
  /**
   * Qué mostrar si no hay permiso. Por defecto, la pantalla «sin permiso» (lleva su propio `h1`: para guardar
   * solo un botón o un bloque dentro de una pantalla que ya tiene el suyo, pasa `fallback={null}`).
   */
  fallback?: ReactNode
  children: ReactNode
}

/** Pantalla estándar de acceso denegado: un `h1` y un aviso con el motivo, dicho con texto. */
function PantallaSinPermiso() {
  useTituloDeDocumento('Sin permiso')
  return (
    <section className="space-y-4 py-2">
      <h1 className="text-2xl font-semibold tracking-tight">Sin permiso</h1>
      <Alert variant="destructive">
        <ShieldAlert aria-hidden="true" />
        <AlertTitle>No tienes permiso para ver esto</AlertTitle>
        <AlertDescription>Si crees que deberías tener acceso, consúltalo con un administrador.</AlertDescription>
      </Alert>
    </section>
  )
}

/** Renderiza los hijos solo si la persona autenticada tiene `permiso`. */
export function RequirePermission({ permiso, fallback = <PantallaSinPermiso />, children }: RequirePermissionProps) {
  const { usuario } = useAuth()
  return <>{tienePermiso(usuario, permiso) ? children : fallback}</>
}
