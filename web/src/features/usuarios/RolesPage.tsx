/** Los roles con lo que permiten: crear, editar y eliminar. El Administrador es fijo. */
import { useState } from 'react'
import { ArrowLeft, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { ConfirmarEliminarDialog } from '@/components/ConfirmarEliminarDialog'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { CLASE_VOLVER } from '@/components/piezasDeFicha'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { textoDePermiso } from '@/features/auth/permisos'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { eliminarRol } from './api'
import { useRefrescarRoles, useRoles } from './hooks'
import { RolFormulario } from './RolFormulario'
import type { Rol } from './tipos'

/** Con `nuevo` o con un id en la ruta, el formulario se abre encima de la lista. */
export function RolesPage({ nuevo = false }: { nuevo?: boolean }) {
  useTituloDeDocumento('Roles')
  const { rolId } = useParams()
  const roles = useRoles()
  const refrescar = useRefrescarRoles()
  const [aEliminar, setAEliminar] = useState<Rol | null>(null)
  const enEdicion = roles.data?.items.find((r) => String(r.id) === rolId && !r.fijo)
  return (
    <section className="space-y-4">
      <header className="space-y-3">
        <Link to="/usuarios" className={CLASE_VOLVER}><ArrowLeft aria-hidden="true" className="size-4" />Volver a usuarios</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Roles</h1>
          <Button asChild><Link to="/usuarios/roles/nuevo"><Plus aria-hidden="true" />Nuevo rol</Link></Button>
        </div>
      </header>
      {roles.isError ? (
        <ErrorDeCarga titulo="No se pudieron cargar los roles" error={roles.error} alReintentar={() => void roles.refetch()} />
      ) : roles.data === undefined ? (
        <CargandoLista texto="Cargando roles…" filas={2} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {roles.data.items.map((r) => (
            <article key={r.id} aria-label={r.nombre} className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 font-semibold break-words">{r.nombre}</h2>
                <Badge variant="secondary">{r.usuarios} {r.usuarios === 1 ? 'usuario' : 'usuarios'}</Badge>
              </div>
              <ul className="flex-1 space-y-1.5 text-sm">
                {r.permisos.map((p) => (
                  <li key={p} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ok" />{textoDePermiso(p)}</li>
                ))}
              </ul>
              {r.fijo ? (
                <p className="text-sm text-muted-foreground">Rol fijo: tiene acceso a todo y no se puede cambiar.</p>
              ) : (
                <div className="flex gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/usuarios/roles/${r.id}`} aria-label={`Editar: ${r.nombre}`}><Pencil aria-hidden="true" />Editar</Link>
                  </Button>
                  <Button variant="ghost" size="sm" aria-label={`Eliminar: ${r.nombre}`} className="text-destructive hover:text-destructive" onClick={() => setAEliminar(r)}>
                    <Trash2 aria-hidden="true" />Eliminar
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {nuevo && <RolFormulario rol={null} />}
      {enEdicion && <RolFormulario key={enEdicion.id} rol={enEdicion} />}
      {rolId !== undefined && roles.data !== undefined && !enEdicion && <Navigate to="/usuarios/roles" replace />}
      {aEliminar && (
        <ConfirmarEliminarDialog
          titulo={`¿Eliminar el rol «${aEliminar.nombre}»?`}
          eliminar={async () => {
            await eliminarRol(aEliminar.id)
            await refrescar()
          }}
          textoExito="Rol eliminado."
          alCerrar={() => setAEliminar(null)}
        />
      )}
    </section>
  )
}
