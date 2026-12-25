/** Cada rol con lo que permite. Solo lectura: los roles son código del servidor. */
import { ArrowLeft, Check } from 'lucide-react'
import { Link } from 'react-router'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { CLASE_VOLVER } from '@/components/piezasDeFicha'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { useRoles } from './hooks'

const PERMISOS: Readonly<Record<string, string>> = {
  'usuarios:gestionar': 'Crear y administrar usuarios',
  'eventos:ver': 'Ver los bingos y descargar sus hojas',
  'eventos:gestionar': 'Crear y editar bingos y generar hojas',
  'auditoria:ver': 'Ver los registros de cambios y de accesos',
}

export function RolesPage() {
  useTituloDeDocumento('Roles')
  const roles = useRoles()
  return (
    <section className="space-y-4">
      <header className="space-y-3">
        <Link to="/usuarios" className={CLASE_VOLVER}><ArrowLeft aria-hidden="true" className="size-4" />Volver a usuarios</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Roles</h1>
      </header>
      {roles.isError ? (
        <ErrorDeCarga titulo="No se pudieron cargar los roles" error={roles.error} alReintentar={() => void roles.refetch()} />
      ) : roles.data === undefined ? (
        <CargandoLista texto="Cargando roles…" filas={2} />
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {roles.data.items.map((r) => (
            <article key={r.id} className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
              <h2 className="font-semibold">{r.nombre}</h2>
              <ul className="space-y-1.5 text-sm">
                {r.permisos.map((p) => (
                  <li key={p} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ok" />{PERMISOS[p] ?? p}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
