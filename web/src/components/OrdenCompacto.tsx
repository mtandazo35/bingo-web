/**
 * Selector de orden para la vista de tarjetas (en la tabla se ordena con los encabezados, que aquí no
 * existen). Habla el mismo idioma que la tabla: `orden` + `dir` de la API.
 *
 * Genérico: cada lista dice qué órdenes ofrece con `opciones` (`valor` = `campo:dir`, p. ej. `nombre:asc`);
 * la primera opción, «Sin orden», la añade el componente. Solo se puede elegir una de esas opciones, así que
 * el orden que sale es siempre uno conocido.
 */
import type { OnChangeFn, SortingState } from '@tanstack/react-table'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const SIN_ORDEN = 'ninguno'

/** Una forma de ordenar: `valor` es `campo:asc` o `campo:desc`. */
export interface OpcionOrden {
  valor: string
  etiqueta: string
}

interface OrdenCompactoProps {
  sorting: SortingState
  alOrdenar: OnChangeFn<SortingState>
  /** Órdenes que ofrece la lista (sin incluir «Sin orden»). */
  opciones: readonly OpcionOrden[]
}

export function OrdenCompacto({ sorting, alOrdenar, opciones }: OrdenCompactoProps) {
  const actual = sorting[0]
  const valor = actual === undefined ? SIN_ORDEN : `${actual.id}:${actual.desc ? 'desc' : 'asc'}`

  function elegir(nuevo: string) {
    const [campo = '', dir] = nuevo.split(':')
    if (nuevo === SIN_ORDEN || !opciones.some((o) => o.valor === nuevo)) alOrdenar([])
    else alOrdenar([{ id: campo, desc: dir === 'desc' }])
  }

  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="orden-compacto" className="shrink-0">
        Ordenar por
      </Label>
      <Select value={valor} onValueChange={elegir}>
        <SelectTrigger id="orden-compacto" className="h-11! min-w-0 flex-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SIN_ORDEN}>Sin orden</SelectItem>
          {opciones.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.etiqueta}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
