/**
 * Lista desplegable NATIVA (`<select>`) con el mismo aspecto que `Input` (diseño E1): borde `input`, fondo transparente
 * (`input/30` en oscuro), foco marino con halo y una flecha propia. Se usa donde el formulario necesita un `<select>` real
 * (react-hook-form con `{...field}`, valores que no están en la lista…); para el resto está `Select` de Radix.
 *
 * `className` va al contenedor (ancho: `w-full`, `sm:w-48`…); los demás atributos, incluido `ref`, van al `<select>`.
 */
import * as React from 'react'
import { ChevronDownIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

function SelectNativo({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <div data-slot="select-nativo" className={cn('relative w-full', className)}>
      <select
        className="h-9 w-full min-w-0 appearance-none rounded-lg border border-input bg-transparent py-1 pr-8 pl-2.5 text-base transition-colors outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 pointer-coarse:h-11 md:text-sm dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&>option]:bg-popover [&>option]:text-popover-foreground"
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

export { SelectNativo }
