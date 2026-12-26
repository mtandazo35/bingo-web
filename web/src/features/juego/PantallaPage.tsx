/** Lo que ve el público en el proyector o la televisión: el último número en grande y el tablero. Se actualiza sola. */
import { useEffect } from 'react'
import { useParams } from 'react-router'
import { RequirePermission } from '@/components/RequirePermission'
import { colorDeTexto } from '@/features/eventos/papel'
import { leerIdDeRuta } from '@/lib/formato'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'
import { useJuego, type EstadoDeJuego } from './api'
import { comoSeGana, enCurso, LIBRE, modalidadDe } from './modalidades'
import { cantada, letraDe, LETRAS, nombreDeJuego, nombreDeTabla } from './bolas'

export function PantallaPage() {
  return <RequirePermission permiso="eventos:ver"><Pantalla /></RequirePermission>
}

/** Que el equipo del proyector no se apague a mitad de una jugada. Si el navegador no puede, no pasa nada. */
function usePantallaEncendida() {
  useEffect(() => {
    let bloqueo: WakeLockSentinel | undefined
    let vivo = true
    const pedir = () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      navigator.wakeLock.request('screen').then((b) => { if (vivo) bloqueo = b; else void b.release() }, () => undefined)
    }
    pedir()
    document.addEventListener('visibilitychange', pedir)
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', pedir)
      void bloqueo?.release()
    }
  }, [])
}

function Pantalla() {
  const { data, isError } = useJuego(leerIdDeRuta(useParams().id), 1000)
  useTituloDeDocumento(data?.evento.titulo ?? 'Bingo')
  usePantallaEncendida()
  return (
    <main className="flex min-h-dvh flex-col bg-slate-950 text-white">
      {data ? <Contenido juego={data} /> : <p className="m-auto text-2xl">{isError ? 'No se pudo cargar el bingo. Reintentando…' : 'Cargando…'}</p>}
    </main>
  )
}

function Contenido({ juego: { evento, partida } }: { juego: EstadoDeJuego }) {
  const abierta = partida?.abierta === true
  const bolas = abierta ? partida.bolas : []
  const ultima = bolas.at(-1)
  const salidos = new Set(bolas)
  // Si todas las tablas en juego llevan la misma figura, basta con enseñarla una vez.
  const ahora = abierta ? enCurso(partida) : 'llena'
  const forma = ahora !== 'llena' && partida !== null ? comoSeGana(ahora, partida.tablas.map((t) => evento.figuras[t - 1])) : null
  const luego = abierta && partida.sigue !== '' ? modalidadDe(partida.sigue).nombre.toLowerCase() : ''
  const explicacion = [
    luego !== '' && ahora !== 'loco' && `Ahora se juega ${luego}.`,
    forma?.explicacion,
    luego !== '' && ahora === 'loco' && `Si nadie los tiene, se sigue con ${luego}.`,
  ].filter(Boolean).join(' ')
  const figuras = !abierta ? [] : forma !== null ? [forma.dibujo] : [...new Set(partida.tablas.map((t) => evento.figuras[t - 1]))]
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 px-[2vw] py-[1.5vh]" style={{ background: evento.color, color: colorDeTexto(evento.color) }}>
        <h1 className="text-[clamp(1.4rem,3vw,4rem)] leading-tight font-bold">{evento.titulo}</h1>
        {abierta && <p className="text-[clamp(1rem,1.8vw,2.4rem)] font-semibold">Jugada {partida.numero} · {nombreDeJuego(partida, evento)}</p>}
      </header>
      {partida !== null && partida.ganadores.length > 0 && (
        <p role="status" className="bg-amber-400 px-[2vw] py-[1.5vh] text-center text-[clamp(1.4rem,3.4vw,5rem)] leading-tight font-black text-slate-950">
          ¡BINGO GANADOR! {partida.ganadores.slice(0, 4).map((g) => nombreDeTabla(evento, partida, g)).join(' · ')}{partida.ganadores.length > 4 && ` y ${partida.ganadores.length - 4} más`}
        </p>
      )}
      {abierta ? (
        <div className="grid flex-1 items-center gap-[2vw] p-[2vw] lg:grid-cols-[minmax(0,28vw)_minmax(0,1fr)]">
          <section className="flex flex-col items-center gap-[2vh]">
            <div key={ultima} role="status" aria-label="Último número" className="flex aspect-square w-[min(24vw,46vh)] min-w-44 animate-in flex-col items-center justify-center rounded-full border-[1vw] border-amber-400 bg-white leading-none font-black text-slate-950 duration-500 zoom-in-50">
              {ultima === undefined ? <span className="px-4 text-center text-[clamp(1.2rem,2vw,3rem)]">¡Empezamos!</span> : (
                <><span className="text-[clamp(2rem,5vw,8rem)]">{letraDe(ultima)}</span><span className="text-[clamp(4rem,10vw,16rem)] tabular-nums">{ultima}</span></>
              )}
            </div>
            <ol aria-label="Números anteriores" className="flex flex-wrap justify-center gap-[0.8vw] text-[clamp(1rem,1.8vw,2.6rem)] font-bold">
              {bolas.slice(-5, -1).reverse().map((n) => <li key={n} className="rounded-full bg-slate-800 px-[1.2vw] py-[0.4vw] tabular-nums">{cantada(n)}</li>)}
            </ol>
            <div className="flex items-center gap-[1.5vw] text-[clamp(1rem,1.5vw,2rem)]">
              {figuras.map((figura) => (
                <div key={figura} role="img" aria-label="Figura que se juega" className={cn(figuras.length > 2 ? 'w-[clamp(2rem,3.5vw,5rem)]' : 'w-[clamp(4rem,7vw,9rem)]', 'grid grid-cols-5 gap-0.5')}>
                  {[...figura].map((c, i) => <span key={i} className={cn('aspect-square rounded-[2px]', c === '1' ? 'bg-amber-400' : c === LIBRE ? 'border-2 border-amber-400' : 'bg-slate-700')} />)}
                </div>
              ))}
              <p><strong className="tabular-nums">{bolas.length}</strong> de 75</p>
            </div>
            {explicacion !== '' && <p className="text-center text-[clamp(1rem,1.5vw,2rem)] text-slate-300">{explicacion}</p>}
          </section>
          <section aria-label="Tablero de números" className="grid gap-[0.6vw]">
            {LETRAS.map((letra, i) => (
              <div key={letra} className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-[0.4vw] text-[clamp(0.6rem,2vw,3.4rem)] font-bold tabular-nums">
                <span className="flex aspect-[4/5] items-center justify-center rounded" style={{ background: evento.color, color: colorDeTexto(evento.color) }}>{letra}</span>
                {Array.from({ length: 15 }, (_, j) => i * 15 + j + 1).map((n) => (
                  <span key={n} className={cn('flex aspect-[4/5] items-center justify-center rounded', salidos.has(n) ? 'bg-amber-400 text-slate-950' : 'bg-slate-900 text-slate-600', n === ultima && 'ring-[0.3vw] ring-white')}>{n}</span>
                ))}
              </div>
            ))}
          </section>
        </div>
      ) : (
        <div className="m-auto space-y-[2vh] p-8 text-center">
          {evento.subtitulo && <p className="text-[clamp(1.2rem,2.4vw,3rem)] text-slate-300">{evento.subtitulo}</p>}
          <p className="text-[clamp(2rem,5vw,7rem)] leading-tight font-black">{evento.terminado ? '¡Gracias por jugar!' : partida === null ? 'Muy pronto empezamos' : 'La siguiente jugada empieza pronto'}</p>
          <p className="text-[clamp(1rem,1.8vw,2.4rem)] text-slate-300">{evento.terminado ? 'El bingo terminó.' : 'Ten lista tu hoja.'}</p>
        </div>
      )}
    </>
  )
}
