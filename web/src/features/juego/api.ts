import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/lib/api'

export interface Ganador {
  hoja: number
  tabla: number
  /** Cuántas bolas iban cuando se completó. */
  bola: number
}

/** Con qué se gana una jugada (modalidades.ts). */
export type Modalidad = 'llena' | 'quina' | 'cruz' | 'loco'
export type Sigue = 'quina' | 'llena'

export interface Partida {
  id: number
  numero: number
  modalidad: Modalidad
  /** Con qué se continúa el bingo loco si nadie tuvo los 5 primeros números; vacía en las demás. */
  sigue: Sigue | ''
  /** Las que se juegan a la vez, en orden. */
  tablas: number[]
  hoja_desde: number
  hoja_hasta: number
  /** En el orden en que se cantaron. */
  bolas: number[]
  abierta: boolean
  creada_en: string
  cerrada_en: string | null
  ganadores: Ganador[]
}

export interface EstadoDeJuego {
  evento: { id: number; titulo: string; subtitulo: string; color: string; tablas_por_hoja: number; figuras: string[]; archivado: boolean; terminado: boolean; sin_rotulo: boolean; hojas: number; primera_hoja: number; ultima_hoja: number }
  /** La última, abierta o cerrada. */
  partida: Partida | null
  anteriores: Partida[]
}

export interface Completos {
  total: number
  a_uno: number
  /** Los números que le quedan al cartón más cercano a ganar. */
  faltan: number
  /** Cuántos cartones están a esa distancia. */
  cercanos: number
  hojas: Ganador[]
}

export interface TablaComprobada {
  tabla: number
  numeros: number[]
  /** Los números que espera; en el bingo loco le sirve cualquiera de ellos. */
  faltan: number[]
  /** Cuántos le hacen falta. */
  quedan: number
  /** La bola que la completó; 0 si le falta algún número. */
  bola: number
  ganador: boolean
}

export interface Comprobacion {
  hoja: number
  codigo: string
  /** `false` si hay jugada y esta hoja no entra en ella. */
  en_juego: boolean
  tablas: TablaComprobada[]
}

export type Accion =
  | { accion: 'abrir'; modalidad: Modalidad; sigue: Sigue | ''; tablas: number[]; desde: number; hasta: number }
  | { accion: 'cantar'; partida: number; numero: number; cantadas: number }
  | { accion: 'anular'; partida: number; cantadas: number }
  | { accion: 'cerrar' | 'reabrir' | 'terminar' | 'continuar'; partida: number }
  | { accion: 'premiar'; partida: number; codigo: string; tabla: number }
  | { accion: 'premiar' | 'quitar-premio'; partida: number; hoja: number; tabla: number }

const base = (id: number) => `/api/eventos/${id}/juego`

/** El estado se vuelve a pedir solo: el tablero, el teléfono y la pantalla del público van a la par. */
export function useJuego(id: number | null, cadaMs = 2000) {
  return useQuery({
    queryKey: ['juego', id],
    queryFn: ({ signal }) => apiFetch<EstadoDeJuego>(base(id!), { signal }),
    enabled: id !== null,
    staleTime: 0,
    refetchInterval: cadaMs,
    refetchIntervalInBackground: true,
  })
}

export function useAccionDeJuego(id: number) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: ({ accion, ...cuerpo }: Accion) => apiFetch<EstadoDeJuego>(`${base(id)}/${accion}`, { method: 'POST', cuerpo }),
    // Una consulta que ya estaba en camino no debe pisar el resultado con un estado anterior.
    onMutate: () => cliente.cancelQueries({ queryKey: ['juego', id] }),
    onSuccess: (e) => cliente.setQueryData(['juego', id], e),
    onError: () => cliente.invalidateQueries({ queryKey: ['juego', id] }),
  })
}

const version = (p: Partida | null) => [p?.id, p?.bolas.length, p?.bolas.at(-1), p?.ganadores.length]

export function useCompletos(id: number, partida: Partida) {
  return useQuery({
    queryKey: ['juego-completos', id, ...version(partida)],
    queryFn: ({ signal }) => apiFetch<Completos>(`${base(id)}/completos`, { signal }),
    placeholderData: keepPreviousData,
  })
}

export function useComprobacion(id: number, codigo: string, partida: Partida | null) {
  return useQuery({
    queryKey: ['juego-hoja', id, codigo, ...version(partida)],
    queryFn: ({ signal }) => apiFetch<Comprobacion>(`${base(id)}/hoja/${codigo}`, { signal }),
    enabled: codigo !== '',
    retry: false,
    placeholderData: (previa) => (previa !== undefined && [previa.codigo, String(previa.hoja)].includes(codigo) ? previa : undefined),
  })
}
