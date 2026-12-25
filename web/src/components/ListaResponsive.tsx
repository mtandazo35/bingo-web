/**
 * Piezas de la vista responsive tabla/tarjetas que repiten todos los módulos: el encabezado ordenable de la
 * tabla, el texto truncado con `title` y el dato de una tarjeta. (Las columnas y las tarjetas en sí son de
 * cada módulo.)
 */
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { Column } from '@tanstack/react-table'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Encabezado de columna ordenable: botón con el icono del sentido actual. Los `id` de las
 * columnas ordenables deben coincidir con los valores del parámetro `orden` de la API.
 * Quien lo use pone `aria-sort` en el `<th>` (ver `ariaSort` en `@/lib/tabla`).
 */
export function EncabezadoOrdenable<T>({ column, etiqueta }: { column: Column<T, unknown>; etiqueta: string }) {
  const orden = column.getIsSorted()
  const Icono = orden === 'asc' ? ArrowUp : orden === 'desc' ? ArrowDown : ArrowUpDown
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-ml-2 font-medium pointer-coarse:h-11"
      onClick={column.getToggleSortingHandler()}
    >
      {etiqueta}
      <Icono aria-hidden="true" data-icon="inline-end" />
    </Button>
  )
}

/**
 * Texto truncado con `title`: un texto largo sin espacios no puede ensanchar la tabla ni la
 * tarjeta, y el valor completo sigue disponible al pasar el puntero. `ancho` es la clase de
 * ancho máximo (`max-w-56`).
 */
export function TextoTruncado({ texto, ancho }: { texto: string; ancho: string }) {
  return (
    <span title={texto} className={cn('block truncate', ancho)}>
      {texto}
    </span>
  )
}

/** Un dato de una tarjeta (`<dt>`/`<dd>`); con `ancho` ocupa las dos columnas de la rejilla. */
export function DatoDeTarjeta({
  etiqueta,
  children,
  ancho,
}: {
  etiqueta: string
  children: ReactNode
  ancho?: boolean
}) {
  return (
    <div className={cn('min-w-0', ancho && 'col-span-2')}>
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="truncate">{children}</dd>
    </div>
  )
}
