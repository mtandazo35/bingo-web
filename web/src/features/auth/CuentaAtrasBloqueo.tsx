/**
 * Cuenta atrás visible mientras el servidor bloquea los intentos (429): cifras grandes y una barra que se vacía.
 * `role="timer"` no anuncia cada segundo a los lectores de pantalla (el aviso con el tiempo de espera ya se leyó
 * una vez).
 */
import { Timer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatearCuentaAtras } from './espera'

export function CuentaAtrasBloqueo({ restante, total }: { restante: number; total: number }) {
  const porcentaje = total > 0 ? Math.min(100, Math.max(0, (restante / total) * 100)) : 0
  return (
    <div className="rounded-lg border bg-muted/50 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Timer aria-hidden="true" className="size-4 shrink-0" />
          Podrás volver a intentarlo en
        </p>
        <span role="timer" className="text-xl font-semibold text-foreground tabular-nums">
          {formatearCuentaAtras(restante)}
        </span>
      </div>
      <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-border">
        <div
          className={cn(
            'h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear',
            'motion-reduce:transition-none',
          )}
          style={{ width: `${porcentaje}%` }}
        />
      </div>
    </div>
  )
}
