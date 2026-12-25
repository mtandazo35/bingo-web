/**
 * Encabezado común de las fichas (detalle de un registro): el enlace para volver, un círculo con las iniciales
 * (opcional), el título, las insignias de estado y un subtítulo; a la derecha (debajo en el móvil), UNA sola
 * fila de acciones que se reparte sola. Así todas las fichas se ven y se recorren igual.
 *
 * Accesibilidad: el título es el único `h1` de la página; las iniciales son decorativas (`aria-hidden`),
 * porque el título ya dice de quién es la ficha.
 */
import { isValidElement, type ReactElement, type ReactNode, type Ref } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'
import { CLASE_VOLVER, inicialesDe } from './piezasDeFicha'

interface EncabezadoDeFichaProps {
  /**
   * A dónde vuelve («/ejemplos») y el texto del enlace («Volver a ejemplos»). Si la ficha necesita su propio
   * enlace (uno que avisa de cambios sin guardar, por ejemplo), se pasa el elemento ya armado con la clase
   * `CLASE_VOLVER`.
   */
  volver?: { a: string; texto: string } | ReactElement
  titulo: ReactNode
  /** Si la ficha devuelve el foco al título (p. ej. tras desactivar), el `h1` se vuelve enfocable con este `ref`. */
  tituloRef?: Ref<HTMLHeadingElement>
  /** Texto del que se sacan las iniciales del círculo (el nombre del registro, por ejemplo). Sin él, no hay círculo. */
  nombreParaIniciales?: string
  /** Insignias y datos cortos junto al estado (código, tipo…). */
  insignias?: ReactNode
  /** Una línea de contexto debajo (el registro del que depende, por ejemplo). */
  subtitulo?: ReactNode
  /** Los botones de la ficha: van en una sola fila que se reparte (`flex-wrap`). */
  acciones?: ReactNode
  /** Con muchas acciones (más de 3-4), van en su propia fila debajo del título también en escritorio. */
  accionesDebajo?: boolean
  className?: string
}

export function EncabezadoDeFicha({
  volver,
  titulo,
  tituloRef,
  nombreParaIniciales,
  insignias,
  subtitulo,
  acciones,
  accionesDebajo = false,
  className,
}: EncabezadoDeFichaProps) {
  const iniciales = nombreParaIniciales === undefined ? '' : inicialesDe(nombreParaIniciales)
  return (
    <header className={cn('space-y-3', className)}>
      {isValidElement(volver) && volver}
      {volver !== undefined && !isValidElement(volver) && (
        <Link to={volver.a} className={CLASE_VOLVER}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {volver.texto}
        </Link>
      )}
      <div
        className={cn('flex flex-col gap-4', !accionesDebajo && 'md:flex-row md:items-start md:justify-between')}
      >
        <div className="flex min-w-0 items-start gap-3">
          {iniciales !== '' && (
            <span
              aria-hidden="true"
              data-slot="iniciales"
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-full',
                'bg-primary text-base font-semibold text-primary-foreground',
              )}
            >
              {iniciales}
            </span>
          )}
          <div className="min-w-0 space-y-1.5">
            <h1
              ref={tituloRef}
              tabIndex={tituloRef === undefined ? undefined : -1}
              className={cn(
                'rounded-sm text-2xl font-semibold tracking-tight break-words',
                'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
              )}
            >
              {titulo}
            </h1>
            {insignias !== undefined && <div className="flex flex-wrap items-center gap-2">{insignias}</div>}
            {subtitulo !== undefined && <div className="text-sm text-muted-foreground break-words">{subtitulo}</div>}
          </div>
        </div>
        {acciones !== undefined && (
          <div
            data-slot="acciones-de-ficha"
            className={cn('flex flex-wrap items-start gap-2', !accionesDebajo && 'md:justify-end')}
          >
            {acciones}
          </div>
        )}
      </div>
    </header>
  )
}
