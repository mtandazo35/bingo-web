/**
 * Confirmación genérica de una acción que cambia datos (desactivar, restaurar, eliminar…).
 *
 * El diálogo se monta solo mientras está abierto (quien lo usa lo renderiza condicionalmente), así cada vez
 * nace sin errores ni estados anteriores. NO se cierra hasta que el servidor acepta: mientras la petición
 * está en curso los botones quedan deshabilitados y no se puede cerrar con Escape ni haciendo clic fuera; si
 * el servidor la rechaza (p. ej. un 409 de regla de negocio) el diálogo sigue abierto y muestra el motivo.
 *
 * `ejecutar` llama al servidor y lanza (normalmente un `ApiError`) si falla; el éxito se avisa con un `toast`
 * y el diálogo se cierra con `alCerrar`. `devolverFoco` devuelve el foco al control que abrió el diálogo
 * cuando el menú que lo abrió ya no existe.
 *
 * Opcional: `textoAConfirmar` obliga a escribir ese texto (sin distinguir mayúsculas ni espacios en los
 * extremos) antes de poder confirmar, para acciones que no se deshacen. Sin él, el diálogo es el de siempre.
 */
import { useId, useRef, useState, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { textoDeError } from '@/lib/errores'

/** Texto que rotula el campo cuando quien usa el diálogo no da uno propio. */
const ETIQUETA_POR_DEFECTO = 'Para confirmar, escribe el texto indicado'

/** `true` si lo escrito es el texto esperado: sin distinguir mayúsculas ni espacios en los extremos. */
function coincide(escrito: string, esperado: string): boolean {
  return escrito.trim().toLowerCase() === esperado.trim().toLowerCase()
}

export interface ConfirmarAccionDialogProps {
  titulo: string
  descripcion: string
  /** Contenido extra bajo la descripción: p. ej. una lista. */
  detalle?: ReactNode
  /** Texto del botón: «Desactivar». */
  textoConfirmar: string
  /** Texto del botón mientras la petición está en curso: «Desactivando…». */
  textoEnCurso: string
  /** Botón rojo (desactivar, eliminar) en vez del normal (restaurar). */
  destructiva?: boolean
  /** Llama al servidor; lanza si falla. */
  ejecutar: () => Promise<unknown>
  /** Aviso de éxito: «Usuario desactivado: Ana Pérez.». */
  textoExito: string
  /** Se llama al cerrar, con éxito o cancelando. */
  alCerrar: () => void
  /** Devuelve el foco al control que abrió el diálogo (el menú ya no existe). */
  devolverFoco?: () => void
  /** Cómo explicar un error dentro del diálogo. Por defecto, su mensaje (`textoDeError`). */
  explicarError?: (error: unknown) => ReactNode
  /**
   * Si viene (y no está en blanco), el botón de confirmar queda deshabilitado hasta que se escriba este texto en el
   * campo del diálogo: sin distinguir mayúsculas y recortando los espacios de los extremos. Sin él no hay campo.
   */
  textoAConfirmar?: string
  /** Rótulo del campo que pide `textoAConfirmar`: «Para confirmar, escribe el código del registro». */
  etiquetaDelTexto?: string
}

export function ConfirmarAccionDialog({
  titulo,
  descripcion,
  detalle,
  textoConfirmar,
  textoEnCurso,
  destructiva = false,
  ejecutar,
  textoExito,
  alCerrar,
  devolverFoco,
  explicarError = textoDeError,
  textoAConfirmar,
  etiquetaDelTexto = ETIQUETA_POR_DEFECTO,
}: ConfirmarAccionDialogProps) {
  // Envuelto en un objeto: un error puede ser cualquier valor (incluso `undefined`).
  const [fallo, setFallo] = useState<{ error: unknown } | null>(null)
  const [pendiente, setPendiente] = useState(false)
  const [escrito, setEscrito] = useState('')
  const idDelCampo = useId()
  const idDeLaAyuda = useId()
  const campo = useRef<HTMLInputElement>(null)
  // Un texto en blanco no se puede escribir: no se exige (el diálogo quedaría sin salida).
  const esperado = textoAConfirmar?.trim() ?? ''
  const exigeTexto = esperado !== ''
  const confirmado = !exigeTexto || coincide(escrito, esperado)

  async function confirmar() {
    if (!confirmado) return
    setFallo(null)
    setPendiente(true)
    try {
      await ejecutar()
      toast.success(textoExito)
      alCerrar()
    } catch (e) {
      setFallo({ error: e })
    } finally {
      setPendiente(false)
    }
  }

  return (
    <AlertDialog
      open
      onOpenChange={(abierto) => {
        if (!abierto && !pendiente) alCerrar()
      }}
    >
      <AlertDialogContent
        onOpenAutoFocus={(evento) => {
          // Con campo de confirmación, el foco empieza en él (sin él, Radix lo pone en «Cancelar»).
          if (!exigeTexto) return
          evento.preventDefault()
          campo.current?.focus()
        }}
        onCloseAutoFocus={() => devolverFoco?.()}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descripcion}</AlertDialogDescription>
          {detalle}
        </AlertDialogHeader>
        {exigeTexto && (
          <div className="space-y-2">
            <Label htmlFor={idDelCampo}>{etiquetaDelTexto}</Label>
            <Input
              id={idDelCampo}
              ref={campo}
              value={escrito}
              onChange={(evento) => setEscrito(evento.target.value)}
              disabled={pendiente}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={idDeLaAyuda}
            />
            <p id={idDeLaAyuda} className="text-xs text-muted-foreground">
              Escríbelo tal cual:{' '}
              <span className="break-all font-mono font-medium text-foreground">{esperado}</span>. No importan las
              mayúsculas.
            </p>
          </div>
        )}
        {fallo !== null && (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>{explicarError(fallo.error)}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pendiente}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant={destructiva ? 'destructive' : 'default'}
            disabled={pendiente || !confirmado}
            onClick={(evento) => {
              // Radix cerraría el diálogo al instante; aquí se cierra solo si el servidor acepta.
              evento.preventDefault()
              void confirmar()
            }}
          >
            {pendiente ? textoEnCurso : textoConfirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
