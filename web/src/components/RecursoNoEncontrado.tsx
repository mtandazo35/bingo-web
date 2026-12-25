/** Pantalla para un `:id` inexistente o inválido (404 del recurso, dentro del diseño). */
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'

interface RecursoNoEncontradoProps {
  /** «Usuario no encontrado». */
  titulo: string
  /** Qué pasó y qué hacer: «El usuario que buscas no existe o ya no está disponible…». */
  descripcion: string
  /** Ruta de la lista a la que se vuelve. */
  volverA: string
  /** Texto del botón: «Volver a la lista de usuarios». */
  textoVolver: string
}

export function RecursoNoEncontrado({ titulo, descripcion, volverA, textoVolver }: RecursoNoEncontradoProps) {
  useTituloDeDocumento(titulo)
  return (
    <section className="flex flex-col items-start gap-4 py-8">
      <p className="text-sm font-medium text-primary">Error 404</p>
      <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
      <p className="max-w-prose text-muted-foreground">{descripcion}</p>
      <Button asChild className="pointer-coarse:h-11">
        <Link to={volverA}>{textoVolver}</Link>
      </Button>
    </section>
  )
}
