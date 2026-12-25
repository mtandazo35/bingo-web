/**
 * Aviso de «Bloq Mayús activado» bajo el campo de la contraseña.
 *
 * El elemento está SIEMPRE en el DOM (un `role="status"` que aparece de golpe no siempre se anuncia); mientras no
 * hay nada que decir queda oculto solo a la vista (`sr-only`) y no ocupa sitio. Nunca incluye lo tecleado.
 */
import { ArrowBigUp } from 'lucide-react'
import { cn } from '@/lib/utils'

export function AvisoBloqMayus({ activo }: { activo: boolean }) {
  return (
    <p
      role="status"
      className={cn('flex items-center gap-1.5 text-xs font-medium text-foreground', !activo && 'sr-only')}
    >
      {activo && (
        <>
          <ArrowBigUp aria-hidden="true" className="size-4 shrink-0" />
          Bloq Mayús activado
        </>
      )}
    </p>
  )
}
