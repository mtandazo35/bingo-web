import { cn } from '@/lib/utils'
import { useEstadoDelSistema } from './api'

/** Aviso junto a «Actualización» en el menú cuando hay una versión nueva. Solo se monta para quien ve ese enlace. */
export function InsigniaDeVersion({ contraido }: { contraido: boolean }) {
  const { data } = useEstadoDelSistema()
  if (data?.hay_nueva !== true) return null
  return (
    <span className={cn('rounded-full bg-oro-suave text-xs font-medium text-oro-suave-foreground', contraido ? 'absolute top-2 right-2 size-2.5' : 'ml-auto px-2 py-0.5')}>
      <span className={cn(contraido && 'sr-only')}>Nueva</span>
    </span>
  )
}
