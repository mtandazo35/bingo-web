/** Pantalla de inicio (`/`): la que se ve al entrar. Cada sistema la sustituye por su tablero cuando lo defina. */
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'

export function InicioPage() {
  useTituloDeDocumento('Inicio')
  return (
    <section className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">Inicio</h1>
      <p className="max-w-prose text-muted-foreground">
        Bienvenido. Desde el menú lateral accedes a los módulos disponibles para tu perfil.
      </p>
    </section>
  )
}
