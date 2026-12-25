/**
 * Error del servidor o de conexión al iniciar sesión. Bien visible pero sin alarmismo: el texto va en el color
 * normal (máximo contraste) y el rojo queda en el borde, el fondo tenue y el icono. `Alert` ya lleva
 * `role="alert"`, así que se anuncia al aparecer; con `tabIndex={-1}` puede recibir el foco por programa (no entra
 * en el orden de Tab).
 */
import { CircleAlert } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'

interface AvisoErrorLoginProps {
  mensaje: string
  /**
   * Lleva el foco al aviso al aparecer. Se usa cuando el error no tiene un campo al que volver (bloqueo por
   * demasiados intentos, fallo del servidor o de la conexión): sin esto el foco se pierde en `<body>` porque el
   * botón se deshabilita mientras envía.
   */
  enfocar?: boolean
}

export function AvisoErrorLogin({ mensaje, enfocar = false }: AvisoErrorLoginProps) {
  const aviso = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (enfocar) aviso.current?.focus()
  }, [enfocar])

  return (
    <Alert ref={aviso} tabIndex={-1} className="border-destructive/40 bg-destructive/5 *:[svg]:text-destructive">
      <CircleAlert aria-hidden="true" />
      <AlertDescription className="text-foreground">{mensaje}</AlertDescription>
    </Alert>
  )
}
