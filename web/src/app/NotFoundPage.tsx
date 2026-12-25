/** Pantalla de una ruta que no existe (404), dentro del diseño de la aplicación. */
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'

export function NotFoundPage() {
  useTituloDeDocumento('Página no encontrada')
  return (
    <section className="flex flex-col items-start gap-4 py-8">
      <p className="text-sm font-medium text-primary">Error 404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Página no encontrada</h1>
      <p className="max-w-prose text-muted-foreground">
        La dirección que buscas no existe o fue movida. Revisa que esté bien escrita o vuelve al inicio.
      </p>
      <Button asChild className="pointer-coarse:h-11">
        <Link to="/">Volver al inicio</Link>
      </Button>
    </section>
  )
}
