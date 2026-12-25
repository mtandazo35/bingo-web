import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { leerEvento, listarEventos, type FiltrosEventos } from './api'
import type { Evento } from './tipos'

const CLAVE = 'eventos'

export function useEventos(filtros: FiltrosEventos) {
  return useQuery({
    queryKey: [CLAVE, 'lista', filtros],
    queryFn: ({ signal }) => listarEventos(filtros, signal),
    placeholderData: keepPreviousData,
  })
}

export function useEvento(id: number | null) {
  return useQuery({
    queryKey: [CLAVE, 'uno', id],
    queryFn: ({ signal }) => leerEvento(id!, signal),
    enabled: id !== null,
  })
}

/** Mutación que devuelve el evento: lo deja al día en la caché y refresca las listas. */
export function useCambioDeEvento<V>(fn: (v: V) => Promise<Evento>) {
  const cliente = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (e) => {
      cliente.setQueryData([CLAVE, 'uno', e.id], e)
      return cliente.invalidateQueries({ queryKey: [CLAVE, 'lista'] })
    },
  })
}

export function useRefrescarEventos() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: [CLAVE, 'lista'] })
}
