/**
 * `true` mientras la consulta de medios (`matchMedia`) se cumple, y se actualiza
 * si cambia (girar el teléfono, redimensionar la ventana). Sin parpadeo: lee el
 * valor real en el primer pintado.
 */
import { useCallback, useSyncExternalStore } from 'react'

/**
 * Pantalla «compacta»: bajo el punto `xl` de Tailwind (80 rem = 1280 px). El menú lateral de `AppLayout` ocupa
 * 288 px desde `md`: con 820 px de pantalla al contenido le quedan ~470 y con 1024-1279 px, entre 670 y 930. Las tablas
 * de las listas (8-10 columnas) no caben ahí, así que hasta 1279 px se usa la lista de tarjetas y los filtros en hoja.
 * (Medido en Edge: a 1024 px, contratos se salía 240 px, casos 195, productos 159 y créditos 141.)
 */
export const PANTALLA_COMPACTA = '(width < 80rem)'

export function useCoincide(consulta: string): boolean {
  const suscribir = useCallback(
    (alCambiar: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => undefined
      const medios = window.matchMedia(consulta)
      medios.addEventListener('change', alCambiar)
      return () => medios.removeEventListener('change', alCambiar)
    },
    [consulta],
  )
  const leer = useCallback(
    () => typeof window.matchMedia === 'function' && window.matchMedia(consulta).matches,
    [consulta],
  )
  return useSyncExternalStore(suscribir, leer, () => false)
}
