/**
 * Tabla de una lista con columnas a gusto de cada persona: se mueven arrastrando el encabezado (o Alt + flechas), se
 * ensanchan por su borde derecho (o Alt + Mayús + flechas; doble clic, ancho automático) y se ocultan desde el icono de
 * la esquina. Se recuerda por tabla en este navegador (`lib/columnas.ts`).
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3, GripVertical } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ANCHO_MINIMO, guardarColumnas, leerColumnas, mover, type Columnas } from '@/lib/columnas'
import { ariaSort } from '@/lib/tabla'
import { cn } from '@/lib/utils'

export interface Columna<T> {
  id: string
  titulo: string
  celda: (fila: T) => ReactNode
  /** Texto completo al pasar el ratón, si la celda se corta. */
  completo?: (fila: T) => string
  /** Clases de sus celdas. */
  clase?: string
  /** Se puede ordenar por ella con este nombre. */
  orden?: string
  /** Va siempre al final y a la vista: las acciones. `clase` vale también para su encabezado. */
  fija?: boolean
}

interface Props<T> {
  /** Nombre con el que se recuerdan sus columnas. */
  nombre: string
  columnas: readonly Columna<T>[]
  filas: readonly T[]
  orden?: { por: string; dir: 'asc' | 'desc'; alOrdenar: (por: string, dir: 'asc' | 'desc') => void }
}

const CLASE_TITULO = 'relative text-center text-[11px] tracking-wide text-muted-foreground uppercase'
const PASO_DE_ANCHO = 16
const ANCHO_DE_ACCIONES = 160
const AYUDA = 'Arrastra o Alt + flechas para mover la columna; Alt + Mayús + flechas, su ancho'

interface Arrastre {
  id: string
  destino: string
}

export function TablaDeDatos<T extends { id: number }>({ nombre, columnas, filas, orden }: Props<T>) {
  const movibles = columnas.filter((c) => !c.fija)
  const ids = movibles.map((c) => c.id)
  const [ajuste, setAjuste] = useState<Columnas>(() => leerColumnas(nombre, ids))
  const [arrastre, setArrastre] = useState<Arrastre | null>(null)
  const [anuncio, setAnuncio] = useState('')
  const titulos = useRef(new Map<string, HTMLTableCellElement>())
  /** Lo que se está haciendo con el puntero, y si ya se movió lo bastante para no ser una pulsación. */
  const gesto = useRef<{ tipo: 'mover' | 'ancho'; id: string; x: number; anchos: Record<string, number>; activo: boolean } | null>(null)
  const huboArrastre = useRef(false)
  const enfocar = useRef<HTMLElement | null>(null)

  // Al cambiar de sitio, el navegador puede quitarle el foco al encabezado que se movió con el teclado.
  useEffect(() => {
    enfocar.current?.focus()
    enfocar.current = null
  })

  const visibles = ajuste.orden.filter((id) => !ajuste.ocultas.includes(id)).map((id) => movibles.find((c) => c.id === id)!)
  const todas = [...visibles, ...columnas.filter((c) => c.fija)]
  const conAnchos = Object.keys(ajuste.anchos).length > 0
  const anchoDe = (id: string) => ajuste.anchos[id] ?? 140
  const personalizada = conAnchos || ajuste.ocultas.length > 0 || ajuste.orden.some((id, i) => id !== ids[i])

  function cambiar(nuevo: Columnas) {
    setAjuste(nuevo)
    guardarColumnas(nombre, nuevo)
  }
  function restablecer() {
    guardarColumnas(nombre, null)
    setAjuste(leerColumnas(nombre, ids))
  }
  function llevar(id: string, destino: string) {
    if (id === destino) return
    cambiar({ ...ajuste, orden: mover(ajuste.orden, id, destino) })
    const sitio = visibles.findIndex((c) => c.id === destino) + 1
    setAnuncio(`${movibles.find((c) => c.id === id)?.titulo}: columna ${sitio} de ${visibles.length}`)
  }
  /** Los anchos que se ven ahora. Al fijar una columna se fijan todas: si no, el sobrante movería las demás. */
  const medir = () => Object.fromEntries(todas.map((c) => [c.id, Math.round(titulos.current.get(c.id)?.offsetWidth ?? 0)]))
  const conAncho = (anchos: Record<string, number>, id: string, ancho: number) => ({
    ...ajuste,
    anchos: { ...ajuste.anchos, ...Object.fromEntries(ids.filter((x) => (anchos[x] ?? 0) >= ANCHO_MINIMO).map((x) => [x, anchos[x]])), [id]: Math.min(2000, Math.max(ANCHO_MINIMO, Math.round(ancho))) },
  })

  /** La columna cuyo sitio ocuparía la que se arrastra con el puntero en `x`. */
  function destinoEn(x: number, id: string): string {
    const otras = visibles.filter((c) => c.id !== id)
    const antes = otras.filter((c) => {
      const r = titulos.current.get(c.id)!.getBoundingClientRect()
      return r.left + r.width / 2 < x
    }).length
    return visibles[antes].id
  }

  function alBajar(e: PointerEvent<HTMLElement>, tipo: 'mover' | 'ancho', id: string) {
    huboArrastre.current = false
    if (e.button !== 0) return
    // Con el dedo, el encabezado sigue sirviendo para desplazar la tabla: se mueve solo desde su asa.
    if (tipo === 'mover' && e.pointerType !== 'mouse' && !(e.target as Element).closest('[data-asa]')) return
    gesto.current = { tipo, id, x: e.clientX, anchos: medir(), activo: false }
    if (tipo === 'ancho') e.stopPropagation()
  }
  function alMover(e: PointerEvent<HTMLElement>) {
    const g = gesto.current
    if (g === null) return
    if (!g.activo) {
      if (Math.abs(e.clientX - g.x) < 5) return
      g.activo = true
      huboArrastre.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (g.tipo === 'mover') setArrastre({ id: g.id, destino: destinoEn(e.clientX, g.id) })
    else setAjuste(conAncho(g.anchos, g.id, (g.anchos[g.id] ?? 140) + e.clientX - g.x))
  }
  function alSoltar(e: PointerEvent<HTMLElement>) {
    const g = gesto.current
    gesto.current = null
    setArrastre(null)
    if (g === null || !g.activo) return
    if (g.tipo === 'mover') llevar(g.id, destinoEn(e.clientX, g.id))
    else cambiar(conAncho(g.anchos, g.id, (g.anchos[g.id] ?? 140) + e.clientX - g.x))
  }
  function alCancelar() {
    if (gesto.current?.tipo === 'ancho') setAjuste(leerColumnas(nombre, ids))
    gesto.current = null
    setArrastre(null)
  }
  function alTeclear(e: KeyboardEvent<HTMLElement>, id: string) {
    const paso = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!e.altKey || paso === 0) return
    // Alt + flecha es «atrás» en el navegador.
    e.preventDefault()
    if (e.shiftKey) {
      const anchos = medir()
      cambiar(conAncho(anchos, id, (anchos[id] || 140) + paso * PASO_DE_ANCHO))
      return
    }
    const destino = visibles[visibles.findIndex((c) => c.id === id) + paso]
    if (destino === undefined) return
    enfocar.current = e.target as HTMLElement
    llevar(id, destino.id)
  }

  function marca(id: string) {
    if (arrastre === null) return undefined
    if (arrastre.id === id) return 'opacity-40'
    if (arrastre.destino !== id) return undefined
    const haciaDerecha = visibles.findIndex((c) => c.id === arrastre.id) < visibles.findIndex((c) => c.id === id)
    return haciaDerecha ? 'shadow-[inset_-3px_0_0_var(--primary)]' : 'shadow-[inset_3px_0_0_var(--primary)]'
  }

  const anchoTotal = visibles.reduce((n, c) => n + anchoDe(c.id), todas.length > visibles.length ? ANCHO_DE_ACCIONES : 0)
  return (
    <div className="relative rounded-xl border bg-card">
      <span aria-live="polite" className="sr-only">{anuncio}</span>
      <div className="overflow-hidden rounded-[inherit]">
        <Table className={cn(conAnchos && 'table-fixed', arrastre !== null && 'select-none')} style={conAnchos ? { width: `max(100%, ${anchoTotal}px)` } : undefined}>
          <TableHeader>
            <TableRow>
              {todas.map((c, i) => {
                const sentido = orden !== undefined && c.orden !== undefined && orden.por === c.orden && orden.dir
                const Icono = sentido === false ? ArrowUpDown : sentido === 'asc' ? ArrowUp : ArrowDown
                return (
                  <TableHead
                    key={c.id}
                    ref={(th) => { if (th === null) titulos.current.delete(c.id); else titulos.current.set(c.id, th) }}
                    aria-sort={c.orden === undefined ? undefined : ariaSort(sentido)}
                    // La última se queda con lo que sobra: así la tabla llena su marco y las demás siguen al puntero.
                    style={conAnchos && i < todas.length - 1 ? { width: anchoDe(c.id) } : undefined}
                    className={cn(CLASE_TITULO, 'group/titulo', c.fija ? c.clase : 'cursor-grab', i === todas.length - 1 && 'last:pr-11', marca(c.id))}
                    {...(!c.fija && {
                      onPointerDown: (e: PointerEvent<HTMLElement>) => alBajar(e, 'mover', c.id),
                      onPointerMove: alMover,
                      onPointerUp: alSoltar,
                      onPointerCancel: alCancelar,
                      onKeyDown: (e: KeyboardEvent<HTMLElement>) => alTeclear(e, c.id),
                      // Soltar una columna encima de un título no es pulsarlo para ordenar.
                      onClickCapture: (e: React.MouseEvent) => { if (huboArrastre.current) { huboArrastre.current = false; e.stopPropagation() } },
                    })}
                  >
                    {!c.fija && (
                      <span
                        data-asa="" aria-hidden="true"
                        className="absolute inset-y-0 left-0 flex w-3.5 touch-none items-center justify-center opacity-0 group-focus-within/titulo:opacity-70 group-hover/titulo:opacity-70 pointer-coarse:w-5 pointer-coarse:opacity-50"
                      >
                        <GripVertical className="size-3.5" />
                      </span>
                    )}
                    {c.fija ? c.titulo : (
                      <button
                        type="button" title={c.orden === undefined ? AYUDA : `Pulsa para ordenar. ${AYUDA}`}
                        className={cn('relative rounded-sm uppercase outline-none focus-visible:ring-3 focus-visible:ring-ring/50', c.orden === undefined ? 'cursor-grab' : 'hover:text-foreground')}
                        onClick={() => { if (c.orden !== undefined) orden?.alOrdenar(c.orden, sentido === 'asc' ? 'desc' : 'asc') }}
                      >
                        {c.titulo}
                        {c.orden !== undefined && <Icono aria-hidden="true" className="absolute top-1/2 left-full ml-1 size-3 -translate-y-1/2" />}
                      </button>
                    )}
                    {!c.fija && (
                      <span
                        data-ancho={c.id} aria-hidden="true" title="Arrastra para cambiar el ancho; doble clic, automático"
                        className="absolute inset-y-0 right-0 z-1 w-2 cursor-col-resize touch-none after:absolute after:inset-y-2 after:right-0 after:w-0.5 after:rounded-full hover:after:bg-primary pointer-coarse:hidden"
                        onPointerDown={(e) => alBajar(e, 'ancho', c.id)}
                        onDoubleClick={() => cambiar({ ...ajuste, anchos: {} })}
                      />
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filas.map((fila) => (
              <TableRow key={fila.id} className="text-center">
                {todas.map((c, i) => (
                  <TableCell
                    key={c.id} title={c.completo?.(fila)}
                    className={cn(c.fija ? 'w-px py-1 whitespace-nowrap' : 'max-w-64 truncate py-1.5 whitespace-nowrap', c.clase, conAnchos && !c.fija && 'max-w-none sm:max-w-none', i === todas.length - 1 && 'last:pr-11')}
                  >
                    {c.celda(fila)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" title="Columnas" aria-label="Columnas" className={cn('absolute top-2 right-1.5 z-2 bg-card', personalizada && 'text-primary')}>
            <Columns3 aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Columnas a la vista</DropdownMenuLabel>
          {ajuste.orden.map((id) => {
            const visible = !ajuste.ocultas.includes(id)
            return (
              <DropdownMenuCheckboxItem
                key={id} checked={visible} disabled={visible && visibles.length === 1} className="pointer-coarse:min-h-11"
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={() => cambiar({ ...ajuste, ocultas: visible ? [...ajuste.ocultas, id] : ajuste.ocultas.filter((x) => x !== id) })}
              >
                {movibles.find((c) => c.id === id)?.titulo}
              </DropdownMenuCheckboxItem>
            )
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!personalizada} onSelect={restablecer} className="pointer-coarse:min-h-11">Restablecer columnas</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
