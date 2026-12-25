/** Lista de bingos. Búsqueda, archivados y página viven en la URL. */
import { useState } from 'react'
import { Grid3x3, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { BuscadorLista } from '@/components/BuscadorLista'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista, ListaVacia } from '@/components/ListaEstados'
import { PaginacionLista } from '@/components/PaginacionLista'
import { TablaDeDatos, type Columna } from '@/components/TablaDeDatos'
import { Button } from '@/components/ui/button'
import { tienePermiso, useAuth } from '@/features/auth/contract'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { EliminarBingoDialog } from './EliminarBingoDialog'
import { useEventos } from './hooks'
import type { Evento } from './tipos'

const entero = (v: string | null, defecto: number) => (v !== null && /^[1-9]\d{0,5}$/.test(v) ? Number(v) : defecto)

function fechaCorta(e: Evento): string {
  if (e.fecha === '') return '—'
  const f = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${e.fecha}T12:00:00Z`))
  return e.hora === '' ? f : `${f}, ${e.hora}`
}

export function EventosPage() {
  useTituloDeDocumento('Generador de bingos')
  const { usuario } = useAuth()
  const gestiona = tienePermiso(usuario, 'eventos:gestionar')
  const elimina = tienePermiso(usuario, 'eventos:eliminar')
  const [url, setUrl] = useSearchParams()
  const filtros = {
    q: url.get('q') ?? '',
    archivados: url.get('archivados') === '1',
    pagina: entero(url.get('pagina'), 1),
    tamano: entero(url.get('tamano'), 20),
  }
  const consulta = useEventos(filtros)
  const [aEliminar, setAEliminar] = useState<Evento | null>(null)

  function cambiar(nuevo: Record<string, string>) {
    const p = new URLSearchParams(url)
    // Cualquier filtro nuevo vuelve a la primera página.
    p.delete('pagina')
    for (const [k, v] of Object.entries(nuevo)) {
      if (v === '') p.delete(k)
      else p.set(k, v)
    }
    setUrl(p)
  }

  const columnas: Columna<Evento>[] = [
    {
      id: 'titulo', titulo: 'Título', completo: (e) => e.titulo, clase: 'max-w-48 sm:max-w-72',
      celda: (e) => <Link to={`/eventos/${e.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{e.titulo}</Link>,
    },
    { id: 'fecha', titulo: 'Fecha', celda: fechaCorta },
    { id: 'lugar', titulo: 'Lugar', celda: (e) => e.lugar || '—', completo: (e) => e.lugar, clase: 'max-w-56' },
    { id: 'valor', titulo: 'Valor', celda: (e) => e.valor || '—', completo: (e) => e.valor },
    { id: 'tablas', titulo: 'Tablas', celda: (e) => e.tablas_por_hoja },
    { id: 'hojas', titulo: 'Hojas', celda: (e) => e.hojas.toLocaleString('es'), clase: 'tabular-nums' },
  ]
  if (gestiona || elimina) {
    columnas.push({
      id: 'acciones', titulo: 'Acciones', fija: true,
      celda: (e) => (
        <div className="flex justify-center">
          {gestiona && !e.archivado && (
            <Button asChild variant="ghost" size="icon-sm" title="Editar" className="pointer-coarse:size-11">
              <Link to={`/eventos/${e.id}/editar`} aria-label={`Editar: ${e.titulo}`}><Pencil aria-hidden="true" /></Link>
            </Button>
          )}
          {elimina && (
            <Button
              variant="ghost" size="icon-sm" title="Eliminar" aria-label={`Eliminar: ${e.titulo}`}
              className="text-destructive hover:text-destructive pointer-coarse:size-11" onClick={() => setAEliminar(e)}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          )}
        </div>
      ),
    })
  }
  const datos = consulta.data
  const paginas = datos ? Math.ceil(datos.total / filtros.tamano) : 0
  const nuevo = gestiona && (
    <Button asChild>
      <Link to="/eventos/nuevo"><Plus aria-hidden="true" />Nuevo bingo</Link>
    </Button>
  )

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Generador de bingos</h1>
        {nuevo}
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <BuscadorLista valor={filtros.q} alBuscar={(q) => cambiar({ q })} etiqueta="Buscar bingos" placeholder="Buscar por título, organizador o lugar" />
        </div>
        <Button variant={filtros.archivados ? 'secondary' : 'outline'} aria-pressed={filtros.archivados} onClick={() => cambiar({ archivados: filtros.archivados ? '' : '1' })}>
          Archivados
        </Button>
      </div>

      {consulta.isError ? (
        <ErrorDeCarga titulo="No se pudieron cargar los bingos" error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : datos === undefined ? (
        <CargandoLista texto="Cargando bingos…" />
      ) : datos.items.length === 0 ? (
        filtros.q !== '' || filtros.archivados || filtros.pagina > 1 ? (
          <ListaVacia icono={Grid3x3} titulo="Ningún bingo coincide" descripcion="Prueba con otra búsqueda.">
            <Button variant="outline" onClick={() => setUrl({})}>Limpiar filtros</Button>
          </ListaVacia>
        ) : (
          <ListaVacia icono={Grid3x3} titulo="Todavía no hay bingos" descripcion="Crea el primero, genera sus hojas y descárgalas para imprimir.">
            {nuevo}
          </ListaVacia>
        )
      ) : (
        <>
          <TablaDeDatos nombre="eventos" columnas={columnas} filas={datos.items} />
          <PaginacionLista
            sustantivo={{ singular: 'bingo', plural: 'bingos' }}
            pagina={filtros.pagina}
            tamano={filtros.tamano}
            cantidadEnPagina={datos.items.length}
            total={datos.total}
            totalPaginas={paginas}
            puedeAnterior={filtros.pagina > 1}
            puedeSiguiente={filtros.pagina < paginas}
            alAnterior={() => cambiar({ pagina: String(filtros.pagina - 1) })}
            alSiguiente={() => cambiar({ pagina: String(filtros.pagina + 1) })}
            alCambiarTamano={(t) => cambiar({ tamano: String(t) })}
          />
        </>
      )}
      {aEliminar && <EliminarBingoDialog evento={aEliminar} alCerrar={() => setAEliminar(null)} />}
    </section>
  )
}
