/** Elige qué casillas llevan número en cada tabla: una figura de la lista o tocando las casillas. */
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { cn } from '@/lib/utils'
import { alternarCasilla, CENTRO, FIGURAS, nombreDeFigura } from './figuras'

interface EditorFigurasProps {
  figuras: string[]
  alCambiar: (figuras: string[]) => void
  deshabilitado: boolean
}

export function EditorFiguras({ figuras, alCambiar, deshabilitado }: EditorFigurasProps) {
  const poner = (i: number, m: string) => alCambiar(figuras.map((f, j) => (j === i ? m : f)))
  return (
    <div className="space-y-3">
      <div className={cn('grid grid-cols-2 gap-4', figuras.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3')}>
        {figuras.map((figura, i) => (
          <fieldset key={i} disabled={deshabilitado} className="min-w-0 space-y-2 disabled:opacity-60">
            <Label htmlFor={`figura-${i}`}>Tabla {i + 1}</Label>
            <SelectNativo
              id={`figura-${i}`}
              value={FIGURAS.some((f) => f.mascara === figura) ? figura : ''}
              onChange={(e) => poner(i, e.target.value)}
            >
              <option value="" disabled>
                Personalizada
              </option>
              {FIGURAS.map((f) => (
                <option key={f.nombre} value={f.mascara}>
                  {f.nombre}
                </option>
              ))}
            </SelectNativo>
            <div className="grid max-w-40 grid-cols-5 gap-0.5">
              {Array.from(figura, (c, j) => (
                <button
                  key={j}
                  type="button"
                  disabled={j === CENTRO}
                  aria-pressed={c === '1'}
                  aria-label={`Tabla ${i + 1}, fila ${Math.floor(j / 5) + 1}, columna ${'BINGO'[j % 5]}`}
                  onClick={() => poner(i, alternarCasilla(figura, j))}
                  className={cn(
                    'aspect-square rounded-xs border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    j === CENTRO ? 'border-dashed bg-transparent' : c === '1' ? 'border-primary bg-primary' : 'bg-muted hover:bg-accent',
                  )}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {figuras.length > 1 && !deshabilitado && (
        <Button type="button" variant="outline" size="sm" onClick={() => alCambiar(figuras.map(() => figuras[0]))}>
          Usar «{nombreDeFigura(figuras[0])}» en todas
        </Button>
      )}
    </div>
  )
}
