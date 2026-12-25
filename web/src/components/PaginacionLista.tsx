/**
 * Pie de toda lista paginada: «Mostrando 1–20 de 134 registros», tamaño de página y navegación. La
 * navegación es un `<nav>` con nombre; el número de página se anuncia con `aria-live` para quien usa
 * lector de pantalla.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { TAMANOS_PAGINA } from '@/lib/listas'

/** Lo que se cuenta, en singular y plural: «1 usuario», «134 usuarios». */
export interface Sustantivo {
  singular: string
  plural: string
}

interface PaginacionListaProps {
  /** Qué se está paginando; por defecto «registro» / «registros». */
  sustantivo?: Sustantivo
  /** Vista compacta (táctil): botones y selector de 44 px. En escritorio solo con puntero táctil. */
  tactil?: boolean
  /** Página actual (desde 1). */
  pagina: number
  tamano: number
  cantidadEnPagina: number
  total: number
  totalPaginas: number
  puedeAnterior: boolean
  puedeSiguiente: boolean
  alAnterior: () => void
  alSiguiente: () => void
  alCambiarTamano: (tamano: number) => void
}

export function PaginacionLista({
  sustantivo = { singular: 'registro', plural: 'registros' },
  tactil = false,
  pagina,
  tamano,
  cantidadEnPagina,
  total,
  totalPaginas,
  puedeAnterior,
  puedeSiguiente,
  alAnterior,
  alSiguiente,
  alCambiarTamano,
}: PaginacionListaProps) {
  const desde = cantidadEnPagina === 0 ? 0 : (pagina - 1) * tamano + 1
  const hasta = desde === 0 ? 0 : desde + cantidadEnPagina - 1
  const totalTexto = total.toLocaleString('es')
  const paginasTexto = Math.max(totalPaginas, 1)
  const claseBoton = tactil ? 'h-11 px-4' : 'pointer-coarse:h-11 pointer-coarse:px-4'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground">
        Mostrando {desde.toLocaleString('es')}–{hasta.toLocaleString('es')} de {totalTexto}{' '}
        {total === 1 ? sustantivo.singular : sustantivo.plural}
      </p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="tamano-pagina" className="text-muted-foreground">
            Por página
          </Label>
          <Select value={String(tamano)} onValueChange={(valor) => alCambiarTamano(Number(valor))}>
            <SelectTrigger
              id="tamano-pagina"
              size="sm"
              className={cn('w-20', tactil ? 'h-11!' : 'pointer-coarse:h-11!')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TAMANOS_PAGINA.map((t) => (
                <SelectItem key={t} value={String(t)}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <nav aria-label="Paginación" className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={claseBoton}
            disabled={!puedeAnterior}
            onClick={alAnterior}
          >
            <ChevronLeft aria-hidden="true" data-icon="inline-start" />
            Anterior
          </Button>
          <span aria-live="polite" className="min-w-24 text-center tabular-nums">
            Página {pagina} de {paginasTexto}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={claseBoton}
            disabled={!puedeSiguiente}
            onClick={alSiguiente}
          >
            Siguiente
            <ChevronRight aria-hidden="true" data-icon="inline-end" />
          </Button>
        </nav>
      </div>
    </div>
  )
}
