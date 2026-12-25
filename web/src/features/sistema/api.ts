import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'
import type { Pagina } from '@/lib/listas'

export interface Instalada {
  /** Etiqueta publicada, o «desarrollo». */
  version: string
  commit: string
  fecha: string
}

export interface Disponible {
  /** Vacía si todavía no hay ninguna publicada. */
  version: string
  commit: string
  fecha: string
  notas: string
  comprobado_en: string
  error: string
}

export interface Paso {
  nombre: string
  estado: 'pendiente' | 'en_curso' | 'hecho' | 'fallido'
}

export interface Actualizacion {
  id: number
  version_desde: string
  version_hasta: string
  pedido_por: number | null
  pedido_por_nombre: string
  origen: 'panel' | 'comando'
  inicio: string
  fin: string | null
  /** Vacío mientras corre. */
  resultado: string
  paso_fallido: string
  mensaje: string
  respaldo: string
}

export interface EstadoDelSistema {
  instalada: Instalada
  disponible: Disponible | null
  hay_nueva: boolean
  /** `false` si el servidor no tiene el servicio que actualiza. */
  actualizador: boolean
  en_curso: { desde: string; hasta: string; inicio: string; pasos: Paso[] } | null
  ultima: Actualizacion | null
}

const RUTA = '/api/sistema/actualizacion'
const CLAVE = ['sistema', 'actualizacion'] as const

export function useVersion() {
  return useQuery({
    queryKey: ['sistema', 'version'],
    queryFn: ({ signal }) => apiFetch<Instalada>('/api/sistema/version', { signal }),
    staleTime: 60 * 60_000,
    retry: false,
  })
}

/**
 * Estado de las actualizaciones. Con una en curso, o esperando a que el servidor mire si hay otra, se pregunta cada 2
 * segundos; si no, solo al abrir la aplicación o volver a ella: preguntar solo alargaría la sesión de quien se fue. Mientras el sistema se reinicia las peticiones fallan:
 * se conserva lo último que se supo y se sigue preguntando.
 */
export function useEstadoDelSistema(deprisa = false) {
  return useQuery({
    queryKey: CLAVE,
    queryFn: ({ signal }) => apiFetch<EstadoDelSistema>(RUTA, { signal }),
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (deprisa || (q.state.data?.en_curso ?? null) !== null ? 2000 : false),
  })
}

export function useHistorialDelSistema(consulta: string, ultima: number | undefined) {
  return useQuery({
    // Al terminar una actualización cambia `ultima` y la lista se vuelve a pedir.
    queryKey: ['sistema', 'historial', consulta, ultima],
    queryFn: ({ signal }) => apiFetch<Pagina<Actualizacion>>(`${RUTA}/historial?${consulta}`, { signal }),
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
}

export function useComprobarVersion() {
  return useMutation({ mutationFn: () => apiFetch(`${RUTA}/comprobar`, { method: 'POST' }) })
}

export function useActualizar() {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: (version: string) => apiFetch(RUTA, { method: 'POST', cuerpo: { version } }),
    onSettled: () => cliente.invalidateQueries({ queryKey: CLAVE }),
  })
}
