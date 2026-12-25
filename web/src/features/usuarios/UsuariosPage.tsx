/** Lista de usuarios. Búsqueda, filtros, orden y página viven en la URL. */
import { ArrowDown, ArrowUp, ArrowUpDown, Plus, Users } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { BuscadorLista } from '@/components/BuscadorLista'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { InsigniaEstado } from '@/components/InsigniaEstado'
import { CargandoLista, ListaVacia } from '@/components/ListaEstados'
import { PaginacionLista } from '@/components/PaginacionLista'
import { Button } from '@/components/ui/button'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatearFecha } from '@/lib/formato'
import { enteroPositivo, leerBusqueda, leerDireccion, leerOrden, leerPagina, leerTamanoPagina, totalDePaginas } from '@/lib/listas'
import { ariaSort } from '@/lib/tabla'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'
import { AccionesDeUsuario } from './AccionesDeUsuario'
import { ESTADOS, ORDENES, type FiltrosUsuarios } from './api'
import { useRoles, useUsuarios } from './hooks'

const COLUMNAS: readonly { titulo: string; orden?: FiltrosUsuarios['orden'] }[] = [
  { titulo: 'Nombre', orden: 'nombre' },
  { titulo: 'Correo', orden: 'correo' },
  { titulo: 'Rol', orden: 'rol' },
  { titulo: 'Estado' },
  { titulo: 'Creado', orden: 'creado_en' },
  { titulo: 'Acciones' },
]
const CLASE_TITULO = 'text-center text-[11px] tracking-wide text-muted-foreground uppercase'
/** En el teléfono los iconos quedarían fuera de la vista: las acciones están en la ficha. */
const SOLO_ANCHA = 'max-sm:hidden'

export function UsuariosPage() {
  useTituloDeDocumento('Usuarios')
  const [url, setUrl] = useSearchParams()
  const roles = useRoles()
  const filtros: FiltrosUsuarios = {
    q: leerBusqueda(url.get('q')),
    estado: leerOrden(url.get('estado'), ESTADOS) ?? 'activos',
    rol: enteroPositivo(url.get('rol')) ?? 0,
    orden: leerOrden(url.get('orden'), ORDENES) ?? 'nombre',
    dir: leerDireccion(url.get('dir')),
    pagina: leerPagina(url.get('page')),
    tamano: leerTamanoPagina(url.get('page_size')),
  }
  const consulta = useUsuarios(filtros)
  const datos = consulta.data
  const filtrada = filtros.q !== '' || filtros.estado !== 'activos' || filtros.rol !== 0 || filtros.pagina > 1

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

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link to="/usuarios/roles">Roles</Link></Button>
          <Button asChild><Link to="/usuarios/nuevo"><Plus aria-hidden="true" />Nuevo usuario</Link></Button>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-0">
          <BuscadorLista valor={filtros.q} alBuscar={(q) => cambiar({ q })} etiqueta="Buscar usuarios" placeholder="Buscar por nombre, correo o teléfono" />
        </div>
        <SelectNativo className="w-36" aria-label="Estado" value={filtros.estado} onChange={(e) => cambiar({ estado: e.target.value })}>
          <option value="activos">Activos</option>
          <option value="inactivos">Inactivos</option>
          <option value="todos">Todos</option>
        </SelectNativo>
        <SelectNativo className="w-44" aria-label="Rol" value={filtros.rol} onChange={(e) => cambiar({ rol: e.target.value === '0' ? '' : e.target.value })}>
          <option value="0">Todos los roles</option>
          {roles.data?.items.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
        </SelectNativo>
      </div>

      {consulta.isError ? (
        <ErrorDeCarga titulo="No se pudieron cargar los usuarios" error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : datos === undefined ? (
        <CargandoLista texto="Cargando usuarios…" />
      ) : datos.items.length === 0 ? (
        <ListaVacia icono={Users} titulo="Ningún usuario coincide" descripcion="Prueba con otra búsqueda u otros filtros.">
          {filtrada && <Button variant="outline" onClick={() => setUrl({})}>Limpiar filtros</Button>}
        </ListaVacia>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  {COLUMNAS.map(({ titulo, orden }) => {
                    if (orden === undefined) return <TableHead key={titulo} className={cn(CLASE_TITULO, titulo === 'Acciones' && SOLO_ANCHA)}>{titulo}</TableHead>
                    const sentido = filtros.orden === orden && filtros.dir
                    const Icono = sentido === false ? ArrowUpDown : sentido === 'asc' ? ArrowUp : ArrowDown
                    return (
                      <TableHead key={titulo} aria-sort={ariaSort(sentido)} className={CLASE_TITULO}>
                        <button
                          type="button"
                          className="relative rounded-sm uppercase outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                          onClick={() => cambiar({ orden, dir: sentido === 'asc' ? 'desc' : 'asc' })}
                        >
                          {titulo}
                          <Icono aria-hidden="true" className="absolute top-1/2 left-full ml-1 size-3 -translate-y-1/2" />
                        </button>
                      </TableHead>
                    )
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.items.map((u) => {
                  const nombre = `${u.nombre} ${u.apellido}`
                  return (
                    <TableRow key={u.id} className="text-center whitespace-nowrap">
                      <TableCell className="max-w-48 py-1.5 sm:max-w-64">
                        <Link to={`/usuarios/${u.id}`} title={nombre} className="block truncate font-medium text-primary underline-offset-4 hover:underline">{nombre}</Link>
                      </TableCell>
                      <TableCell className="max-w-64 truncate py-1.5" title={u.correo}>{u.correo}</TableCell>
                      <TableCell className="py-1.5 whitespace-nowrap">{u.rol_nombre || '—'}</TableCell>
                      <TableCell className="py-1.5 whitespace-nowrap"><InsigniaEstado activo={u.activo} /></TableCell>
                      <TableCell className="py-1.5 whitespace-nowrap">{formatearFecha(u.creado_en)}</TableCell>
                      <TableCell className={cn('w-px py-1', SOLO_ANCHA)}>
                        <div className="flex justify-start"><AccionesDeUsuario usuario={u} compactas /></div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          <PaginacionLista
            sustantivo={{ singular: 'usuario', plural: 'usuarios' }}
            pagina={filtros.pagina}
            tamano={filtros.tamano}
            cantidadEnPagina={datos.items.length}
            total={datos.total}
            totalPaginas={totalDePaginas(datos.total, filtros.tamano)}
            puedeAnterior={filtros.pagina > 1}
            puedeSiguiente={filtros.pagina < totalDePaginas(datos.total, filtros.tamano)}
            alAnterior={() => cambiar({ page: String(filtros.pagina - 1) })}
            alSiguiente={() => cambiar({ page: String(filtros.pagina + 1) })}
            alCambiarTamano={(t) => cambiar({ page_size: String(t) })}
          />
        </>
      )}
    </section>
  )
}
