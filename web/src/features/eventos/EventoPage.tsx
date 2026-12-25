/** Ficha de un bingo: generar hojas, descargarlas en PDF, consultar una hoja y poner el logo. */
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Copy, Download, ImageUp, Pencil, Play, Search, Sparkles, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmarAccionDialog } from '@/components/ConfirmarAccionDialog'
import { ConfirmarEliminarDialog } from '@/components/ConfirmarEliminarDialog'
import { EncabezadoDeFicha } from '@/components/EncabezadoDeFicha'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { RecursoNoEncontrado } from '@/components/RecursoNoEncontrado'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { tienePermiso, useAuth } from '@/features/auth/contract'
import { ApiError } from '@/lib/api'
import { textoDeError } from '@/lib/errores'
import { leerIdDeRuta } from '@/lib/formato'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { accionEvento, descargarHojas, descargarMuestra, eliminarEvento, generarHojas, leerHoja, ponerLogo, quitarLogo, urlDelLogo } from './api'
import { useCambioDeEvento, useEvento, useRefrescarEventos } from './hooks'
import { reducirImagen } from './imagen'
import type { Evento } from './tipos'
import { VistaHoja } from './VistaHoja'

/** Hojas por archivo (mismo tope que la API). */
const MAX_PDF = 2000

export function EventoPage() {
  const id = leerIdDeRuta(useParams().id)
  const consulta = useEvento(id)
  useTituloDeDocumento(consulta.data?.titulo ?? 'Bingo')
  if (id === null || (consulta.error instanceof ApiError && consulta.error.status === 404)) {
    return <RecursoNoEncontrado titulo="Evento no encontrado" descripcion="Puede que se haya eliminado." volverA="/eventos" textoVolver="Volver a eventos" />
  }
  if (consulta.isError) {
    return <ErrorDeCarga titulo="No se pudo cargar el evento" error={consulta.error} alReintentar={() => void consulta.refetch()} />
  }
  if (consulta.data === undefined) return <CargandoLista texto="Cargando evento…" />
  return <Ficha key={id} evento={consulta.data} />
}

function Panel({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  )
}

function Fallo({ error }: { error: unknown }) {
  if (error === null) return null
  const campos = error instanceof ApiError ? Object.values(error.campos ?? {}) : []
  return (
    <p role="alert" className="text-sm text-destructive">
      {campos.length > 0 ? campos.join(' ') : textoDeError(error)}
    </p>
  )
}

function CampoNumero({ id, etiqueta, valor, alCambiar, min = 1, max }: {
  id: string; etiqueta: string; valor: string; alCambiar: (v: string) => void; min?: number; max?: number
}) {
  return (
    <div className="w-32 space-y-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Input id={id} type="number" required min={min} max={max} value={valor} onChange={(e) => alCambiar(e.target.value)} />
    </div>
  )
}

function Ficha({ evento }: { evento: Evento }) {
  const { usuario } = useAuth()
  const gestiona = tienePermiso(usuario, 'eventos:gestionar')
  const editable = gestiona && !evento.archivado
  const navigate = useNavigate()
  const refrescar = useRefrescarEventos()
  const [dialogo, setDialogo] = useState<'archivar' | 'eliminar' | null>(null)
  const primera = evento.ultimo_numero - evento.hojas + 1

  const [cantidad, setCantidad] = useState('100')
  const generar = useCambioDeEvento((n: number) => generarHojas(evento.id, n))
  const accion = useCambioDeEvento((a: 'duplicar' | 'archivar' | 'restaurar') => accionEvento(evento.id, a))
  const logo = useCambioDeEvento((v: string | null) => (v === null ? quitarLogo(evento.id) : ponerLogo(evento.id, v)))

  // Vacío = el valor por defecto, que sigue a las hojas generadas.
  const [desde, setDesde] = useState<string | null>(null)
  const [hasta, setHasta] = useState<string | null>(null)
  const desdeN = desde ?? String(primera)
  const hastaN = hasta ?? String(Math.min(evento.ultimo_numero, (Number(desdeN) || primera) + MAX_PDF - 1))
  const pdf = useMutation({ mutationFn: () => descargarHojas(evento.id, Number(desdeN), Number(hastaN)) })
  const muestra = useMutation({ mutationFn: () => descargarMuestra(evento.id) })

  const [numero, setNumero] = useState('')
  const buscar = useMutation({ mutationFn: (n: number) => leerHoja(evento.id, n) })
  const archivo = useRef<HTMLInputElement>(null)
  const [falloImagen, setFalloImagen] = useState(false)

  const alEnviar = (fn: () => void) => (e: FormEvent) => {
    e.preventDefault()
    fn()
  }

  async function elegirLogo(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (f === undefined) return
    setFalloImagen(false)
    try {
      logo.mutate(await reducirImagen(f))
    } catch {
      setFalloImagen(true)
    }
  }

  return (
    <div className="space-y-5">
      <EncabezadoDeFicha
        volver={{ a: '/eventos', texto: 'Volver a eventos' }}
        titulo={evento.titulo}
        insignias={
          <>
            <Badge variant="secondary">
              {evento.hojas.toLocaleString('es')} {evento.hojas === 1 ? 'hoja' : 'hojas'}
            </Badge>
            <Badge variant="secondary">{(evento.hojas * evento.tablas_por_hoja).toLocaleString('es')} cartones</Badge>
            {evento.archivado && <Badge variant="outline">Archivado</Badge>}
          </>
        }
        subtitulo={evento.subtitulo || undefined}
        acciones={
          <>
            {evento.hojas > 0 && !evento.archivado && (
              <Button asChild size="sm">
                <Link to="juego"><Play aria-hidden="true" />Jugar</Link>
              </Button>
            )}
            {gestiona && (
            <>
              {editable && (
                <Button asChild variant="outline" size="sm">
                  <Link to="editar"><Pencil aria-hidden="true" />Editar</Link>
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={accion.isPending}
                onClick={() =>
                  accion.mutate('duplicar', {
                    onSuccess: (nuevo) => {
                      toast.success('Bingo duplicado. Revisa la fecha y los datos.')
                      void navigate(`/eventos/${nuevo.id}/editar`)
                    },
                  })
                }
              >
                <Copy aria-hidden="true" />Duplicar
              </Button>
              {evento.archivado ? (
                <>
                  <Button variant="outline" size="sm" disabled={accion.isPending} onClick={() => accion.mutate('restaurar')}>
                    <ArchiveRestore aria-hidden="true" />Restaurar
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => setDialogo('eliminar')}>
                    <Trash2 aria-hidden="true" />Eliminar
                  </Button>
                </>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setDialogo('archivar')}>
                  <Archive aria-hidden="true" />Archivar
                </Button>
              )}
            </>
            )}
          </>
        }
      />
      <Fallo error={accion.error} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
        <div className="min-w-0 space-y-5">
          {editable && (
            <Panel titulo="Generar hojas">
              <p className="text-sm text-muted-foreground">
                Se numeran desde la {Math.max(evento.numero_inicial, evento.ultimo_numero + 1).toLocaleString('es')} y ningún cartón
                se repite. Con la primera hoja queda fija la forma de las tablas: descarga antes una muestra.
              </p>
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={alEnviar(() =>
                  generar.mutate(Number(cantidad), {
                    onSuccess: () => {
                      setDesde(null)
                      setHasta(null)
                      toast.success(`${Number(cantidad).toLocaleString('es')} hojas generadas.`)
                    },
                  }),
                )}
              >
                <CampoNumero id="cantidad" etiqueta="Cantidad" valor={cantidad} alCambiar={setCantidad} max={2000} />
                <Button type="submit" disabled={generar.isPending}>
                  <Sparkles aria-hidden="true" />{generar.isPending ? 'Generando…' : 'Generar'}
                </Button>
              </form>
              <Fallo error={generar.error} />
            </Panel>
          )}

          <Panel titulo="Imprimir">
            {evento.hojas > 0 ? (
              <form className="flex flex-wrap items-end gap-3" onSubmit={alEnviar(() => pdf.mutate())}>
                <CampoNumero id="desde" etiqueta="Desde la hoja" valor={desdeN} alCambiar={setDesde} min={primera} max={evento.ultimo_numero} />
                <CampoNumero id="hasta" etiqueta="Hasta la hoja" valor={hastaN} alCambiar={setHasta} min={Number(desdeN) || primera} max={evento.ultimo_numero} />
                <Button type="submit" disabled={pdf.isPending}>
                  <Download aria-hidden="true" />{pdf.isPending ? 'Preparando…' : 'Descargar PDF'}
                </Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">Todavía no hay hojas generadas.</p>
            )}
            <Button variant="outline" size="sm" disabled={muestra.isPending} onClick={() => muestra.mutate()}>
              <Download aria-hidden="true" />Descargar una muestra
            </Button>
            <p className="text-sm text-muted-foreground">Tamaño A4, una hoja por página, hasta 2000 por archivo.</p>
            <Fallo error={pdf.error ?? muestra.error} />
          </Panel>

          {evento.hojas > 0 && (
            <Panel titulo="Consultar una hoja">
              <form className="flex flex-wrap items-end gap-3" onSubmit={alEnviar(() => buscar.mutate(Number(numero)))}>
                <CampoNumero id="numero" etiqueta="Hoja n.º" valor={numero} alCambiar={setNumero} />
                <Button type="submit" variant="outline" disabled={buscar.isPending}>
                  <Search aria-hidden="true" />Ver hoja
                </Button>
                {buscar.data && (
                  <Button type="button" variant="ghost" onClick={() => buscar.reset()}>
                    Volver a la muestra
                  </Button>
                )}
              </form>
              {buscar.data && (
                <p role="status" className="text-sm">
                  Hoja {buscar.data.numero}: el código impreso debe ser <strong className="font-mono">{buscar.data.codigo}</strong>.
                </p>
              )}
              <Fallo error={buscar.error} />
            </Panel>
          )}

          {editable && (
            <Panel titulo="Logo">
              <input ref={archivo} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Archivo del logo" tabIndex={-1} onChange={(e) => void elegirLogo(e)} />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={logo.isPending} onClick={() => archivo.current?.click()}>
                  <ImageUp aria-hidden="true" />{evento.tiene_logo ? 'Cambiar logo' : 'Subir logo'}
                </Button>
                {evento.tiene_logo && (
                  <Button variant="ghost" size="sm" disabled={logo.isPending} onClick={() => logo.mutate(null)}>
                    Quitar
                  </Button>
                )}
              </div>
              <p className="text-sm text-muted-foreground">PNG o JPG. Sale arriba a la izquierda de cada hoja.</p>
              {falloImagen && <p role="alert" className="text-sm text-destructive">No se pudo leer la imagen. Usa un PNG o JPG.</p>}
              <Fallo error={logo.error} />
            </Panel>
          )}
        </div>
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <p className="mb-2 text-sm font-medium text-muted-foreground">
            {buscar.data ? `Hoja ${buscar.data.numero}` : 'Vista previa'}
          </p>
          <VistaHoja datos={evento} logo={urlDelLogo(evento)} hoja={buscar.data} />
        </aside>
      </div>

      {dialogo === 'archivar' && (
        <ConfirmarAccionDialog
          titulo="¿Archivar este bingo?"
          descripcion="Sale de la lista principal y no se pueden generar más hojas. Las hojas se conservan y puedes restaurarlo cuando quieras."
          textoConfirmar="Archivar"
          textoEnCurso="Archivando…"
          ejecutar={() => accion.mutateAsync('archivar')}
          textoExito="Bingo archivado."
          alCerrar={() => setDialogo(null)}
        />
      )}
      {dialogo === 'eliminar' && (
        <ConfirmarEliminarDialog
          titulo={`¿Eliminar «${evento.titulo}»?`}
          descripcion={`Se borrarán también sus ${evento.hojas.toLocaleString('es')} hojas y no se podrán reimprimir. No se puede deshacer.`}
          textoAConfirmar={evento.titulo}
          etiquetaDelTexto="Para confirmar, escribe el título del bingo"
          eliminar={async () => {
            await eliminarEvento(evento.id)
            await refrescar()
            void navigate('/eventos')
          }}
          textoExito="Bingo eliminado."
          alCerrar={() => setDialogo(null)}
        />
      )}
    </div>
  )
}
