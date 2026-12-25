/** Ficha de un usuario: datos, acciones e historial. La edición se abre encima en un modal. */
import type { ReactNode } from 'react'
import { useParams } from 'react-router'
import { EncabezadoDeFicha } from '@/components/EncabezadoDeFicha'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { InsigniaEstado } from '@/components/InsigniaEstado'
import { CargandoLista } from '@/components/ListaEstados'
import { RecursoNoEncontrado } from '@/components/RecursoNoEncontrado'
import { ApiError } from '@/lib/api'
import { formatearFecha, leerIdDeRuta } from '@/lib/formato'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { AccionesDeUsuario } from './AccionesDeUsuario'
import { Historial } from './Historial'
import { useUsuario } from './hooks'
import { UsuarioFormulario } from './UsuarioFormulario'

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  )
}

export function UsuarioPage({ editando = false }: { editando?: boolean }) {
  const id = leerIdDeRuta(useParams().id)
  const consulta = useUsuario(id)
  const u = consulta.data
  const nombre = u === undefined ? 'Usuario' : `${u.nombre} ${u.apellido}`
  useTituloDeDocumento(nombre)
  if (id === null || (consulta.error instanceof ApiError && consulta.error.status === 404)) {
    return <RecursoNoEncontrado titulo="Usuario no encontrado" descripcion="Revisa el enlace o búscalo en la lista." volverA="/usuarios" textoVolver="Volver a usuarios" />
  }
  if (consulta.isError) {
    return <ErrorDeCarga titulo="No se pudo cargar el usuario" error={consulta.error} alReintentar={() => void consulta.refetch()} />
  }
  if (u === undefined) return <CargandoLista texto="Cargando usuario…" />
  return (
    <div className="space-y-5">
      <EncabezadoDeFicha
        volver={{ a: '/usuarios', texto: 'Volver a usuarios' }}
        titulo={nombre}
        nombreParaIniciales={nombre}
        insignias={<><InsigniaEstado activo={u.activo} /><span className="text-sm text-muted-foreground">{u.rol_nombre}</span></>}
        acciones={<AccionesDeUsuario usuario={u} />}
      />
      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="mb-4 font-semibold">Datos</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Dato etiqueta="Correo">{u.correo}</Dato>
          <Dato etiqueta="Teléfono">{u.telefono || '—'}</Dato>
          <Dato etiqueta="Dirección">{u.direccion || '—'}</Dato>
          <Dato etiqueta="Creado">{formatearFecha(u.creado_en)}</Dato>
        </dl>
      </section>
      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="mb-2 font-semibold">Historial</h2>
        <Historial key={u.id} usuarioId={u.id} />
      </section>
      {editando && <UsuarioFormulario key={u.id} usuario={u} />}
    </div>
  )
}
