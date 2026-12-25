/** Los 75 números por letra. En el teléfono, cinco columnas como en el cartón; en pantallas anchas, una fila por letra. */
import { cn } from '@/lib/utils'
import { LETRAS } from './bolas'

interface Props {
  bolas: readonly number[]
  /** Con ella los que faltan son botones para marcar la bola que salió del bombo. */
  alMarcar?: (n: number) => void
  deshabilitado?: boolean
}

export function TableroDeNumeros({ bolas, alMarcar, deshabilitado = false }: Props) {
  const salidos = new Set(bolas)
  const ultima = bolas.at(-1)
  return (
    <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-1" role="group" aria-label="Tablero de números">
      {LETRAS.map((letra, i) => (
        <div key={letra} className="grid gap-1.5 sm:grid-cols-[repeat(16,minmax(0,1fr))]">
          <span className="flex h-9 items-center justify-center rounded-md bg-sidebar text-lg font-bold text-sidebar-foreground" aria-hidden="true">{letra}</span>
          {Array.from({ length: 15 }, (_, j) => i * 15 + j + 1).map((n) => {
            const salio = salidos.has(n)
            const clase = cn(
              'flex h-9 min-w-0 items-center justify-center rounded-md border text-sm font-semibold tabular-nums pointer-coarse:h-11',
              salio ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground',
              n === ultima && 'ring-3 ring-oro',
            )
            if (alMarcar === undefined || salio) return <span key={n} className={clase} aria-label={salio ? `${n}, cantado` : undefined}>{n}</span>
            return (
              <button
                key={n} type="button" disabled={deshabilitado} onClick={() => alMarcar(n)} aria-label={`Marcar ${letra} ${n}`}
                className={cn(clase, 'outline-none hover:border-primary hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50')}
              >
                {n}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
