/**
 * Modal de alta: «Nuevo registro» se abre ENCIMA de su lista en vez de en una pantalla aparte. La ruta se
 * conserva (`/ejemplos/nuevo` pinta la lista y este modal encima), así que el botón Atrás lo cierra, un enlace
 * directo lo abre y al guardar el formulario navega a la ficha como siempre.
 *
 * Cerrar (X, Escape o clic fuera) vuelve a `volverA`. Si hay cambios sin guardar, primero pregunta
 * «¿Descartar los cambios?» y solo sale si la persona lo confirma.
 *
 * El contenido se desplaza dentro del modal cuando no cabe (formularios largos).
 */
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'

export type TamanoDeModal = 'mediano' | 'grande' | 'completo'

const ANCHO: Record<TamanoDeModal, string> = {
  mediano: 'sm:max-w-2xl',
  grande: 'sm:max-w-4xl',
  completo: 'sm:max-w-[min(72rem,calc(100%-4rem))]',
}

interface ModalDeAltaProps {
  /** «Nuevo ejemplo»: título del modal y de la pestaña del navegador. */
  titulo: string
  /** Una línea bajo el título (qué campos son obligatorios, por ejemplo). */
  descripcion?: ReactNode
  /** A dónde vuelve al cerrar sin guardar (la lista). */
  volverA: string
  /** Hay cambios sin guardar: cerrar pregunta antes. */
  sucio: boolean
  tamano?: TamanoDeModal
  /** Se llama al confirmar «Descartar y salir» (p. ej. para borrar el borrador guardado en el navegador). */
  alDescartar?: () => void
  children: ReactNode
}

export function ModalDeAlta({
  titulo,
  descripcion,
  volverA,
  sucio,
  tamano = 'mediano',
  alDescartar,
  children,
}: ModalDeAltaProps) {
  useTituloDeDocumento(titulo)
  const navigate = useNavigate()
  const [preguntando, setPreguntando] = useState(false)

  function cerrar() {
    if (sucio) {
      setPreguntando(true)
      return
    }
    void navigate(volverA)
  }

  return (
    <>
      <Dialog
        open
        onOpenChange={(abierto) => {
          if (!abierto) cerrar()
        }}
      >
        <DialogContent
          data-slot="modal-de-alta"
          className={cn('flex max-h-[92dvh] w-full flex-col gap-0 overflow-hidden p-0', ANCHO[tamano])}
        >
          <DialogHeader className="border-b px-6 py-4 pr-12">
            <DialogTitle>{titulo}</DialogTitle>
            {descripcion !== undefined && <DialogDescription>{descripcion}</DialogDescription>}
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        </DialogContent>
      </Dialog>
      {preguntando && (
        <AlertDialog
          open
          onOpenChange={(abierto) => {
            if (!abierto) setPreguntando(false)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Descartar los cambios?</AlertDialogTitle>
              <AlertDialogDescription>Tienes cambios sin guardar. Si sales ahora, se perderán.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Seguir editando</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={(evento) => {
                  evento.preventDefault()
                  setPreguntando(false)
                  alDescartar?.()
                  void navigate(volverA)
                }}
              >
                Descartar y salir
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  )
}
