/**
 * Componentes SOLO para las pruebas, compartidos por todas las funcionalidades. Van aparte
 * de `soporte.tsx` porque la regla `react-refresh/only-export-components` no admite mezclar
 * componentes con otras exportaciones en un mismo archivo.
 */
import { useLocation } from 'react-router'

/** Muestra la ruta y la consulta actuales para poder comprobar la URL (`ubicacionActual()`). */
export function SondaUbicacion() {
  const ubicacion = useLocation()
  return <div data-testid="ubicacion">{`${ubicacion.pathname}${ubicacion.search}`}</div>
}
