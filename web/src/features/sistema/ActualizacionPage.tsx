/**
 * Actualización del sistema (docs/modulos/actualizacion.md): versión instalada y publicada, instalar la nueva con un
 * aviso y un clic, los pasos en vivo, cómo terminó y el historial. Quien actualiza es el servidor: si se cierra esta
 * pantalla, sigue.
 */
import { useEffect, useRef, useState } from 'react'
import { Check, Circle, CircleCheck, Download, LoaderCircle, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { ConfirmarAccionDialog } from '@/components/ConfirmarAccionDialog'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { PaginacionLista } from '@/components/PaginacionLista'
import { TablaDeDatos, type Columna } from '@/components/TablaDeDatos'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { textoDeError } from '@/lib/errores'
import { formatearFecha } from '@/lib/formato'
import { leerPagina, leerTamanoPagina, totalDePaginas } from '@/lib/listas'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'
import { useActualizar, useComprobarVersion, useEstadoDelSistema, useHistorialDelSistema, type Actualizacion, type EstadoDelSistema, type Paso } from './api'

const PASOS: Readonly<Record<string, string>> = {
  espera: 'Avisar al servidor',
  comprobar: 'Comprobar la versión',
  espacio: 'Comprobar el espacio en disco',
  respaldo: 'Hacer el respaldo y verificarlo',
  traer: 'Traer la versión nueva',
  construir: 'Descargarla (puede tardar unos minutos)',
  recrear: 'Cambiar a la versión nueva (corte breve)',
  salud: 'Comprobar que funciona',
  limpiar: 'Limpiar lo antiguo',
}
const RESULTADOS: Readonly<Record<string, { texto: string; tono: 'exito' | 'aviso' | 'alerta' | 'neutro' }>> = {
  correcta: { texto: 'Correcta', tono: 'exito' },
  abortada: { texto: 'No se hizo', tono: 'aviso' },
  revertida: { texto: 'Volvió a la anterior', tono: 'aviso' },
  fallida: { texto: 'Falló', tono: 'alerta' },
}
/** Si el servidor no contesta en este tiempo, se deja de esperar. */
const ESPERA_DE_COMPROBAR = 120_000
/** Al entrar se busca sola, salvo que se acabe de buscar. */
const RECIEN_COMPROBADO = 20_000

const pedidaPor = (a: Actualizacion) => (a.origen === 'comando' ? 'Consola del servidor' : a.pedido_por_nombre || `Cuenta eliminada n.º ${a.pedido_por}`)
const motivoDe = (a: Actualizacion) => (a.resultado === 'correcta' ? '' : a.mensaje)

const COLUMNAS: readonly Columna<Actualizacion>[] = [
  { id: 'fecha', titulo: 'Fecha', celda: (a) => formatearFecha(a.inicio) },
  { id: 'desde', titulo: 'De', celda: (a) => a.version_desde },
  { id: 'hasta', titulo: 'A', celda: (a) => a.version_hasta },
  { id: 'quien', titulo: 'Quién', celda: pedidaPor, completo: pedidaPor },
  {
    id: 'resultado', titulo: 'Resultado',
    celda: (a) => {
      const r = a.resultado === '' ? { texto: 'En curso', tono: 'neutro' as const } : (RESULTADOS[a.resultado] ?? { texto: a.resultado, tono: 'neutro' as const })
      return <Badge variant={r.tono}>{r.texto}</Badge>
    },
  },
  { id: 'motivo', titulo: 'Motivo', celda: (a) => motivoDe(a) || '—', completo: motivoDe },
]

const ICONOS = { pendiente: Circle, en_curso: LoaderCircle, hecho: Check, fallido: X } as const
const ESTADOS = { pendiente: 'pendiente', en_curso: 'en curso', hecho: 'hecho', fallido: 'falló' } as const

function Pasos({ pasos }: { pasos: readonly Paso[] }) {
  return (
    <ol className="space-y-2">
      {pasos.map((p) => {
        const Icono = ICONOS[p.estado]
        return (
          <li key={p.nombre} className={cn('flex items-center gap-2', p.estado === 'pendiente' && 'text-muted-foreground', p.estado === 'en_curso' && 'font-medium')}>
            <Icono aria-hidden="true" className={cn('size-4 shrink-0', p.estado === 'en_curso' && 'animate-spin motion-reduce:animate-none', p.estado === 'hecho' && 'text-ok', p.estado === 'fallido' && 'text-alerta')} />
            <span>{PASOS[p.nombre] ?? p.nombre}<span className="sr-only">: {ESTADOS[p.estado]}</span></span>
          </li>
        )
      })}
    </ol>
  )
}

function EnCurso({ datos, sinRespuesta }: { datos: NonNullable<EstadoDelSistema['en_curso']>; sinRespuesta: boolean }) {
  return (
    <section aria-label="Actualización en curso" className="space-y-4 rounded-xl border bg-card p-5">
      <div>
        <h2 className="text-lg font-semibold">Instalando la versión {datos.hasta}</h2>
        <p role="status" className="text-sm text-muted-foreground">
          {sinRespuesta ? 'El sistema se está reiniciando. Esta pantalla vuelve sola.' : 'Puedes cerrar esta pantalla: sigue en el servidor.'}
        </p>
      </div>
      {datos.pasos.length === 0 ? <Pasos pasos={[{ nombre: 'espera', estado: 'en_curso' }]} /> : <Pasos pasos={datos.pasos} />}
    </section>
  )
}

function Resultado({ ultima }: { ultima: Actualizacion }) {
  const bien = ultima.resultado === 'correcta'
  const titulo = bien ? `Se instaló la versión ${ultima.version_hasta}`
    : ultima.resultado === 'revertida' ? `La versión ${ultima.version_hasta} falló y se volvió a la anterior`
    : ultima.resultado === 'abortada' ? `No se instaló la versión ${ultima.version_hasta}`
    : `La actualización a la ${ultima.version_hasta} falló`
  return (
    <Alert variant={ultima.resultado === 'fallida' ? 'destructive' : 'default'}>
      {bien ? <CircleCheck aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
      <AlertTitle>{titulo}</AlertTitle>
      <AlertDescription>
        {!bien && <p>{ultima.mensaje}</p>}
        <p>{formatearFecha(ultima.fin ?? ultima.inicio)}{ultima.respaldo !== '' && <> · Respaldo: <span className="break-all">{ultima.respaldo}</span></>}</p>
      </AlertDescription>
    </Alert>
  )
}

function Historial({ ultima }: { ultima: number | undefined }) {
  const [url, setUrl] = useSearchParams()
  const pagina = leerPagina(url.get('page'))
  const tamano = leerTamanoPagina(url.get('page_size'))
  const { data, isError, error, refetch } = useHistorialDelSistema(`page=${pagina}&page_size=${tamano}`, ultima)
  const paginas = totalDePaginas(data?.total ?? 0, tamano)
  if (isError && data === undefined) return <ErrorDeCarga titulo="No se pudo cargar el historial" error={error} alReintentar={() => void refetch()} />
  if (data === undefined || data.total === 0) return null
  return (
    <section aria-label="Historial" className="space-y-3">
      <h2 className="text-lg font-semibold">Historial</h2>
      <TablaDeDatos nombre="actualizaciones" columnas={COLUMNAS} filas={data.items} />
      <PaginacionLista
        sustantivo={{ singular: 'actualización', plural: 'actualizaciones' }}
        pagina={pagina} tamano={tamano} cantidadEnPagina={data.items.length} total={data.total} totalPaginas={paginas}
        puedeAnterior={pagina > 1} puedeSiguiente={pagina < paginas}
        alAnterior={() => setUrl({ page: String(pagina - 1), page_size: String(tamano) })}
        alSiguiente={() => setUrl({ page: String(pagina + 1), page_size: String(tamano) })}
        alCambiarTamano={(t) => setUrl({ page_size: String(t) })}
      />
    </section>
  )
}

export function ActualizacionPage() {
  useTituloDeDocumento('Actualización')
  /** Hora de la última comprobación al pulsar «Comprobar»: cuando cambie, el servidor ya contestó. */
  const [esperando, setEsperando] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  /** La versión con la que se abrió la página: si cambia, el navegador sigue con las pantallas viejas. */
  const [alEntrar, setAlEntrar] = useState<string | null>(null)
  const { data, error, isError, isFetchedAfterMount, refetch } = useEstadoDelSistema(esperando !== null)
  const comprobar = useComprobarVersion()
  const { mutate: pedirComprobacion } = comprobar
  const actualizar = useActualizar()

  if (data !== undefined && alEntrar === null) setAlEntrar(data.instalada.version)
  if (esperando !== null && data?.disponible != null && data.disponible.comprobado_en !== esperando) setEsperando(null)
  useEffect(() => {
    if (esperando === null) return
    const reloj = setTimeout(() => {
      setEsperando(null)
      setAviso('El servidor no contestó. Inténtalo de nuevo en unos minutos.')
    }, ESPERA_DE_COMPROBAR)
    return () => clearTimeout(reloj)
  }, [esperando])

  const buscoAlEntrar = useRef(false)
  useEffect(() => {
    // Lo guardado de antes no sirve para saber cuándo se comprobó: se espera a la lectura de esta visita.
    if (buscoAlEntrar.current || !isFetchedAfterMount || data === undefined) return
    buscoAlEntrar.current = true
    const comprobadoEn = data.disponible?.comprobado_en
    if (!data.actualizador || data.en_curso !== null || comprobadoEn === undefined || Date.now() - Date.parse(comprobadoEn) < RECIEN_COMPROBADO) return
    pedirComprobacion(undefined, { onSuccess: () => setEsperando(comprobadoEn), onError: (e) => setAviso(textoDeError(e)) })
  }, [data, isFetchedAfterMount, pedirComprobacion])

  function alComprobar() {
    setAviso('')
    comprobar.mutate(undefined, {
      onSuccess: () => setEsperando(data?.disponible?.comprobado_en ?? ''),
      onError: (e) => setAviso(textoDeError(e)),
    })
  }

  const cabecera = (
    <header>
      <h1 className="text-2xl font-semibold tracking-tight">Actualización</h1>
      <p className="text-sm text-muted-foreground">Instala las versiones nuevas del sistema.</p>
    </header>
  )
  if (data === undefined) {
    return (
      <section className="space-y-4">
        {cabecera}
        {isError ? <ErrorDeCarga titulo="No se pudo cargar la versión" error={error} alReintentar={() => void refetch()} /> : <CargandoLista texto="Cargando la versión…" />}
      </section>
    )
  }
  const { instalada, disponible, hay_nueva: hayNueva, en_curso: enCurso, ultima } = data
  const buscando = comprobar.isPending || esperando !== null

  return (
    <section className="space-y-5">
      {cabecera}
      {enCurso === null && alEntrar !== null && alEntrar !== instalada.version && (
        <Alert>
          <RefreshCw aria-hidden="true" />
          <AlertTitle>El sistema ya funciona con la versión {instalada.version}</AlertTitle>
          <AlertDescription>
            <p>Recarga la página para ver los cambios.</p>
            <Button size="sm" className="mt-2 pointer-coarse:h-11" onClick={() => window.location.reload()}>Recargar</Button>
          </AlertDescription>
        </Alert>
      )}
      {enCurso !== null ? <EnCurso datos={enCurso} sinRespuesta={isError} /> : (
        <section aria-label="Versión" className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Versión instalada</p>
              <p className="text-2xl font-semibold">{instalada.version}</p>
              {instalada.fecha !== '' && <p className="text-sm text-muted-foreground">Del {formatearFecha(instalada.fecha)}</p>}
            </div>
            {data.actualizador && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="pointer-coarse:h-11" disabled={buscando} onClick={alComprobar}>
                  <RefreshCw aria-hidden="true" className={cn(buscando && 'animate-spin motion-reduce:animate-none')} />
                  {buscando ? 'Comprobando…' : 'Comprobar'}
                </Button>
                {hayNueva && disponible !== null && (
                  <Button className="pointer-coarse:h-11" onClick={() => setConfirmar(true)}>
                    <Download aria-hidden="true" /> Actualizar a {disponible.version}
                  </Button>
                )}
              </div>
            )}
          </div>
          <div role="status" className="space-y-1 text-sm">
            {!data.actualizador ? (
              <p>Este servidor no tiene activado el servicio de actualización. Se activa al ejecutar el instalador como administrador del servidor.</p>
            ) : (
              <>
                <p className={cn('font-medium', hayNueva ? undefined : 'text-ok')}>
                  {hayNueva ? `Hay una versión nueva: ${disponible?.version}` : disponible?.version === '' ? 'Todavía no hay versiones publicadas' : 'Estás al día'}
                </p>
                {disponible !== null && <p className="text-muted-foreground">Última comprobación: {formatearFecha(disponible.comprobado_en)}</p>}
                {disponible !== null && disponible.error !== '' && <p className="text-alerta">{disponible.error}</p>}
              </>
            )}
            {aviso !== '' && <p className="text-alerta">{aviso}</p>}
          </div>
          {hayNueva && disponible !== null && disponible.notas.trim() !== '' && (
            <div className="border-t pt-4">
              <h2 className="text-sm font-semibold">Novedades de la {disponible.version}</h2>
              <p className="mt-1 text-sm break-words whitespace-pre-line">{disponible.notas.trim()}</p>
            </div>
          )}
        </section>
      )}
      {enCurso === null && ultima !== null && <Resultado ultima={ultima} />}
      <Historial ultima={ultima?.id} />
      {confirmar && disponible !== null && (
        <ConfirmarAccionDialog
          titulo={`¿Instalar la versión ${disponible.version}?`}
          descripcion="Antes se hace un respaldo. El sistema dejará de responder un momento: no la instales durante una jugada. Si la versión nueva falla, se vuelve sola a la actual."
          textoConfirmar="Actualizar"
          textoEnCurso="Pidiendo…"
          textoExito="Actualización en marcha."
          ejecutar={() => actualizar.mutateAsync(disponible.version)}
          alCerrar={() => setConfirmar(false)}
        />
      )}
    </section>
  )
}
