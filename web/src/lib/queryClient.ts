import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'

/**
 * Cliente de TanStack Query de la aplicación.
 *
 * Los errores 4xx son respuestas definitivas del servidor (no tiene sentido
 * repetirlas); solo se reintenta una vez ante fallos de red (status 0) o 5xx.
 */
export function crearQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (intentos, error) => {
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
          return intentos < 1
        },
      },
      mutations: { retry: false },
    },
  })
}
