/**
 * Comprobar un cartón que canta bingo. Se llega con el QR de la hoja (abre esta pantalla con `?hoja=`), con un lector USB
 * o tecleando el código. Quien decide es el servidor: un código inventado no existe y un cartón incompleto no se anota.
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
import { cantada, leerCodigo, LETRAS, nombreDeHoja } from './bolas'

function Carton({ tabla }: { tabla: TablaComprobada }) {
  const faltan = new Set(tabla.faltan)
  return (
    <div className="grid w-full max-w-56 grid-cols-5 gap-1 text-center text-sm font-semibold tabular-nums">
      {LETRAS.map((l) => <span key={l} className="text-xs text-muted-foreground" aria-hidden="true">{l}</span>)}
      {tabla.numeros.map((n, i) => (
        <span
          key={i}
          className={cn(
            'flex aspect-square items-center justify-center rounded border',
            n === 0 ? 'border-transparent bg-muted' : faltan.has(n) ? 'border-destructive text-destructive' : 'border-primary bg-primary text-primary-foreground',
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
  const codigo = leerCodigo(url.get('hoja') ?? '') ?? ''
  const [texto, setTexto] = useState(codigo)
  const [malEscrito, setMalEscrito] = useState(false)
  const consulta = useComprobacion(evento.id, codigo, partida)
  const premiar = useAccionDeJuego(evento.id)
  const enJuego = partida?.abierta === true

  function comprobar(e: FormEvent) {
    e.preventDefault()
    const leido = leerCodigo(texto)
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

  const noExiste = consulta.error instanceof ApiError && consulta.error.status === 404
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">Comprobar un cartón</h2>
      <form className="space-y-1.5" onSubmit={comprobar}>
        <Label htmlFor="codigo-de-hoja">Código de la hoja</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="codigo-de-hoja" value={texto} onChange={(e) => setTexto(e.target.value)} onFocus={(e) => e.target.select()}
            autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABCD2345" className="min-w-0 flex-1 basis-36 font-mono uppercase"
          />
          <Button type="submit"><ScanLine aria-hidden="true" />Comprobar</Button>
        </div>
        <p className="text-sm text-muted-foreground">También puedes apuntar al QR de la hoja con la cámara del teléfono.</p>
      </form>
      {malEscrito && <p role="alert" className="text-sm text-destructive">El código tiene 8 letras y números, como sale en la hoja.</p>}
      {codigo !== '' && consulta.isError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {noExiste ? `El código ${codigo} no es de ninguna hoja de este bingo.` : textoDeError(consulta.error)}
        </p>
      )}
      {consulta.data && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">{nombreDeHoja(consulta.data.hoja)} <span className="font-mono text-sm text-muted-foreground">{consulta.data.codigo}</span></p>
            <Button variant="ghost" size="sm" onClick={limpiar}>Limpiar</Button>
          </div>
          {partida === null && <p className="text-sm text-muted-foreground">La hoja es auténtica. Todavía no hay ninguna partida.</p>}
          {partida !== null && consulta.data.tablas.map((t) => (
            <article key={t.tabla} aria-label={`Tabla ${t.tabla}`} className="space-y-2 border-t pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-medium">Tabla {t.tabla} · {nombreDeFigura(evento.figuras[t.tabla - 1])}</h3>
                {t.bola > 0 ? <Badge variant="exito">¡Completa!</Badge> : <Badge variant="alerta">{t.faltan.length === 1 ? 'Le falta 1' : `Le faltan ${t.faltan.length}`}</Badge>}
                {t.ganador && <Badge variant="oro">Ganador anotado</Badge>}
              </div>
              <p className="text-sm text-muted-foreground">
                {t.bola === 0
                  ? `Falta: ${t.faltan.map(cantada).join(', ')}`
                  : t.bola === partida.bolas.length
                    ? 'Se completó con la última bola.'
                    : `Se completó con la bola n.º ${t.bola} (${cantada(partida.bolas[t.bola - 1])}); van ${partida.bolas.length}.`}
              </p>
              <Carton tabla={t} />
              {gestiona && enJuego && t.bola > 0 && !t.ganador && (
                <Button
                  disabled={premiar.isPending}
                  onClick={() => premiar.mutate({ accion: 'premiar', partida: partida.id, codigo: consulta.data.codigo, tabla: t.tabla })}
                >
                  <Trophy aria-hidden="true" />Anotar como ganador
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
