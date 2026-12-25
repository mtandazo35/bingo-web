/** Preparar una jugada: qué tablas de la hoja se juegan a la vez y qué hojas entran. */
import { useState, type FormEvent } from 'react'
import { Play, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { nombreDeFigura } from '@/features/eventos/figuras'
import { cn } from '@/lib/utils'
import type { EstadoDeJuego } from './api'
import { Panel } from './Panel'

export interface DatosDeJugada {
  tablas: number[]
  desde: number
  hasta: number
}

interface Props {
  juego: EstadoDeJuego
  gestiona: boolean
  ocupado: boolean
  alAbrir: (d: DatosDeJugada) => void
  alReabrir: () => void
}

/** Por defecto, la tabla que sigue a la última que se jugó sola; si se jugaban varias, las mismas. */
function porDefecto({ evento, partida }: EstadoDeJuego): number[] {
  if (partida === null) return [1]
  return partida.tablas.length > 1 ? partida.tablas : [(partida.tablas[0] % evento.tablas_por_hoja) + 1]
}

export function NuevaPartida({ juego, gestiona, ocupado, alAbrir, alReabrir }: Props) {
  const { evento, partida } = juego
  const [elegidas, setElegidas] = useState<number[] | null>(null)
  const [desde, setDesde] = useState<string | null>(null)
  const [hasta, setHasta] = useState<string | null>(null)
  if (!gestiona || evento.hojas === 0) {
    return (
      <Panel titulo="No hay ninguna jugada en curso">
        <p className="text-sm text-muted-foreground">
          {evento.archivado ? 'El bingo está archivado. Restáuralo para jugar.' : evento.hojas === 0 ? 'Genera las hojas del bingo antes de empezar.' : 'Quien dirige el bingo todavía no la ha empezado.'}
        </p>
      </Panel>
    )
  }
  const tablas = elegidas ?? porDefecto(juego)
  const todas = evento.figuras.map((_, i) => i + 1)
  const alternar = (t: number) => setElegidas(tablas.includes(t) ? tablas.filter((x) => x !== t) : [...tablas, t].sort((a, b) => a - b))
  const desdeV = desde ?? String(evento.primera_hoja)
  const hastaV = hasta ?? String(evento.ultima_hoja)

  function enviar(e: FormEvent) {
    e.preventDefault()
    alAbrir({ tablas, desde: Number(desdeV), hasta: Number(hastaV) })
  }
  return (
    <Panel titulo="Iniciar jugada">
      <form className="space-y-5" onSubmit={enviar}>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-medium">Tablas que se juegan</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {evento.figuras.map((figura, i) => {
              const t = i + 1
              const activa = tablas.includes(t)
              return (
                <label
                  key={t}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
                    activa ? 'border-primary bg-accent' : 'hover:border-primary/40',
                  )}
                >
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={activa} onChange={() => alternar(t)} />
                  <span aria-hidden="true" className="grid w-9 shrink-0 grid-cols-5 gap-px">
                    {[...figura].map((c, j) => <span key={j} className={cn('aspect-square rounded-[1px]', c === '1' ? 'bg-primary' : 'bg-border')} />)}
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">Tabla {t}</span>
                    <span className="block text-muted-foreground">{nombreDeFigura(figura)}</span>
                  </span>
                </label>
              )
            })}
          </div>
          {todas.length > 1 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setElegidas(tablas.length === todas.length ? [1] : todas)}>
              {tablas.length === todas.length ? 'Dejar solo la primera' : 'Marcar todas'}
            </Button>
          )}
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Hojas que entran</legend>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-32 space-y-1.5">
              <Label htmlFor="jugada-desde">Desde la hoja</Label>
              <Input id="jugada-desde" type="number" required min={evento.primera_hoja} max={evento.ultima_hoja} value={desdeV} onChange={(e) => setDesde(e.target.value)} />
            </div>
            <div className="w-32 space-y-1.5">
              <Label htmlFor="jugada-hasta">Hasta la hoja</Label>
              <Input id="jugada-hasta" type="number" required min={Number(desdeV) || evento.primera_hoja} max={evento.ultima_hoja} value={hastaV} onChange={(e) => setHasta(e.target.value)} />
            </div>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Pon solo las que vendiste: las demás no cuentan ni pueden ganar.</p>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" disabled={ocupado || tablas.length === 0}><Play aria-hidden="true" />Empezar</Button>
          {partida !== null && <Button type="button" size="lg" variant="outline" disabled={ocupado} onClick={alReabrir}><RotateCcw aria-hidden="true" />Reabrir la jugada {partida.numero}</Button>}
        </div>
      </form>
      <p className="text-sm text-muted-foreground">Mientras haya una jugada en curso no se pueden generar hojas nuevas.</p>
    </Panel>
  )
}
