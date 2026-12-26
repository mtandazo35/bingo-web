import { cn } from '@/lib/utils'
import { useAvisoDeVersion } from './useAvisoDeVersion'

/** Aviso rojo junto a «Actualización» en el menú cuando hay una versión lista para instalar. Solo se monta para quien ve ese enlace. */
export function InsigniaDeVersion({ contraido }: { contraido: boolean }) {
  if (!useAvisoDeVersion()) return null
  // Rojo fijo: el menú es oscuro en los dos temas.
  return (
    <span className={cn('rounded-full bg-red-600 text-xs font-semibold text-white', contraido ? 'absolute top-2 right-2 size-2.5' : 'ml-auto px-2 py-0.5')}>
      <span className={cn(contraido && 'sr-only')}>Nueva</span>
    </span>
  )
}
