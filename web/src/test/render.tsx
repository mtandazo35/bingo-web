import type { ReactElement } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, type RenderResult } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { vi } from 'vitest'
import { MemoryRouter } from 'react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthContext, type AuthContextValue, type EstadoAuth, type Me } from '@/features/auth/contract'

export interface OpcionesRender {
  /** Persona autenticada. `null` (por defecto) = sin sesión. */
  usuario?: Me | null
  /** Ruta inicial del router en memoria. Por defecto `/`. */
  ruta?: string
  /** Fuerza el estado de sesión (por defecto: `autenticado` si hay usuario, si no `anonimo`). */
  estado?: EstadoAuth
  /** Sustituye funciones del contexto (`login`, `logout`, `refrescar`). */
  auth?: Partial<AuthContextValue>
}

export interface ResultadoRender extends RenderResult {
  /** Instancia de user-event lista para usar: `await user.click(...)`. */
  user: UserEvent
  queryClient: QueryClient
  /** Valor del contexto de sesión usado; `login/logout/refrescar` son `vi.fn()`. */
  auth: AuthContextValue
}

/**
 * Renderiza `ui` con todo lo que necesita una pantalla de la aplicación:
 * TanStack Query (sin reintentos), router en memoria y un contexto de sesión fijo.
 * Mismo orden de proveedores que `src/main.tsx`: QueryClient → Router → Sesión.
 *
 * Las peticiones a la API se simulan con MSW (`server.use(...)` de `./server`).
 */
export function renderConAplicacion(
  ui: ReactElement,
  { usuario = null, ruta = '/', estado, auth: sustituciones }: OpcionesRender = {},
): ResultadoRender {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  const auth: AuthContextValue = {
    estado: estado ?? (usuario ? 'autenticado' : 'anonimo'),
    usuario,
    login: vi.fn(() => Promise.resolve()),
    logout: vi.fn(() => Promise.resolve()),
    refrescar: vi.fn(() => Promise.resolve()),
    ...sustituciones,
  }

  const resultado = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ruta]}>
        <AuthContext.Provider value={auth}>
          <TooltipProvider>{ui}</TooltipProvider>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  return { ...resultado, user: userEvent.setup(), queryClient, auth }
}
