/** Elige qué casillas llevan número en cada tabla: una figura de la lista o tocando las casillas. */
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { cn } from '@/lib/utils'
import { tamanoDelCentro } from './papel'
import { alternarCasilla, CENTRO, elegirFigura, figuraDeLista, FIGURAS } from './figuras'

interface EditorFigurasProps {
  figuras: string[]
  /** Enseña una sola figura, la de todas las tablas. */
  unaParaTodas: boolean
  /** Texto de la casilla central. */
  centro: string
  alCambiar: (figuras: string[]) => void
  deshabilitado: boolean
}

export function EditorFiguras({ figuras, unaParaTodas, centro, alCambiar, deshabilitado }: EditorFigurasProps) {
  const textoCentro = centro.trim() || 'LIBRE'
  const poner = (i: number, m: string) => alCambiar(figuras.map((f, j) => (unaParaTodas || j === i ? m : f)))
  const rotulo = (i: number) => (unaParaTodas ? 'Todas las tablas' : `Tabla ${i + 1}`)
  const visibles = unaParaTodas ? figuras.slice(0, 1) : figuras
  return (
    <div className="space-y-3">
      <div className={cn('grid gap-4', unaParaTodas ? 'max-w-64' : figuras.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3')}>
        {visibles.map((figura, i) => (
          <fieldset key={i} disabled={deshabilitado} className="min-w-0 space-y-2 disabled:opacity-60">
            <Label htmlFor={`figura-${i}`}>{rotulo(i)}</Label>
            <SelectNativo
              id={`figura-${i}`}
              value={figuraDeLista(figura)?.mascara ?? ''}
              onChange={(e) => poner(i, elegirFigura(e.target.value, figura))}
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
            <div className="grid max-w-40 grid-cols-5 gap-0.5" style={{ containerType: 'inline-size' }}>
              {Array.from('BINGO', (l) => (
                <span key={l} aria-hidden="true" className="text-center text-xs font-bold text-muted-foreground">
                  {l}
                </span>
              ))}
              {Array.from(figura, (c, j) => j === CENTRO && c === '0' ? (
                <button
                  key={j}
                  type="button"
                  aria-pressed={false}
                  aria-label={`${rotulo(i)}, centro libre: poner un número`}
                  title="Pulsa para poner un número en el centro"
                  onClick={() => poner(i, alternarCasilla(figura, j))}
                  className="flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-xs border border-primary/40 bg-accent text-center font-bold text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  style={{ fontSize: `${tamanoDelCentro(textoCentro, 18)}cqw`, lineHeight: 1.15 }}
                >
                  {textoCentro}
                </button>
              ) : (
                <button
                  key={j}
                  type="button"
                  aria-pressed={c === '1'}
                  aria-label={`${rotulo(i)}, fila ${Math.floor(j / 5) + 1}, columna ${'BINGO'[j % 5]}`}
                  onClick={() => poner(i, alternarCasilla(figura, j))}
                  className={cn(
                    'aspect-square rounded-xs border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    c === '1' ? 'border-primary bg-primary' : 'bg-muted hover:bg-accent',
                  )}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </div>
  )
}
