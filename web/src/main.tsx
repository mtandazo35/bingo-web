// Punto de entrada de la interfaz: aplica el tema y monta los proveedores y las rutas de la aplicación.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppRoutes } from '@/app/router'
import { AuthProvider } from '@/features/auth'
import { crearQueryClient } from '@/lib/queryClient'
import { iniciarTema } from '@/lib/tema'
import './index.css'

iniciarTema()

const queryClient = crearQueryClient()

const raiz = document.getElementById('root')
if (raiz === null) throw new Error('No se encontró el elemento #root.')

// Orden de los proveedores (el mismo que usa `renderConAplicacion` en las pruebas):
// QueryClient → Router → Sesión → resto.
createRoot(raiz).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <TooltipProvider>
            <AppRoutes />
          </TooltipProvider>
          <Toaster
            position="top-right"
            richColors
            closeButton
            containerAriaLabel="Notificaciones alt+T"
            toastOptions={{ closeButtonAriaLabel: 'Cerrar aviso' }}
          />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
