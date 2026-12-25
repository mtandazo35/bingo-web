/**
 * El icono de estado de un aviso modal: un círculo con el color suave del estado y el símbolo encima. Va
 * dentro de `AlertDialogHeader`, antes del título; el título y el texto siguen diciendo qué pasó, así que el
 * icono es decorativo (`aria-hidden`): el estado nunca se comunica solo con color.
 */
import { CircleCheck, Info, TriangleAlert, CircleX } from 'lucide-react'
import { AlertDialogMedia } from '@/components/ui/alert-dialog'
import { cn } from '@/lib/utils'

export type TonoDeAviso = 'ok' | 'aviso' | 'alerta' | 'info'

const ESTILO: Record<TonoDeAviso, string> = {
  ok: 'bg-ok-suave text-ok',
  aviso: 'bg-aviso-suave text-aviso',
  alerta: 'bg-alerta-suave text-alerta',
  info: 'bg-accent text-accent-foreground',
}

const ICONO = {
  ok: CircleCheck,
  aviso: TriangleAlert,
  alerta: CircleX,
  info: Info,
} as const

interface IconoDeAvisoProps {
  tono: TonoDeAviso
  className?: string
}

export function IconoDeAviso({ tono, className }: IconoDeAvisoProps) {
  const Icono = ICONO[tono]
  return (
    <AlertDialogMedia data-tono={tono} aria-hidden="true" className={cn('rounded-full', ESTILO[tono], className)}>
      <Icono />
    </AlertDialogMedia>
  )
}
