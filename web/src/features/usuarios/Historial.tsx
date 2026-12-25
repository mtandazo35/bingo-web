/** Cambios registrados de un usuario: qué, quién, cuándo y desde dónde. Solo lectura. */
import { useState } from 'react'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { PaginacionLista } from '@/components/PaginacionLista'
import { formatearFecha } from '@/lib/formato'
import { totalDePaginas } from '@/lib/listas'
import { ACCIONES, lineasDeDetalle } from '@/features/registros/textos'
import { useHistorial } from './hooks'

export function Historial({ usuarioId }: { usuarioId: number }) {
  const [pagina, setPagina] = useState(1)
  const [tamano, setTamano] = useState(10)
  const consulta = useHistorial(usuarioId, pagina, tamano)
  const datos = consulta.data
  if (consulta.isError) {
    return <ErrorDeCarga titulo="No se pudo cargar el historial" error={consulta.error} alReintentar={() => void consulta.refetch()} />
  }
  if (datos === undefined) return <CargandoLista texto="Cargando historial…" filas={3} />
  if (datos.total === 0) return <p className="text-sm text-muted-foreground">Sin cambios registrados.</p>
  const paginas = totalDePaginas(datos.total, tamano)
  return (
    <div className="space-y-4">
      <ul className="divide-y">
        {datos.items.map((c) => (
          <li key={c.id} className="py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium">{ACCIONES[c.accion] ?? c.accion}</span>
              <span className="text-xs text-muted-foreground">
                {formatearFecha(c.creado_en)} · {c.actor_nombre || 'Sistema'}{c.ip !== '' && ` · ${c.ip}`}
              </span>
            </div>
            {lineasDeDetalle(c.detalle).map((l) => (
              <p key={l.campo} className="break-words text-muted-foreground">
                {l.campo}: {l.antes !== undefined && `${l.antes} → `}<span className="text-foreground">{l.despues}</span>
              </p>
            ))}
          </li>
        ))}
      </ul>
      {datos.total > 10 && (
        <PaginacionLista
          sustantivo={{ singular: 'cambio', plural: 'cambios' }}
          pagina={pagina}
          tamano={tamano}
          cantidadEnPagina={datos.items.length}
          total={datos.total}
          totalPaginas={paginas}
          puedeAnterior={pagina > 1}
          puedeSiguiente={pagina < paginas}
          alAnterior={() => setPagina(pagina - 1)}
          alSiguiente={() => setPagina(pagina + 1)}
          alCambiarTamano={(t) => {
            setTamano(t)
            setPagina(1)
          }}
        />
      )}
    </div>
  )
}
