/**
 * Lo común de Auditoría y Accesos: buscador, fechas, un filtro o dos propios, tabla (tarjetas en pantallas compactas)
 * y paginación. Todo el estado vive en la URL. Solo lectura.
 */
import { useId, type ReactNode } from 'react'
import { ScrollText } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { BarraDeFiltros } from '@/components/BarraDeFiltros'
import { BuscadorLista } from '@/components/BuscadorLista'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista, ListaVacia } from '@/components/ListaEstados'
import { PaginacionLista, type Sustantivo } from '@/components/PaginacionLista'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { leerBusqueda, leerPagina, leerTamanoPagina, totalDePaginas } from '@/lib/listas'
import { PANTALLA_COMPACTA, useCoincide } from '@/lib/useCoincide'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { useRegistros } from './api'

export interface Opcion {
  valor: string
  texto: string
}

export interface FiltroPropio {
  clave: string
  etiqueta: string
  /** Texto de la opción sin filtrar. */
  todos: string
  opciones: readonly Opcion[]
  /** Otros filtros que dejan de tener sentido al cambiar este. */
  limpia?: string
}

interface Props<T> {
  recurso: 'auditoria' | 'accesos'
  titulo: string
  descripcion: string
  pista: string
  sustantivo: Sustantivo
  filtros: readonly FiltroPropio[]
  columnas: readonly string[]
  /** Las celdas de una fila, en el orden de `columnas`. */
  celdas: (fila: T) => ReactNode[]
  tarjeta: (fila: T) => ReactNode
}

const esDia = (v: string | null) => (v !== null && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')

function Campo({ etiqueta, children }: { etiqueta: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{etiqueta}</Label>
      {children(id)}
    </div>
  )
}

export function PantallaDeRegistros<T extends { id: number }>({
  recurso, titulo, descripcion, pista, sustantivo, filtros, columnas, celdas, tarjeta,
}: Props<T>) {
  useTituloDeDocumento(titulo)
  const compacta = useCoincide(PANTALLA_COMPACTA)
  const [url, setUrl] = useSearchParams()
  const pagina = leerPagina(url.get('page'))
  const tamano = leerTamanoPagina(url.get('page_size'))
  const valores: Record<string, string> = { q: leerBusqueda(url.get('q')), desde: esDia(url.get('desde')), hasta: esDia(url.get('hasta')) }
  for (const { clave, opciones } of filtros) {
    const v = url.get(clave) ?? ''
    valores[clave] = opciones.some((o) => o.valor === v) ? v : ''
  }
  const peticion = new URLSearchParams({ page: String(pagina), page_size: String(tamano) })
  for (const [k, v] of Object.entries(valores)) if (v !== '') peticion.set(k, v)
  const consulta = useRegistros<T>(recurso, peticion.toString())
  const datos = consulta.data
  const activos = Object.entries(valores).filter(([k, v]) => k !== 'q' && v !== '').length
  const hayFiltros = activos > 0 || valores.q !== ''
  const paginas = totalDePaginas(datos?.total ?? 0, tamano)

  function cambiar(nuevo: Record<string, string>) {
    const p = new URLSearchParams(url)
    // Cualquier filtro nuevo vuelve a la primera página.
    p.delete('page')
    for (const [k, v] of Object.entries(nuevo)) {
      if (v === '') p.delete(k)
      else p.set(k, v)
    }
    setUrl(p)
  }
  const limpiar = () => setUrl({})
  const dia = (clave: 'desde' | 'hasta', etiqueta: string) => (
    <Campo etiqueta={etiqueta}>
      {(id) => (
        <Input
          id={id} type="date" className="w-full pointer-coarse:h-11 xl:w-38" value={valores[clave]}
          min={clave === 'hasta' ? valores.desde : undefined} max={clave === 'desde' ? valores.hasta : undefined}
          onChange={(e) => cambiar({ [clave]: e.target.value })}
        />
      )}
    </Campo>
  )

  return (
    <section className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        <p className="text-sm text-muted-foreground">{descripcion}</p>
      </header>
      <BarraDeFiltros
        compacta={compacta}
        activos={activos}
        hayFiltros={hayFiltros}
        mostrarLimpiar={datos === undefined || datos.items.length > 0}
        alLimpiar={limpiar}
        descripcion="Los cambios se aplican al instante."
        buscador={<BuscadorLista valor={valores.q ?? ''} alBuscar={(q) => cambiar({ q })} etiqueta={`Buscar en ${titulo.toLowerCase()}`} placeholder={pista} />}
        campos={
          <>
            {filtros.map((f) => (
              <Campo key={f.clave} etiqueta={f.etiqueta}>
                {(id) => (
                  <SelectNativo
                    id={id} className="w-full xl:w-44" value={valores[f.clave]}
                    onChange={(e) => cambiar({ [f.clave]: e.target.value, ...(f.limpia !== undefined && { [f.limpia]: '' }) })}
                  >
                    <option value="">{f.todos}</option>
                    {f.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                  </SelectNativo>
                )}
              </Campo>
            ))}
            {dia('desde', 'Desde')}
            {dia('hasta', 'Hasta')}
          </>
        }
      />

      {consulta.isError ? (
        <ErrorDeCarga titulo="No se pudieron cargar los registros" error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : datos === undefined ? (
        <CargandoLista texto="Cargando registros…" />
      ) : datos.items.length === 0 ? (
        <ListaVacia
          icono={ScrollText}
          titulo={hayFiltros || pagina > 1 ? 'Nada coincide' : 'Todavía no hay registros'}
          descripcion={hayFiltros || pagina > 1 ? 'Prueba con otra búsqueda, otras fechas u otros filtros.' : 'Aparecerán aquí en cuanto haya actividad.'}
        >
          {(hayFiltros || pagina > 1) && <Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>}
        </ListaVacia>
      ) : (
        <>
          {compacta ? (
            <ul className="divide-y rounded-xl border bg-card">
              {datos.items.map((fila) => <li key={fila.id} className="px-4 py-3 text-sm">{tarjeta(fila)}</li>)}
            </ul>
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    {columnas.map((c) => <TableHead key={c} className="text-center text-[11px] tracking-wide text-muted-foreground uppercase">{c}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {datos.items.map((fila) => (
                    <TableRow key={fila.id} className="text-center">
                      {celdas(fila).map((celda, i) => <TableCell key={columnas[i]} className="max-w-64 truncate py-1.5 whitespace-nowrap">{celda}</TableCell>)}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <PaginacionLista
            sustantivo={sustantivo}
            tactil={compacta}
            pagina={pagina}
            tamano={tamano}
            cantidadEnPagina={datos.items.length}
            total={datos.total}
            totalPaginas={paginas}
            puedeAnterior={pagina > 1}
            puedeSiguiente={pagina < paginas}
            alAnterior={() => cambiar({ page: String(pagina - 1) })}
            alSiguiente={() => cambiar({ page: String(pagina + 1) })}
            alCambiarTamano={(t) => cambiar({ page_size: String(t) })}
          />
        </>
      )}
    </section>
  )
}
