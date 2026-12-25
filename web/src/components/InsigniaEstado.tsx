/** Insignia de estado, igual en la lista y en el detalle de todos los módulos. */
import { Badge } from '@/components/ui/badge'

interface InsigniaEstadoProps {
  activo: boolean
  /** Por defecto «Activo»; en femenino, «Activa». */
  etiquetaActivo?: string
  /** Por defecto «Inactivo»; en femenino, «Inactiva». */
  etiquetaInactivo?: string
}

/** El estado se dice con TEXTO (no solo con color). */
export function InsigniaEstado({
  activo,
  etiquetaActivo = 'Activo',
  etiquetaInactivo = 'Inactivo',
}: InsigniaEstadoProps) {
  if (activo) {
    return (
      <Badge variant="exito">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-ok" />
        {etiquetaActivo}
      </Badge>
    )
  }
  // Inactivo no es un error: gris neutro (el rojo queda para lo que falla o se anuló).
  return <Badge variant="neutro">{etiquetaInactivo}</Badge>
}
