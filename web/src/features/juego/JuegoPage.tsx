/** El tablero de quien dirige el bingo: abrir partidas, cantar números, comprobar cartones y anotar ganadores. */
import { useState, type FormEvent, type ReactNode } from 'react'
import { Dices, MonitorPlay, Play, RotateCcw, Square, Trophy, Undo2, X } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router'
import { ConfirmarAccionDialog } from '@/components/ConfirmarAccionDialog'
import { EncabezadoDeFicha } from '@/components/EncabezadoDeFicha'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { RecursoNoEncontrado } from '@/components/RecursoNoEncontrado'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { tienePermiso, useAuth } from '@/features/auth/contract'
import { ApiError } from '@/lib/api'
import { textoDeError } from '@/lib/errores'
import { leerIdDeRuta } from '@/lib/formato'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'
import { useAccionDeJuego, useCompletos, useJuego, type EstadoDeJuego, type Partida } from './api'
import { cantada, letraDe, MAX_BOLA, nombreDeHoja, nombreDeJuego } from './bolas'
import { ComprobarHoja } from './ComprobarHoja'
import { TableroDeNumeros } from './TableroDeNumeros'

export function JuegoPage() {
  const id = leerIdDeRuta(useParams().id)
  const consulta = useJuego(id)
  useTituloDeDocumento(consulta.data ? `Jugar: ${consulta.data.evento.titulo}` : 'Jugar')
  if (id === null || (consulta.error instanceof ApiError && consulta.error.status === 404)) {
    return <RecursoNoEncontrado titulo="Bingo no encontrado" descripcion="Puede que se haya eliminado." volverA="/eventos" textoVolver="Volver a los bingos" />
  }
  // Con el tablero ya en pantalla, un corte de red no lo borra: se avisa y se sigue intentando.
  if (consulta.data === undefined) {
    return consulta.isError
      ? <ErrorDeCarga titulo="No se pudo cargar el juego" error={consulta.error} alReintentar={() => void consulta.refetch()} />
      : <CargandoLista texto="Cargando el tablero…" />
  }
  return <Tablero juego={consulta.data} sinConexion={consulta.isError} />
}

function Panel({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  )
}

function Tablero({ juego, sinConexion }: { juego: EstadoDeJuego; sinConexion: boolean }) {
  const { evento, partida, anteriores } = juego
  const { usuario } = useAuth()
  const gestiona = tienePermiso(usuario, 'eventos:gestionar') && !evento.archivado
  const accion = useAccionDeJuego(evento.id)
  const [cerrando, setCerrando] = useState(false)
  const conHoja = useSearchParams()[0].has('hoja')
  const abierta = partida?.abierta === true
  const jugadas = partida === null ? [] : abierta ? anteriores : [partida, ...anteriores]

  return (
    <div className="space-y-5">
      <EncabezadoDeFicha
        volver={{ a: `/eventos/${evento.id}`, texto: 'Volver al bingo' }}
        titulo={evento.titulo}
        insignias={partida !== null && <Badge variant={abierta ? 'exito' : 'neutro'}>Partida {partida.numero} {abierta ? 'en juego' : 'cerrada'}</Badge>}
        subtitulo={abierta ? nombreDeJuego(partida.tabla, evento.figuras) : undefined}
        acciones={
          <Button asChild variant="outline" size="sm">
            <a href={`/pantalla/${evento.id}`} target="_blank" rel="noreferrer"><MonitorPlay aria-hidden="true" />Pantalla para el público</a>
          </Button>
        }
      />
      {sinConexion && <p role="alert" className="text-sm font-medium text-destructive">Sin conexión con el servidor. Reintentando…</p>}
      {accion.error !== null && <p role="alert" className="text-sm font-medium text-destructive">{textoDeError(accion.error)}</p>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0 space-y-5">
          {abierta && (
            <section className="space-y-5 rounded-xl border bg-card p-4 sm:p-5">
              <Cantar
                partida={partida} gestiona={gestiona} ocupado={accion.isPending}
                alSacar={() => accion.mutate({ accion: 'cantar', partida: partida.id, numero: 0, cantadas: partida.bolas.length })}
                alAnular={() => accion.mutate({ accion: 'anular', partida: partida.id, cantadas: partida.bolas.length })}
                alCerrar={() => setCerrando(true)}
              />
              <TableroDeNumeros
                bolas={partida.bolas} deshabilitado={accion.isPending}
                alMarcar={gestiona ? (n) => accion.mutate({ accion: 'cantar', partida: partida.id, numero: n, cantadas: partida.bolas.length }) : undefined}
              />
              {gestiona && <p className="text-sm text-muted-foreground">Si usas bombo, pulsa en el tablero el número que salió.</p>}
            </section>
          )}
          {!abierta && (
            <NuevaPartida
              juego={juego} gestiona={gestiona} ocupado={accion.isPending}
              alAbrir={(tabla) => accion.mutate({ accion: 'abrir', tabla })}
              alReabrir={() => partida !== null && accion.mutate({ accion: 'reabrir', partida: partida.id })}
            />
          )}
          {jugadas.length > 0 && (
            <Panel titulo="Partidas jugadas">
              <ul className="divide-y text-sm">
                {jugadas.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
                    <span className="font-medium">Partida {p.numero} · {nombreDeJuego(p.tabla, evento.figuras)}</span>
                    <span className="text-muted-foreground">
                      {p.bolas.length} {p.bolas.length === 1 ? 'bola' : 'bolas'} · {p.ganadores.length === 0 ? 'sin ganador' : `Ganó: ${p.ganadores.map((g) => nombreDeHoja(g.hoja)).join(', ')}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        {/* Quien llega desde el QR de una hoja, en el teléfono, ve primero el resultado. */}
        <div className={cn('min-w-0 space-y-5', conHoja && 'max-xl:order-first')}>
          <ComprobarHoja juego={juego} gestiona={gestiona} />
          {abierta && (
            <>
              <Ganadores
                partida={partida} gestiona={gestiona} ocupado={accion.isPending}
                alQuitar={(hoja, tabla) => accion.mutate({ accion: 'quitar-premio', partida: partida.id, hoja, tabla })}
              />
              <Avance eventoId={evento.id} partida={partida} />
            </>
          )}
        </div>
      </div>

      {cerrando && partida !== null && (
        <ConfirmarAccionDialog
          titulo={`¿Cerrar la partida ${partida.numero}?`}
          descripcion={partida.ganadores.length === 0 ? 'Todavía no has anotado ningún ganador. Si la cierras por error, podrás reabrirla.' : 'Quedará guardada con sus ganadores y podrás empezar otra.'}
          textoConfirmar="Cerrar partida"
          textoEnCurso="Cerrando…"
          ejecutar={() => accion.mutateAsync({ accion: 'cerrar', partida: partida.id })}
          textoExito="Partida cerrada."
          alCerrar={() => setCerrando(false)}
        />
      )}
    </div>
  )
}

function Cantar({ partida, gestiona, ocupado, alSacar, alAnular, alCerrar }: {
  partida: Partida; gestiona: boolean; ocupado: boolean; alSacar: () => void; alAnular: () => void; alCerrar: () => void
}) {
  const ultima = partida.bolas.at(-1)
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div role="status" aria-label="Último número" className="flex size-28 shrink-0 flex-col items-center justify-center rounded-full border-8 border-oro bg-primary leading-none font-bold text-primary-foreground">
        {ultima === undefined ? <span className="text-3xl">—</span> : <><span className="text-xl">{letraDe(ultima)}</span><span className="text-5xl tabular-nums">{ultima}</span></>}
      </div>
      <div className="min-w-0 flex-1 basis-56 space-y-3">
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">{partida.bolas.length}</strong> de {MAX_BOLA} cantados
          {partida.bolas.length > 1 && <> · Antes: {partida.bolas.slice(-5, -1).reverse().map(cantada).join(', ')}</>}
        </p>
        {gestiona && (
          <div className="flex flex-wrap gap-2">
            <Button size="lg" disabled={ocupado || partida.bolas.length === MAX_BOLA} onClick={alSacar}><Dices aria-hidden="true" />Sacar número</Button>
            <Button size="lg" variant="outline" disabled={ocupado || ultima === undefined} onClick={alAnular}><Undo2 aria-hidden="true" />Anular el último</Button>
            <Button size="lg" variant="outline" disabled={ocupado} onClick={alCerrar}><Square aria-hidden="true" />Cerrar partida</Button>
          </div>
        )}
      </div>
    </div>
  )
}

function NuevaPartida({ juego: { evento, partida }, gestiona, ocupado, alAbrir, alReabrir }: {
  juego: EstadoDeJuego; gestiona: boolean; ocupado: boolean; alAbrir: (tabla: number) => void; alReabrir: () => void
}) {
  // Por defecto, la tabla que sigue a la última que se jugó.
  const siguiente = partida === null || partida.tabla === 0 ? 1 : (partida.tabla % evento.tablas_por_hoja) + 1
  const [tabla, setTabla] = useState<number | null>(null)
  if (!gestiona || evento.hojas === 0) {
    return (
      <Panel titulo="No hay ninguna partida en juego">
        <p className="text-sm text-muted-foreground">
          {evento.archivado ? 'El bingo está archivado. Restáuralo para jugar.' : evento.hojas === 0 ? 'Genera las hojas del bingo antes de empezar.' : 'Quien dirige el bingo todavía no la ha empezado.'}
        </p>
      </Panel>
    )
  }
  return (
    <Panel titulo="Empezar una partida">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e: FormEvent) => { e.preventDefault(); alAbrir(tabla ?? siguiente) }}>
        <div className="w-full space-y-1.5 sm:w-64">
          <Label htmlFor="tabla-en-juego">Qué se juega</Label>
          <SelectNativo id="tabla-en-juego" value={tabla ?? siguiente} onChange={(e) => setTabla(Number(e.target.value))}>
            {evento.figuras.map((_, i) => <option key={i} value={i + 1}>{nombreDeJuego(i + 1, evento.figuras)}</option>)}
            {evento.tablas_por_hoja > 1 && <option value={0}>Todas las tablas a la vez</option>}
          </SelectNativo>
        </div>
        <Button type="submit" disabled={ocupado}><Play aria-hidden="true" />Empezar</Button>
        {partida !== null && <Button type="button" variant="outline" disabled={ocupado} onClick={alReabrir}><RotateCcw aria-hidden="true" />Reabrir la partida {partida.numero}</Button>}
      </form>
      <p className="text-sm text-muted-foreground">Mientras haya una partida en juego no se pueden generar hojas nuevas.</p>
    </Panel>
  )
}

function Ganadores({ partida, gestiona, ocupado, alQuitar }: { partida: Partida; gestiona: boolean; ocupado: boolean; alQuitar: (hoja: number, tabla: number) => void }) {
  if (partida.ganadores.length === 0) return null
  return (
    <Panel titulo="Ganadores">
      <ul className="space-y-1 text-sm">
        {partida.ganadores.map((g) => (
          <li key={`${g.hoja}-${g.tabla}`} className="flex items-center gap-2">
            <Trophy aria-hidden="true" className="size-4 text-oro" />
            <span className="flex-1"><strong>{nombreDeHoja(g.hoja)}</strong> · tabla {g.tabla} · bola n.º {g.bola}</span>
            {gestiona && (
              <Button variant="ghost" size="icon-sm" disabled={ocupado} aria-label={`Quitar a la hoja ${g.hoja}`} title="Quitar" onClick={() => alQuitar(g.hoja, g.tabla)}>
                <X aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/** Cuenta TODAS las hojas generadas: el sistema no sabe cuáles se vendieron. Por eso no se anuncia en la pantalla del público. */
function Avance({ eventoId, partida }: { eventoId: number; partida: Partida }) {
  const { data } = useCompletos(eventoId, partida)
  if (data === undefined) return null
  return (
    <Panel titulo="Cómo va la partida">
      <dl className="grid grid-cols-2 gap-3">
        <div><dt className="text-xs text-muted-foreground">Cartones completos</dt><dd className="text-2xl font-semibold tabular-nums">{data.total.toLocaleString('es')}</dd></div>
        <div><dt className="text-xs text-muted-foreground">A un número</dt><dd className="text-2xl font-semibold tabular-nums">{data.a_uno.toLocaleString('es')}</dd></div>
      </dl>
      {data.total > 0 && (
        <ul className="max-h-40 overflow-y-auto text-sm">
          {data.hojas.map((h) => <li key={`${h.hoja}-${h.tabla}`}>{nombreDeHoja(h.hoja)} · tabla {h.tabla} · bola n.º {h.bola}</li>)}
          {data.total > data.hojas.length && <li className="text-muted-foreground">y {(data.total - data.hojas.length).toLocaleString('es')} más</li>}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">Cuenta todas las hojas generadas, también las que no se vendieron. El público no ve estos datos.</p>
    </Panel>
  )
}
