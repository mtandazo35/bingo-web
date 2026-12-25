import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'
import type { Pagina } from '@/lib/listas'

/** Un evento de `GET /api/auditoria`. */
export interface Cambio {
  id: number
  actor_id: number | null
  /** Vacío si lo hizo el sistema o la cuenta ya no existe. */
  actor_nombre: string
  accion: string
  objetivo_tipo: string
  objetivo_id: number | null
  objetivo_nombre: string
  objetivo_existe: boolean
  detalle: unknown
  ip: string
  creado_en: string
}

/** Una fila de `GET /api/accesos`. */
export interface Acceso {
  id: number
  correo: string
  usuario_id: number | null
  nombre: string
  resultado: string
  motivo: string
  ip: string
  user_agent: string
  creado_en: string
}

/** Una página de registros. Siempre se vuelve a pedir al abrir la pantalla: un registro viejo engaña. */
export function useRegistros<T>(recurso: 'auditoria' | 'accesos', consulta: string) {
  return useQuery({
    queryKey: ['registros', recurso, consulta],
    queryFn: ({ signal }) => apiFetch<Pagina<T>>(`/api/${recurso}?${consulta}`, { signal }),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: 'always',
  })
}
