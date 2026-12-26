/** El tablero de quien dirige el bingo: abrir jugadas, cantar números, comprobar cartones y anotar ganadores. */
import { useState, type ReactNode } from 'react'
import { Dices, Flag, MonitorPlay, Square, Trophy, Undo2, X } from 'lucide-react'
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { ConfirmarAccionDialog } from '@/components/ConfirmarAccionDialog'
import { EncabezadoDeFicha } from '@/components/EncabezadoDeFicha'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { RecursoNoEncontrado } from '@/components/RecursoNoEncontrado'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { tienePermiso, useAuth } from '@/features/auth/contract'
import { ApiError } from '@/lib/api'
import { textoDeError } from '@/lib/errores'
import { leerIdDeRuta } from '@/lib/formato'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'
import { useAccionDeJuego, useCompletos, useJuego, type EstadoDeJuego, type Partida } from './api'
import { cantada, letraDe, MAX_BOLA, nombreDeJuego, nombreDeTabla } from './bolas'
import { ComprobarHoja } from './ComprobarHoja'
import { modalidadDe, pasoElLoco } from './modalidades'
import { NuevaPartida } from './NuevaPartida'
import { Panel } from './Panel'
import { TableroDeNumeros } from './TableroDeNumeros'

export function JuegoPage() {
  const id = leerIdDeRuta(useParams().id)
  const { usuario } = useAuth()
  const { pathname, search } = useLocation()
  const dirige = tienePermiso(usuario, 'eventos:jugar')
  const consulta = useJuego(id)
  useTituloDeDocumento(consulta.data ? `Jugar: ${consulta.data.evento.titulo}` : 'Jugar')
  if (id === null || (consulta.error instanceof ApiError && consulta.error.status === 404)) {
    return <RecursoNoEncontrado titulo="Bingo no encontrado" descripcion="Puede que se haya eliminado." volverA="/eventos" textoVolver="Volver a los bingos" />
  }
  // El QR impreso y los botones «Jugar» entran por el bingo; para quien dirige, el tablero está en «Iniciar jugada».
  if (dirige && !pathname.startsWith('/jugar/')) return <Navigate to={`/jugar/${id}${search}`} replace />
  // Con el tablero ya en pantalla, un corte de red no lo borra: se avisa y se sigue intentando.
  if (consulta.data === undefined) {
    return consulta.isError
      ? <ErrorDeCarga titulo="No se pudo cargar el juego" error={consulta.error} alReintentar={() => void consulta.refetch()} />
      : <CargandoLista texto="Cargando el tablero…" />
  }
  return <Tablero juego={consulta.data} sinConexion={consulta.isError} />
}

function Tablero({ juego, sinConexion }: { juego: EstadoDeJuego; sinConexion: boolean }) {
  const { evento, partida, anteriores } = juego
  const { usuario } = useAuth()
  const dirige = tienePermiso(usuario, 'eventos:jugar')
  const gestiona = dirige && !evento.archivado
  const accion = useAccionDeJuego(evento.id)
  const [cerrando, setCerrando] = useState(false)
  const [terminando, setTerminando] = useState(false)
  const conHoja = useSearchParams()[0].has('hoja')
  const abierta = partida?.abierta === true
  const jugadas = partida === null ? [] : abierta ? anteriores : [partida, ...anteriores]

  return (
    <div className="space-y-5">
      <EncabezadoDeFicha
        volver={dirige ? { a: `/jugar?bingo=${evento.id}`, texto: 'Volver a iniciar jugada' } : { a: `/eventos/${evento.id}`, texto: 'Volver al bingo' }}
        titulo={evento.titulo}
        insignias={partida !== null && <Badge variant={abierta ? 'exito' : 'neutro'}>{evento.terminado ? 'Bingo terminado' : `Jugada ${partida.numero} ${abierta ? 'en juego' : 'cerrada'}`}</Badge>}
        subtitulo={abierta ? nombreDeJuego(partida, evento) : undefined}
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
                partida={partida} gestiona={gestiona} ocupado={accion.isPending} falta={dirige && (
                  <LoQueFalta
                    evento={evento} partida={partida} gestiona={gestiona} ocupado={accion.isPending}
                    alAnotar={(que, hoja, tabla) => accion.mutate({ accion: que, partida: partida.id, hoja, tabla })}
                  />
                )}
                alSacar={() => accion.mutate({ accion: 'cantar', partida: partida.id, numero: 0, cantadas: partida.bolas.length })}
                alAnular={() => accion.mutate({ accion: 'anular', partida: partida.id, cantadas: partida.bolas.length })}
                alCerrar={() => setCerrando(true)}
                alTerminar={() => setTerminando(true)}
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
              alAbrir={(d) => accion.mutate({ accion: 'abrir', ...d })}
              alReabrir={() => partida !== null && accion.mutate({ accion: 'reabrir', partida: partida.id })}
              alTerminar={() => setTerminando(true)}
              alContinuar={() => partida !== null && accion.mutate({ accion: 'continuar', partida: partida.id })}
            />
          )}
          {jugadas.length > 0 && (
            <Panel titulo="Jugadas anteriores">
              <ul className="divide-y text-sm">
                {jugadas.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
                    <span className="font-medium">Jugada {p.numero} · {nombreDeJuego(p, evento)}</span>
                    <span className="text-muted-foreground">
                      {p.bolas.length} {p.bolas.length === 1 ? 'bola' : 'bolas'} · {p.ganadores.length === 0 ? 'sin ganador' : `Ganó: ${p.ganadores.map((g) => nombreDeTabla(evento, p, g)).join(', ')}`}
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
                evento={evento} partida={partida} gestiona={gestiona} ocupado={accion.isPending}
                alQuitar={(hoja, tabla) => accion.mutate({ accion: 'quitar-premio', partida: partida.id, hoja, tabla })}
              />
              {dirige && <Avance evento={evento} partida={partida} />}
            </>
          )}
        </div>
      </div>

      {terminando && partida !== null && (
        <ConfirmarAccionDialog
          titulo="¿Terminar el bingo?"
          descripcion={`${abierta ? `Se cierra la jugada ${partida.numero}${partida.ganadores.length === 0 ? ', que no tiene ganador anotado,' : ''} y no` : 'No'} se empezarán más jugadas, aunque queden tablas sin jugar. Podrás continuarlo si hace falta.`}
          textoConfirmar="Terminar el bingo"
          textoEnCurso="Terminando…"
          ejecutar={() => accion.mutateAsync({ accion: 'terminar', partida: partida.id })}
          textoExito="Bingo terminado."
          alCerrar={() => setTerminando(false)}
        />
      )}
      {cerrando && partida !== null && (
        <ConfirmarAccionDialog
          titulo={`¿Cerrar la jugada ${partida.numero}?`}
          descripcion={partida.ganadores.length === 0 ? 'Todavía no has anotado ningún ganador. Si la cierras por error, podrás reabrirla.' : 'Quedará guardada con sus ganadores y podrás empezar otra.'}
          textoConfirmar="Cerrar jugada"
          textoEnCurso="Cerrando…"
          ejecutar={() => accion.mutateAsync({ accion: 'cerrar', partida: partida.id })}
          textoExito="Jugada cerrada."
          alCerrar={() => setCerrando(false)}
        />
      )}
    </div>
  )
}

type Evento = EstadoDeJuego['evento']
type AlAnotar = (accion: 'premiar' | 'quitar-premio', hoja: number, tabla: number) => void

/** Cuántas tablas ganadoras caben aquí; todas salen en «Cómo va la jugada». */
const MAX_GANADORAS = 5

/**
 * Cuántos números faltan, como poco, para que alguien gane y, cuando ya hay ganador, qué tabla es. Solo lo ve quien
 * dirige: el público se entera cuando él lo envía a su pantalla, que es lo mismo que anotar al ganador.
 */
function LoQueFalta({ evento, partida, gestiona, ocupado, alAnotar }: {
  evento: Evento; partida: Partida; gestiona: boolean; ocupado: boolean; alAnotar: AlAnotar
}) {
  const { data } = useCompletos(evento.id, partida)
  if (data === undefined || data.cercanos === 0) return null
  if (data.faltan > 0) {
    return (
      <p className="w-fit rounded-lg bg-accent px-3 py-1.5 font-medium text-accent-foreground">
        {pasoElLoco(partida) && <span className="block">Nadie tuvo los 5 primeros: se sigue con {modalidadDe(partida.sigue || 'quina').nombre.toLowerCase()}.</span>}
        {data.faltan === 1 ? 'Falta' : 'Faltan'} <strong className="text-xl tabular-nums">{data.faltan}</strong> {data.faltan === 1 ? 'número' : 'números'} para tener un
        ganador <span className="text-sm font-normal">({data.cercanos.toLocaleString('es')} {data.cercanos === 1 ? 'tabla' : 'tablas'} a esa distancia)</span>
      </p>
    )
  }
  // Ganan las que se completaron primero; las de después solo cuentan en «Cómo va la jugada».
  const ganadoras = data.hojas.filter((h) => h.bola === data.hojas[0].bola)
  return (
    <section aria-label="Tablas ganadoras" className="space-y-2 rounded-lg bg-ok-suave px-3 py-2">
      <p role="status" className="font-medium text-ok">
        {ganadoras.length === 1 ? '¡Hay ganador!' : `¡Hay ${ganadoras.length} ganadores a la vez!`} Con la bola n.º {ganadoras[0].bola}
      </p>
      <ul className="space-y-2">
        {ganadoras.slice(0, MAX_GANADORAS).map(({ hoja, tabla }) => {
          const enPantalla = partida.ganadores.some((g) => g.hoja === hoja && g.tabla === tabla)
          return (
            <li key={`${hoja}-${tabla}`} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <strong className="text-xl tabular-nums">{nombreDeTabla(evento, partida, { hoja, tabla })}</strong>
              {enPantalla && <Badge variant="oro">En la pantalla del público</Badge>}
              {gestiona && (
                <Button
                  size="sm" variant={enPantalla ? 'outline' : 'default'} disabled={ocupado}
                  aria-label={`${enPantalla ? 'Quitar de la pantalla' : 'Mostrar al público'}: ${nombreDeTabla(evento, partida, { hoja, tabla })}`}
                  onClick={() => alAnotar(enPantalla ? 'quitar-premio' : 'premiar', hoja, tabla)}
                >
                  {enPantalla ? <><X aria-hidden="true" />Quitar</> : <><MonitorPlay aria-hidden="true" />Mostrar al público</>}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {ganadoras.length > MAX_GANADORAS && <p className="text-sm">y {ganadoras.length - MAX_GANADORAS} más en «Cómo va la jugada».</p>}
    </section>
  )
}

function Cantar({ partida, gestiona, ocupado, falta, alSacar, alAnular, alCerrar, alTerminar }: {
  partida: Partida; gestiona: boolean; ocupado: boolean; falta: ReactNode; alSacar: () => void; alAnular: () => void; alCerrar: () => void; alTerminar: () => void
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
        {falta}
        {gestiona && (
          <div className="flex flex-wrap gap-2">
            <Button size="lg" disabled={ocupado || partida.bolas.length === MAX_BOLA} onClick={alSacar}><Dices aria-hidden="true" />Sacar número</Button>
            <Button size="lg" variant="outline" disabled={ocupado || ultima === undefined} onClick={alAnular}><Undo2 aria-hidden="true" />Anular el último</Button>
            <Button size="lg" variant="outline" disabled={ocupado} onClick={alCerrar}><Square aria-hidden="true" />Cerrar jugada</Button>
            <Button size="lg" variant="outline" disabled={ocupado} onClick={alTerminar}><Flag aria-hidden="true" />Terminar el bingo</Button>
          </div>
        )}
      </div>
    </div>
  )
}

function Ganadores({ evento, partida, gestiona, ocupado, alQuitar }: { evento: Evento; partida: Partida; gestiona: boolean; ocupado: boolean; alQuitar: (hoja: number, tabla: number) => void }) {
  if (partida.ganadores.length === 0) return null
  return (
    <Panel titulo="Ganadores">
      <ul className="space-y-1 text-sm">
        {partida.ganadores.map((g) => (
          <li key={`${g.hoja}-${g.tabla}`} className="flex items-center gap-2">
            <Trophy aria-hidden="true" className="size-4 text-oro" />
            <span className="flex-1"><strong>{nombreDeTabla(evento, partida, g)}</strong> · bola n.º {g.bola}</span>
            {gestiona && (
              <Button variant="ghost" size="icon-sm" disabled={ocupado} aria-label={`Quitar: ${nombreDeTabla(evento, partida, g)}`} title="Quitar" onClick={() => alQuitar(g.hoja, g.tabla)}>
                <X aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function Avance({ evento, partida }: { evento: Evento; partida: Partida }) {
  const { data } = useCompletos(evento.id, partida)
  if (data === undefined) return null
  return (
    <Panel titulo={`Cómo va la jugada (hojas ${partida.hoja_desde} a ${partida.hoja_hasta})`}>
      <dl className="grid grid-cols-2 gap-3">
        <div><dt className="text-xs text-muted-foreground">Cartones completos</dt><dd className="text-2xl font-semibold tabular-nums">{data.total.toLocaleString('es')}</dd></div>
        <div><dt className="text-xs text-muted-foreground">A un número</dt><dd className="text-2xl font-semibold tabular-nums">{data.a_uno.toLocaleString('es')}</dd></div>
      </dl>
      {data.total > 0 && (
        <ul className="max-h-40 overflow-y-auto text-sm">
          {data.hojas.map((h) => <li key={`${h.hoja}-${h.tabla}`}>{nombreDeTabla(evento, partida, h)} · bola n.º {h.bola}</li>)}
          {data.total > data.hojas.length && <li className="text-muted-foreground">y {(data.total - data.hojas.length).toLocaleString('es')} más</li>}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">El público no ve estos datos.</p>
    </Panel>
  )
}
