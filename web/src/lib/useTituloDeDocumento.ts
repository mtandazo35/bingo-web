/**
 * Título de la pestaña por pantalla (WCAG 2.4.2: «Titulado de páginas»).
 *
 * `useTituloDeDocumento('Usuarios')` pone «Usuarios — <aplicación>» mientras la pantalla está montada y, al
 * desmontarse, deja el título que había antes. Si el título cambia con la pantalla montada (p. ej. el nombre de un
 * registro al cargar su detalle) se actualiza sin perder el título original.
 */
import { useEffect } from 'react'

/** Nombre que se muestra de la aplicación (docs/interfaz.md sección 1). Lo cambia `nuevo-sistema.ps1`. */
export const NOMBRE_APLICACION = 'bingo-web'

export function useTituloDeDocumento(titulo: string): void {
  useEffect(() => {
    const anterior = document.title
    document.title = `${titulo} — ${NOMBRE_APLICACION}`
    return () => {
      document.title = anterior
    }
  }, [titulo])
}
