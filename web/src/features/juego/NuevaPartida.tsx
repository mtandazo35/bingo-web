/** Preparar una jugada: qué tablas de la hoja se juegan a la vez y qué hojas entran. */
import { useState, type FormEvent } from 'react'
import { Flag, Play, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { nombreDeFigura } from '@/features/eventos/figuras'
import { cn } from '@/lib/utils'
import type { EstadoDeJuego, Modalidad, Sigue } from './api'
import { nombreDeCuadro } from './bolas'
import { comoSeGana, LIBRE, MODALIDADES, modalidadDe, seJuega, SIGUE } from './modalidades'
import { Panel } from './Panel'

export interface DatosDeJugada {
  modalidad: Modalidad
  sigue: Sigue | ''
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
  /** Dar el bingo por terminado, desde su tablero. */
  alTerminar?: () => void
  alContinuar: () => void
}

/** Columnas según cuántas tablas lleva la hoja, para que ninguna quede suelta en otra fila. Mandan el ancho del panel. */
const COLUMNAS: Readonly<Record<number, string>> = { 4: '@5xl:grid-cols-4', 6: '@4xl:grid-cols-3' }

/** Por defecto, la tabla que sigue a la última que se jugó sola; si se jugaban varias, las mismas. */
function porDefecto({ evento, partida }: EstadoDeJuego): number[] {
  if (partida === null) return [1]
  return partida.tablas.length > 1 ? partida.tablas : [(partida.tablas[0] % evento.tablas_por_hoja) + 1]
}

export function NuevaPartida({ juego, gestiona, ocupado, alAbrir, alReabrir, alTerminar, alContinuar }: Props) {
  const { evento, partida } = juego
  const [elegidas, setElegidas] = useState<number[] | null>(null)
  const [forma, setForma] = useState<Modalidad>(partida?.modalidad ?? 'llena')
  const [luego, setLuego] = useState<Sigue>(partida?.sigue || 'quina')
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
  if (evento.terminado) {
    return (
      <Panel titulo="El bingo terminó">
        <p className="text-sm text-muted-foreground">Ya no se empiezan más jugadas. Si fue por error o quieres jugar otra, puedes continuarlo.</p>
        <Button type="button" size="lg" variant="outline" disabled={ocupado} onClick={alContinuar}><RotateCcw aria-hidden="true" />Continuar el bingo</Button>
      </Panel>
    )
  }
  const tablas = elegidas ?? porDefecto(juego)
  const todas = evento.figuras.map((_, i) => i + 1)
  const alternar = (t: number) => setElegidas(tablas.includes(t) ? tablas.filter((x) => x !== t) : [...tablas, t].sort((a, b) => a - b))
  const desdeV = desde ?? String(evento.primera_hoja)
  const hastaV = hasta ?? String(evento.ultima_hoja)

  const sirve = (m: Modalidad) => tablas.every((t) => seJuega(m, evento.figuras[t - 1]))
  // Una letra X sin quina solo puede seguir con la tabla llena.
  const sigue = sirve(luego) ? luego : 'llena'

  function enviar(e: FormEvent) {
    e.preventDefault()
    alAbrir({ modalidad: forma, sigue: forma === 'loco' ? sigue : '', tablas, desde: Number(desdeV), hasta: Number(hastaV) })
  }
  return (
    <Panel titulo="Nueva jugada">
      <form className="@container space-y-6" onSubmit={enviar}>
        <fieldset aria-labelledby="jugada-tablas">
          <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
            <span id="jugada-tablas" className="text-sm font-medium">{evento.sin_rotulo ? 'Cuadros que se juegan' : 'Tablas que se juegan'}</span>
            {todas.length > 1 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setElegidas(tablas.length === todas.length ? [1] : todas)}>
                {tablas.length === todas.length ? (evento.sin_rotulo ? 'Dejar solo el primero' : 'Dejar solo la primera') : evento.sin_rotulo ? 'Marcar todos' : 'Marcar todas'}
              </Button>
            )}
          </div>
          <div className={cn('grid grid-cols-2 gap-3', COLUMNAS[evento.figuras.length])}>
            {evento.figuras.map((figura, i) => {
              const t = i + 1
              const activa = tablas.includes(t)
              return (
                <label
                  key={t}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-lg border p-3 @3xl:gap-4 @3xl:p-4 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
                    activa ? 'border-primary bg-accent' : 'hover:border-primary/40',
                  )}
                >
                  <input type="checkbox" className="size-4 shrink-0 accent-primary @3xl:size-5" checked={activa} onChange={() => alternar(t)} />
                  <span aria-hidden="true" className="grid w-9 shrink-0 grid-cols-5 gap-px @3xl:w-18 @3xl:gap-0.5">
                    {[...figura].map((c, j) => <span key={j} className={cn('aspect-square rounded-[1px]', c === '1' ? 'bg-primary' : 'bg-border')} />)}
                  </span>
                  <span className="min-w-0 text-sm @3xl:text-base">
                    <span className="block font-medium @3xl:text-lg">{nombreDeCuadro(evento, t)}</span>
                    <span className="block text-muted-foreground">{nombreDeFigura(figura)}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Cómo se gana</legend>
          <div className="grid gap-3 @lg:grid-cols-2">
            {MODALIDADES.map((m) => {
              const posible = sirve(m.clave)
              const { dibujo, explicacion } = comoSeGana(m.clave, tablas.map((t) => evento.figuras[t - 1]))
              return (
                <label
                  key={m.clave}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border p-3 @3xl:gap-4 @3xl:p-4 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
                    posible ? 'cursor-pointer' : 'opacity-60',
                    forma === m.clave ? 'border-primary bg-accent' : posible && 'hover:border-primary/40',
                  )}
                >
                  <input type="radio" name="modalidad" className="size-4 shrink-0 accent-primary @3xl:size-5" disabled={!posible} checked={forma === m.clave} onChange={() => setForma(m.clave)} />
                  <span aria-hidden="true" className="grid w-9 shrink-0 grid-cols-5 gap-px @3xl:w-18 @3xl:gap-0.5">
                    {[...dibujo].map((c, j) => <span key={j} className={cn('aspect-square rounded-[1px]', c === '1' ? 'bg-primary' : c === LIBRE ? 'border border-primary' : 'bg-border')} />)}
                  </span>
                  <span className="min-w-0 text-sm @3xl:text-base">
                    <span className="block font-medium @3xl:text-lg">{m.nombre}</span>
                    <span className="block text-muted-foreground">{posible ? explicacion : 'La figura de las tablas elegidas no lo permite.'}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
        {forma === 'loco' && (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Si nadie tiene los 5 primeros números, se sigue con</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {SIGUE.map((s) => (
                <label key={s} className={cn('flex items-center gap-2 text-sm', sirve(s) ? 'cursor-pointer' : 'opacity-60')}>
                  <input type="radio" name="sigue" className="size-4 shrink-0 accent-primary" disabled={!sirve(s)} checked={sigue === s} onChange={() => setLuego(s)} />
                  {modalidadDe(s).nombre}
                </label>
              ))}
            </div>
          </fieldset>
        )}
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
          <Button type="submit" size="lg" disabled={ocupado || tablas.length === 0 || !sirve(forma)}><Play aria-hidden="true" />Empezar</Button>
          {partida !== null && <Button type="button" size="lg" variant="outline" disabled={ocupado} onClick={alReabrir}><RotateCcw aria-hidden="true" />Reabrir la jugada {partida.numero}</Button>}
          {partida !== null && alTerminar && <Button type="button" size="lg" variant="outline" disabled={ocupado} onClick={alTerminar}><Flag aria-hidden="true" />Terminar el bingo</Button>}
        </div>
      </form>
      <p className="text-sm text-muted-foreground">Mientras haya una jugada en curso no se pueden generar hojas nuevas.</p>
    </Panel>
  )
}
