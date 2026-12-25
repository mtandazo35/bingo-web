/** Alta y edición de un evento, con la hoja a la vista mientras se escribe. */
import { useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { CLASE_VOLVER } from '@/components/piezasDeFicha'
import { RecursoNoEncontrado } from '@/components/RecursoNoEncontrado'
import { RequirePermission } from '@/components/RequirePermission'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { ApiError } from '@/lib/api'
import { textoDeError } from '@/lib/errores'
import { leerIdDeRuta } from '@/lib/formato'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { crearEvento, editarEvento } from './api'
import { EditorEncabezado } from './EditorEncabezado'
import { EditorFiguras } from './EditorFiguras'
import { EditorImagenes } from './EditorImagenes'
import { ajustarFiguras, centroDe, conCentro } from './figuras'
import { useCambioDeEvento, useEvento } from './hooks'
import type { DatosEvento, Evento } from './tipos'
import { ENCABEZADO_NORMAL } from './papel'
import { VistaHoja } from './VistaHoja'

const NUEVO: DatosEvento = {
  titulo: '', subtitulo: '', organizador: '', lugar: '', fecha: '', hora: '', valor: '', nota: 'Traer lápiz',
  centro: '', premios: [], color: '#1e3a5f', tablas_por_hoja: 4, figuras: ajustarFiguras([], 4), numero_inicial: 1,
  numeros_iguales: false, encabezado: ENCABEZADO_NORMAL, imagenes: [],
}

function datosDe(e: Evento): DatosEvento {
  return {
    titulo: e.titulo, subtitulo: e.subtitulo, organizador: e.organizador, lugar: e.lugar, fecha: e.fecha, hora: e.hora,
    valor: e.valor, nota: e.nota, centro: e.centro, premios: e.premios, color: e.color,
    tablas_por_hoja: e.tablas_por_hoja, figuras: e.figuras, numero_inicial: e.numero_inicial,
    numeros_iguales: e.numeros_iguales, encabezado: e.encabezado, imagenes: e.imagenes,
  }
}

export function EventoNuevoPage() {
  return (
    <RequirePermission permiso="eventos:gestionar">
      <Formulario evento={null} />
    </RequirePermission>
  )
}

export function EventoEditarPage() {
  const id = leerIdDeRuta(useParams().id)
  const consulta = useEvento(id)
  if (id === null || (consulta.error instanceof ApiError && consulta.error.status === 404)) {
    return <RecursoNoEncontrado titulo="Evento no encontrado" descripcion="Puede que se haya eliminado." volverA="/eventos" textoVolver="Volver a eventos" />
  }
  if (consulta.isError) {
    return <ErrorDeCarga titulo="No se pudo cargar el evento" error={consulta.error} alReintentar={() => void consulta.refetch()} />
  }
  if (consulta.data === undefined) return <CargandoLista texto="Cargando evento…" />
  return (
    <RequirePermission permiso="eventos:gestionar">
      <Formulario key={id} evento={consulta.data} />
    </RequirePermission>
  )
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">{titulo}</h2>
        {descripcion && <p className="text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {children}
    </section>
  )
}

function Formulario({ evento }: { evento: Evento | null }) {
  const titulo = evento === null ? 'Nuevo bingo' : 'Editar bingo'
  useTituloDeDocumento(titulo)
  const navigate = useNavigate()
  const [datos, setDatos] = useState<DatosEvento>(() => (evento === null ? NUEVO : datosDe(evento)))
  const [unaFigura, setUnaFigura] = useState(() => datos.figuras.every((f) => f === datos.figuras[0]))
  const [premios, setPremios] = useState(() => datos.premios.join('\n'))
  const cambio = useCambioDeEvento((d: DatosEvento) => (evento === null ? crearEvento(d) : editarEvento(evento.id, d)))
  const errores = (cambio.error instanceof ApiError && cambio.error.campos) || {}
  const centro = centroDe(datos.figuras)
  const conHojas = evento !== null && evento.hojas > 0
  const volver = evento === null ? '/eventos' : `/eventos/${evento.id}`

  const poner = (parcial: Partial<DatosEvento>) => setDatos((d) => ({ ...d, ...parcial }))
  const lista = premios.split('\n').map((p) => p.trim()).filter((p) => p !== '')

  function enviar(e: FormEvent) {
    e.preventDefault()
    cambio.mutate(
      { ...datos, premios: lista },
      {
        onSuccess: (guardado) => {
          toast.success(evento === null ? 'Bingo creado.' : 'Cambios guardados.')
          void navigate(`/eventos/${guardado.id}`)
        },
        onError: (error) => {
          const primero = error instanceof ApiError ? Object.keys(error.campos ?? {})[0] : undefined
          if (primero !== undefined) document.getElementById(`campo-${primero}`)?.focus()
        },
      },
    )
  }

  function Error({ campo }: { campo: string }) {
    const texto = errores[campo]
    return texto === undefined ? null : (
      <p id={`error-${campo}`} role="alert" className="text-sm text-destructive">
        {texto}
      </p>
    )
  }

  const texto = (
    campo: 'titulo' | 'subtitulo' | 'organizador' | 'lugar' | 'fecha' | 'hora' | 'valor' | 'nota' | 'centro',
    etiqueta: string,
    extra: { maxLength?: number; type?: string; placeholder?: string; required?: boolean; className?: string } = {},
  ) => {
    const { className, ...resto } = extra
    return (
      <div className={className ?? 'space-y-1.5'}>
        <Label htmlFor={`campo-${campo}`}>{etiqueta}</Label>
        <Input
          id={`campo-${campo}`}
          value={datos[campo]}
          onChange={(e) => poner({ [campo]: e.target.value })}
          aria-invalid={errores[campo] !== undefined}
          aria-describedby={errores[campo] === undefined ? undefined : `error-${campo}`}
          {...resto}
        />
        {Error({ campo })}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <Link to={volver} className={CLASE_VOLVER}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          Volver
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
        <form onSubmit={enviar} className="min-w-0 space-y-5" aria-label={titulo}>
          <Seccion titulo="Encabezado">
            <div className="grid gap-4 sm:grid-cols-2">
              {texto('titulo', 'Título', { maxLength: 80, required: true, placeholder: 'Gran bingo solidario', className: 'space-y-1.5 sm:col-span-2' })}
              {texto('subtitulo', 'Subtítulo', { maxLength: 120 })}
              {texto('organizador', 'Organizado por', { maxLength: 160 })}
              {texto('valor', 'Valor de la hoja', { maxLength: 30, placeholder: '$ 2,00' })}
              <div className="space-y-1.5">
                <Label htmlFor="campo-color">Color</Label>
                <Input id="campo-color" type="color" value={datos.color} onChange={(e) => poner({ color: e.target.value })} className="p-1" />
                {Error({ campo: 'color' })}
              </div>
            </div>
            <EditorEncabezado valor={datos.encabezado} alCambiar={(encabezado) => poner({ encabezado })} />
            {Error({ campo: 'encabezado' })}
          </Seccion>

          <Seccion titulo="Imágenes" descripcion="Logos o fotos: a los lados, al centro, a todo el ancho o encima de las tablas. Hasta 10.">
            <EditorImagenes imagenes={datos.imagenes} tablas={datos.tablas_por_hoja} eventoId={evento?.id} alCambiar={(imagenes) => poner({ imagenes })} />
            {Error({ campo: 'imagenes' })}
          </Seccion>

          <Seccion
            titulo="Tablas"
            descripcion={
              conHojas
                ? 'Ya hay hojas generadas, así que esta parte no se puede cambiar. Para otra forma, duplica el bingo.'
                : 'Las casillas marcadas llevan número. Pulsa una casilla para ponerlo o quitarlo.'
            }
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="campo-tablas_por_hoja">Tablas por hoja</Label>
                <SelectNativo
                  id="campo-tablas_por_hoja"
                  disabled={conHojas}
                  value={datos.tablas_por_hoja}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    poner({
                      tablas_por_hoja: n,
                      figuras: unaFigura ? Array<string>(n).fill(datos.figuras[0]) : ajustarFiguras(datos.figuras, n),
                      // Una imagen que iba en una tabla que ya no existe pasa a todas.
                      imagenes: datos.imagenes.map((x) => (x.tabla > n ? { ...x, tabla: 0 } : x)),
                    })
                  }}
                >
                  {[1, 2, 4, 6].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </SelectNativo>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="campo-numero_inicial">Primera hoja n.º</Label>
                <Input
                  id="campo-numero_inicial"
                  type="number"
                  min={1}
                  disabled={conHojas}
                  value={datos.numero_inicial === 0 ? '' : datos.numero_inicial}
                  onChange={(e) => poner({ numero_inicial: Math.trunc(Number(e.target.value)) })}
                  aria-invalid={errores.numero_inicial !== undefined}
                />
                {Error({ campo: 'numero_inicial' })}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="campo-casilla-centro">Casilla del centro</Label>
                <SelectNativo
                  id="campo-casilla-centro" disabled={conHojas} value={centro}
                  onChange={(e) => poner({ figuras: datos.figuras.map((f) => conCentro(f, e.target.value === 'numero')) })}
                >
                  <option value="texto">LIBRE u otro texto</option>
                  <option value="numero">Un número</option>
                  {centro === 'varios' && <option value="varios" disabled>Distinta según la tabla</option>}
                </SelectNativo>
              </div>
              {centro !== 'numero' && texto('centro', 'Texto del centro', { maxLength: 16, placeholder: 'LIBRE' })}
            </div>
            {datos.tablas_por_hoja > 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="campo-numeros">Números de las tablas</Label>
                  <SelectNativo
                    id="campo-numeros" disabled={conHojas} value={datos.numeros_iguales ? 'iguales' : 'diferentes'}
                    onChange={(e) => poner({ numeros_iguales: e.target.value === 'iguales' })}
                  >
                    <option value="diferentes">Diferentes en cada tabla</option>
                    <option value="iguales">Los mismos en todas</option>
                  </SelectNativo>
                  <p className="text-sm text-muted-foreground">
                    {datos.numeros_iguales ? 'Cada tabla de la hoja sirve para una jugada, con los mismos números.' : 'Cada hoja lleva varios cartones distintos.'}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="campo-figura">Figura</Label>
                  <SelectNativo
                    id="campo-figura" disabled={conHojas} value={unaFigura ? 'una' : 'varias'}
                    onChange={(e) => {
                      const una = e.target.value === 'una'
                      setUnaFigura(una)
                      if (una) poner({ figuras: datos.figuras.map(() => datos.figuras[0]) })
                    }}
                  >
                    <option value="una">La misma en todas las tablas</option>
                    <option value="varias">Elegir la de cada tabla</option>
                  </SelectNativo>
                </div>
              </div>
            )}
            <EditorFiguras unaParaTodas={unaFigura && datos.tablas_por_hoja > 1} figuras={datos.figuras} centro={datos.centro} alCambiar={(figuras) => poner({ figuras })} deshabilitado={conHojas} />
            {Error({ campo: 'figuras' })}
          </Seccion>

          <Seccion titulo="Premios y datos del evento">
            <div className="space-y-1.5">
              <Label htmlFor="campo-premios">Premios</Label>
              <Textarea
                id="campo-premios"
                rows={5}
                value={premios}
                onChange={(e) => setPremios(e.target.value)}
                placeholder={'Primera quina: canasta de víveres\nTabla llena: ventilador'}
                aria-invalid={errores.premios !== undefined}
                aria-describedby="ayuda-premios"
              />
              <p id="ayuda-premios" className="text-sm text-muted-foreground">Uno por línea, hasta 12.</p>
              {Error({ campo: 'premios' })}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {texto('fecha', 'Fecha', { type: 'date' })}
              {texto('hora', 'Hora', { type: 'time' })}
              {texto('lugar', 'Lugar', { maxLength: 160 })}
              {texto('nota', 'Nota', { maxLength: 160 })}
            </div>
          </Seccion>

          {cambio.isError && (
            <Alert variant="destructive">
              <AlertDescription>{textoDeError(cambio.error)}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button asChild variant="outline">
              <Link to={volver}>Cancelar</Link>
            </Button>
            <Button type="submit" disabled={cambio.isPending}>
              {cambio.isPending ? 'Guardando…' : evento === null ? 'Crear bingo' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <p className="mb-2 text-sm font-medium text-muted-foreground">Vista previa</p>
          <VistaHoja datos={{ ...datos, premios: lista }} eventoId={evento?.id} />
        </aside>
      </div>
    </div>
  )
}
