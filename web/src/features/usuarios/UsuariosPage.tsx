/** Lista de usuarios. Búsqueda, filtros, orden y página viven en la URL. */
import { Plus, Users } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { BuscadorLista } from '@/components/BuscadorLista'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { InsigniaEstado } from '@/components/InsigniaEstado'
import { CargandoLista, ListaVacia } from '@/components/ListaEstados'
import { PaginacionLista } from '@/components/PaginacionLista'
import { TablaDeDatos, type Columna } from '@/components/TablaDeDatos'
import { Button } from '@/components/ui/button'
import { SelectNativo } from '@/components/ui/select-nativo'
import { formatearFecha } from '@/lib/formato'
import { enteroPositivo, leerBusqueda, leerDireccion, leerOrden, leerPagina, leerTamanoPagina, totalDePaginas } from '@/lib/listas'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { AccionesDeUsuario } from './AccionesDeUsuario'
import { ESTADOS, ORDENES, type FiltrosUsuarios } from './api'
import { useRoles, useUsuarios } from './hooks'
import type { Usuario } from './tipos'

const nombreDe = (u: Usuario) => `${u.nombre} ${u.apellido}`
const COLUMNAS: readonly Columna<Usuario>[] = [
  {
    id: 'nombre', titulo: 'Nombre', orden: 'nombre', completo: nombreDe, clase: 'max-w-48 sm:max-w-64',
    celda: (u) => <Link to={`/usuarios/${u.id}`} className="font-medium text-primary underline-offset-4 hover:underline">{nombreDe(u)}</Link>,
  },
  { id: 'correo', titulo: 'Correo', orden: 'correo', celda: (u) => u.correo, completo: (u) => u.correo },
  { id: 'rol', titulo: 'Rol', orden: 'rol', celda: (u) => u.rol_nombre || '—', completo: (u) => u.rol_nombre },
  { id: 'estado', titulo: 'Estado', celda: (u) => <InsigniaEstado activo={u.activo} /> },
  { id: 'creado', titulo: 'Creado', orden: 'creado_en', celda: (u) => formatearFecha(u.creado_en) },
  {
    // En el teléfono los iconos quedarían fuera de la vista: las acciones están en la ficha.
    id: 'acciones', titulo: 'Acciones', fija: true, clase: 'max-sm:hidden',
    celda: (u) => <div className="flex justify-center"><AccionesDeUsuario usuario={u} compactas /></div>,
  },
]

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
          <TablaDeDatos
            nombre="usuarios" columnas={COLUMNAS} filas={datos.items}
            orden={{ por: filtros.orden, dir: filtros.dir, alOrdenar: (orden, dir) => cambiar({ orden, dir }) }}
          />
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
