/**
 * Comprobar una tabla que canta bingo: por el número impreso, por el QR (abre esta pantalla con `?hoja=`) o con un lector
 * USB. Decide el servidor: una incompleta no se anota. Por número se enseña el código que debe llevar el papel.
 */
import { useState, type FormEvent } from 'react'
import { ScanLine, Trophy } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CENTRO, nombreDeFigura } from '@/features/eventos/figuras'
import { ApiError } from '@/lib/api'
import { textoDeError } from '@/lib/errores'
import { cn } from '@/lib/utils'
import { useAccionDeJuego, useComprobacion, type EstadoDeJuego, type TablaComprobada } from './api'
import { leSirve } from './modalidades'
import { cantada, leerHoja, LETRAS, nombreDeCuadro, nombreDeHoja } from './bolas'

/** Lleno, lo que ya salió; en rojo, lo que espera. */
function Carton({ tabla, salidos }: { tabla: TablaComprobada; salidos: ReadonlySet<number> }) {
  const faltan = new Set(tabla.faltan)
  return (
    <div className="grid w-full max-w-56 grid-cols-5 gap-1 text-center text-sm font-semibold tabular-nums">
      {LETRAS.map((l) => <span key={l} className="text-xs text-muted-foreground" aria-hidden="true">{l}</span>)}
      {tabla.numeros.map((n, i) => (
        <span
          key={i}
          className={cn(
            'flex aspect-square items-center justify-center rounded border',
            n === 0 ? 'border-transparent bg-muted' : salidos.has(n) ? 'border-primary bg-primary text-primary-foreground' : faltan.has(n) && 'border-destructive text-destructive',
          )}
        >
          {n === 0 ? (i === CENTRO ? '★' : '') : n}
        </span>
      ))}
    </div>
  )
}

interface Props {
  juego: EstadoDeJuego
  gestiona: boolean
}

export function ComprobarHoja({ juego, gestiona }: Props) {
  const { evento, partida } = juego
  const [url, setUrl] = useSearchParams()
  const codigo = leerHoja(url.get('hoja') ?? '') ?? ''
  const [texto, setTexto] = useState(codigo)
  const [malEscrito, setMalEscrito] = useState(false)
  const consulta = useComprobacion(evento.id, codigo, partida)
  const premiar = useAccionDeJuego(evento.id)
  const enJuego = partida?.abierta === true

  function comprobar(e: FormEvent) {
    e.preventDefault()
    const leido = leerHoja(texto)
    setMalEscrito(leido === null)
    premiar.reset()
    if (leido === null) return
    setTexto(leido)
    setUrl({ hoja: leido }, { replace: true })
  }
  function limpiar() {
    setTexto('')
    setMalEscrito(false)
    premiar.reset()
    setUrl({}, { replace: true })
  }

  const ejemplo = evento.sin_rotulo ? '00079' : '00079-1'
  const noExiste = consulta.error instanceof ApiError && consulta.error.status === 404
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">Comprobar una tabla</h2>
      <form className="space-y-1.5" onSubmit={comprobar}>
        <Label htmlFor="codigo-de-hoja">Número de tabla</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="codigo-de-hoja" value={texto} onChange={(e) => setTexto(e.target.value)} onFocus={(e) => e.target.select()}
            autoComplete="off" spellCheck={false} placeholder={ejemplo} className="min-w-0 flex-1 basis-36 uppercase"
          />
          <Button type="submit"><ScanLine aria-hidden="true" />Comprobar</Button>
        </div>
        <p className="text-sm text-muted-foreground">{evento.sin_rotulo ? 'Es el número impreso arriba de la hoja.' : 'Es el número impreso encima de la tabla; también vale el de la hoja.'} Si la hoja lleva QR, puedes apuntarle con la cámara del teléfono.</p>
      </form>
      {malEscrito && <p role="alert" className="text-sm text-destructive">Escribe el número que sale impreso {evento.sin_rotulo ? 'arriba de la hoja' : 'encima de la tabla'}, por ejemplo {ejemplo}.</p>}
      {codigo !== '' && consulta.isError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {noExiste ? `No hay ninguna hoja «${codigo}» en este bingo.` : textoDeError(consulta.error)}
        </p>
      )}
      {consulta.data && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-medium">{nombreDeHoja(evento, consulta.data.hoja)}</p>
              <p className="text-sm text-muted-foreground">Código impreso: <strong className="font-mono text-foreground">{consulta.data.codigo}</strong></p>
            </div>
            <Button variant="ghost" size="sm" onClick={limpiar}>Limpiar</Button>
          </div>
          {partida === null && <p className="text-sm text-muted-foreground">La hoja existe. Todavía no hay ninguna jugada.</p>}
          {partida !== null && !consulta.data.en_juego && (
            <p role="alert" className="text-sm font-medium text-destructive">Esta hoja no entra en la jugada: se juegan de la {partida.hoja_desde} a la {partida.hoja_hasta}.</p>
          )}
          {partida !== null && consulta.data.en_juego && consulta.data.tablas.map((t) => (
            <article key={t.tabla} aria-label={nombreDeCuadro(evento, t.tabla)} className="space-y-2 border-t pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-medium">{nombreDeCuadro(evento, t.tabla)} · {nombreDeFigura(evento.figuras[t.tabla - 1])}</h3>
                {t.bola > 0 ? <Badge variant="exito">¡Completa!</Badge> : <Badge variant="alerta">{t.quedan === 1 ? 'Le falta 1' : `Le faltan ${t.quedan}`}</Badge>}
                {t.ganador && <Badge variant="oro">Ganador anotado</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">
                {t.bola === 0
                  ? leSirve(partida, t.numeros) === 'loco'
                    ? `Tiene todos los que han salido: si ${t.quedan === 1 ? 'el próximo también es suyo' : `los próximos ${t.quedan} también son suyos`}, gana el bingo loco.`
                    : `${partida.modalidad === 'loco' ? 'No tiene los 5 primeros. ' : ''}${leSirve(partida, t.numeros) === 'quina' ? 'Para su línea más cercana falta' : 'Falta'}: ${t.faltan.map(cantada).join(', ')}`
                  : t.bola === partida.bolas.length
                    ? 'Se completó con la última bola.'
                    : `Se completó con la bola n.º ${t.bola} (${cantada(partida.bolas[t.bola - 1])}); van ${partida.bolas.length}.`}
              </p>
              <Carton tabla={t} salidos={new Set(partida.bolas)} />
              {gestiona && enJuego && t.bola > 0 && !t.ganador && (
                <Button
                  disabled={premiar.isPending}
                  onClick={() => premiar.mutate({ accion: 'premiar', partida: partida.id, codigo: consulta.data.codigo, tabla: t.tabla })}
                >
                  <Trophy aria-hidden="true" />Anotar y mostrar al público
                </Button>
              )}
            </article>
          ))}
          {premiar.error !== null && <p role="alert" className="text-sm text-destructive">{textoDeError(premiar.error)}</p>}
        </div>
      )}
    </section>
  )
}
