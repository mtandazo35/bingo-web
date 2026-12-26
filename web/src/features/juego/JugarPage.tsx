/** «Iniciar jugada» (`/jugar`): elegir el bingo y preparar la jugada, o seguir con la que esté en curso. */
import { Dices, Play } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista, ListaVacia } from '@/components/ListaEstados'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { tienePermiso, useAuth } from '@/features/auth/contract'
import { useEventos } from '@/features/eventos/hooks'
import { textoDeError } from '@/lib/errores'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { useAccionDeJuego, useJuego, type Accion } from './api'
import { nombreDeJuego } from './bolas'
import { NuevaPartida } from './NuevaPartida'
import { Panel } from './Panel'

export function JugarPage() {
  useTituloDeDocumento('Iniciar jugada')
  const consulta = useEventos({ q: '', archivados: false, pagina: 1, tamano: 100 })
  const [url, setUrl] = useSearchParams()
  const bingos = consulta.data?.items.filter((e) => e.hojas > 0)
  const elegido = bingos?.find((e) => String(e.id) === url.get('bingo')) ?? bingos?.[0]
  return (
    <section className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Iniciar jugada</h1>
      {consulta.isError ? (
        <ErrorDeCarga titulo="No se pudieron cargar los bingos" error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : bingos === undefined ? (
        <CargandoLista texto="Cargando bingos…" />
      ) : elegido === undefined ? (
        <ListaVacia icono={Dices} titulo="Todavía no hay nada que jugar" descripcion="Crea un bingo y genera sus hojas; después podrás iniciar la jugada aquí.">
          <Button asChild><Link to="/eventos">Ir al generador de bingos</Link></Button>
        </ListaVacia>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="bingo">Bingo</Label>
            <SelectNativo id="bingo" value={elegido.id} onChange={(e) => setUrl({ bingo: e.target.value }, { replace: true })}>
              {bingos.map((e) => <option key={e.id} value={e.id}>{e.titulo}</option>)}
            </SelectNativo>
          </div>
          <Preparar key={elegido.id} id={elegido.id} />
        </>
      )}
    </section>
  )
}

function Preparar({ id }: { id: number }) {
  const { usuario } = useAuth()
  const navigate = useNavigate()
  const { data: juego, isError, error, refetch } = useJuego(id)
  const accion = useAccionDeJuego(id)
  const tablero = `/jugar/${id}`
  const empezar = (a: Accion) => accion.mutate(a, { onSuccess: () => void navigate(tablero) })
  if (juego === undefined) {
    return isError ? <ErrorDeCarga titulo="No se pudo cargar el juego" error={error} alReintentar={() => void refetch()} /> : <CargandoLista texto="Cargando el bingo…" />
  }
  const { evento, partida } = juego
  if (partida?.abierta) {
    return (
      <Panel titulo={`La jugada ${partida.numero} está en curso`}>
        <p className="text-sm text-muted-foreground">{nombreDeJuego(partida, evento.figuras)} · {partida.bolas.length} números cantados.</p>
        <Button asChild size="lg"><Link to={tablero}><Play aria-hidden="true" />Seguir jugando</Link></Button>
      </Panel>
    )
  }
  return (
    <>
      <NuevaPartida
        juego={juego} gestiona={tienePermiso(usuario, 'eventos:jugar')} ocupado={accion.isPending}
        alAbrir={(d) => empezar({ accion: 'abrir', ...d })}
        alReabrir={() => partida !== null && empezar({ accion: 'reabrir', partida: partida.id })}
        alContinuar={() => partida !== null && accion.mutate({ accion: 'continuar', partida: partida.id })}
      />
      {accion.error !== null && <p role="alert" className="text-sm font-medium text-destructive">{textoDeError(accion.error)}</p>}
    </>
  )
}
