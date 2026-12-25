/** Error al CARGAR datos (no al guardar): el mensaje del servidor y un botón «Reintentar». */
import { TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { textoDeError } from '@/lib/errores'
import { cn } from '@/lib/utils'

interface ErrorDeCargaProps {
  titulo: string
  error: unknown
  alReintentar: () => void
  /** Deshabilita «Reintentar» mientras se vuelve a pedir. */
  reintentando?: boolean
  /** «Reintentar» con un blanco táctil de 44 px (pantallas pensadas también para el móvil). */
  tactil?: boolean
}

export function ErrorDeCarga({ titulo, error, alReintentar, reintentando = false, tactil = false }: ErrorDeCargaProps) {
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden="true" />
      <AlertTitle>{titulo}</AlertTitle>
      <AlertDescription>
        <p>{textoDeError(error)}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn('mt-2', tactil && 'min-h-11 px-4')}
          onClick={alReintentar}
          disabled={reintentando}
        >
          Reintentar
        </Button>
      </AlertDescription>
    </Alert>
  )
}
