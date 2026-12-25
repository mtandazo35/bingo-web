import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { leerHistorial, leerPerfil, leerUsuario, listarRoles, listarUsuarios, type FiltrosUsuarios } from './api'

const CLAVE = 'usuarios'

export function useUsuarios(filtros: FiltrosUsuarios) {
  return useQuery({
    queryKey: [CLAVE, 'lista', filtros],
    queryFn: ({ signal }) => listarUsuarios(filtros, signal),
    placeholderData: keepPreviousData,
  })
}

export function useUsuario(id: number | null) {
  return useQuery({
    queryKey: [CLAVE, 'uno', id],
    queryFn: ({ signal }) => leerUsuario(id!, signal),
    enabled: id !== null,
  })
}

export function useHistorial(id: number, pagina: number, tamano: number) {
  return useQuery({
    queryKey: [CLAVE, 'historial', id, pagina, tamano],
    queryFn: ({ signal }) => leerHistorial(id, pagina, tamano, signal),
    placeholderData: keepPreviousData,
  })
}

/** Los roles son código del servidor: no cambian mientras la aplicación está abierta. */
export function useRoles() {
  return useQuery({ queryKey: ['roles'], queryFn: ({ signal }) => listarRoles(signal), staleTime: Infinity })
}

export function usePerfil() {
  return useQuery({ queryKey: [CLAVE, 'perfil'], queryFn: ({ signal }) => leerPerfil(signal) })
}

/** Vuelve a pedir todo lo de usuarios: listas, fichas, historial y perfil. */
export function useRefrescarUsuarios() {
  const cliente = useQueryClient()
  return () => cliente.invalidateQueries({ queryKey: [CLAVE] })
}
