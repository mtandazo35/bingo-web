/**
 * Proveedor de sesión (implementa `AuthContextValue` de `contract.ts`).
 *
 * Comportamiento (`docs/modulos/usuarios.md` sección 4, `lib/api.ts`):
 *  - Al montar pide `GET /api/auth/me`: 200 → `autenticado`; 401 → `anonimo`.
 *  - DECISIÓN: si esa primera comprobación falla por red, por un 5xx o por una respuesta inválida, el estado pasa
 *    igualmente a `anonimo` (no se queda en `cargando` para siempre). No se distingue de «sin sesión»: se muestra
 *    la pantalla de acceso y, al intentar entrar, `LoginPage` enseña el aviso de conexión que corresponda.
 *  - `login` relanza los `ApiError` para que `LoginPage` los muestre; la clave solo viaja en el cuerpo de esa
 *    petición: no se guarda en estado, almacenamiento, URL ni registros.
 *  - `logout` NUNCA rechaza: pase lo que pase en la red termina en `anonimo`, con `usuario = null` y la caché de
 *    TanStack Query vacía. Además marca el cierre como voluntario para que `RequireAuth` no guarde la ruta de
 *    origen (`cierreVoluntario.ts`); un 401 a mitad de sesión sí la conserva.
 *  - `refrescar` NUNCA rechaza: ante un fallo de red o un 5xx conserva la sesión que ya había (no expulsa a nadie
 *    por un corte momentáneo); ante un 401 pasa a `anonimo`. Si `me` devuelve OTRA identidad (`usuario.id`
 *    distinto), cancela las consultas en vuelo y vacía la caché: nada de la persona anterior sobrevive.
 *  - Un 401 `no_autenticado` a mitad de sesión (cualquier petición) pasa a `anonimo` y vacía la caché. El
 *    manejador solo actúa si había sesión, así que el 401 de la comprobación inicial o el de un login fallido no
 *    provocan nada.
 *  - Las respuestas viejas se descartan (`generacion` + `AbortController`): evita carreras con StrictMode, con un
 *    `login`/`logout` hecho mientras se cargaba, etc.
 */
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ApiError, apiFetch, setManejadorNoAutenticado } from '@/lib/api'
import { marcarCierreVoluntario, olvidarCierreVoluntario } from './cierreVoluntario'
import { AuthContext, type AuthContextValue, type EstadoAuth, type Me } from './contract'
import { usuarioDeRespuesta } from './respuestas'

interface Sesion {
  estado: EstadoAuth
  usuario: Me | null
}

const INICIAL: Sesion = { estado: 'cargando', usuario: null }
const ANONIMA: Sesion = { estado: 'anonimo', usuario: null }

/** Una petición cancelada con `AbortController` (`apiFetch` la relanza sin envolver). */
function esCancelacion(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [sesion, setSesion] = useState<Sesion>(INICIAL)

  // Espejo de `sesion` para los manejadores asíncronos (que no ven el valor de la última renderización). Solo se
  // lee y escribe fuera del render.
  const sesionActual = useRef<Sesion>(INICIAL)
  // Se incrementa cada vez que algo decide el estado (carga, login, logout, 401): el resultado de una operación
  // más antigua se descarta.
  const generacion = useRef(0)
  const cargaEnCurso = useRef<AbortController | null>(null)

  const aplicar = useCallback((nueva: Sesion) => {
    sesionActual.current = nueva
    setSesion(nueva)
  }, [])

  const invalidarCargas = useCallback(() => {
    generacion.current += 1
    cargaEnCurso.current?.abort()
    cargaEnCurso.current = null
  }, [])

  /** Estado anónimo y sin rastro de datos de la sesión anterior. */
  const pasarAAnonimo = useCallback(() => {
    invalidarCargas()
    aplicar(ANONIMA)
    queryClient.clear()
  }, [aplicar, invalidarCargas, queryClient])

  /** `GET /api/auth/me`. Es la comprobación inicial y también `refrescar`. */
  const cargar = useCallback((): Promise<void> => {
    cargaEnCurso.current?.abort()
    const control = new AbortController()
    cargaEnCurso.current = control
    generacion.current += 1
    const mia = generacion.current

    return apiFetch<unknown>('/api/auth/me', { signal: control.signal })
      .then(usuarioDeRespuesta)
      .then(
        (usuario) => {
          if (mia !== generacion.current) return
          const anterior = sesionActual.current
          if (anterior.estado === 'autenticado' && anterior.usuario?.id !== usuario.id) {
            // `me` devuelve OTRA persona (la cookie cambió, p. ej. por un inicio de sesión en otra pestaña): nada
            // de la anterior puede quedar en la caché, ni siquiera consultas que aún estén en vuelo.
            void queryClient.cancelQueries()
            queryClient.clear()
          }
          olvidarCierreVoluntario()
          aplicar({ estado: 'autenticado', usuario })
        },
        (error: unknown) => {
          // Cancelada o superada por otra operación más reciente: no decide nada.
          if (mia !== generacion.current || esCancelacion(error)) return
          if (error instanceof ApiError && error.status === 401) {
            // Con sesión previa hay que descartar sus datos; en la comprobación inicial (`cargando`) no hay nada
            // que vaciar y la caché ni se toca.
            if (sesionActual.current.estado === 'autenticado') pasarAAnonimo()
            else aplicar(ANONIMA)
          } else if (sesionActual.current.estado === 'cargando') {
            // Red caída, 5xx o respuesta inválida en la comprobación inicial: no colgarse.
            aplicar(ANONIMA)
          }
          // Si ya había sesión, un fallo transitorio no la tira (ver cabecera).
        },
      )
  }, [aplicar, pasarAAnonimo, queryClient])

  const login = useCallback(
    async (correo: string, clave: string): Promise<void> => {
      const datos = await apiFetch<unknown>('/api/auth/login', {
        method: 'POST',
        cuerpo: { correo, clave },
      })
      const usuario = usuarioDeRespuesta(datos)
      // Sesión nueva: nada de la anterior (caché incluida) debe verse en ella.
      invalidarCargas()
      queryClient.clear()
      olvidarCierreVoluntario()
      aplicar({ estado: 'autenticado', usuario })
    },
    [aplicar, invalidarCargas, queryClient],
  )

  const logout = useCallback(async (): Promise<void> => {
    // Cierre voluntario: `RequireAuth` no guardará la ruta de origen (`cierreVoluntario.ts`).
    if (sesionActual.current.estado === 'autenticado') marcarCierreVoluntario()
    invalidarCargas()
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' })
    } catch (error) {
      // Sin red o con un 5xx la sesión del servidor puede seguir viva hasta que caduque. Esta pestaña deja de
      // mostrar datos igual, pero hay que decirlo: en un equipo compartido, recargar volvería a entrar.
      if (!(error instanceof ApiError && error.status === 401)) {
        toast.error('No se pudo cerrar la sesión en el servidor. Vuelve a entrar y sal otra vez antes de dejar este equipo.', { duration: Infinity })
      }
    } finally {
      pasarAAnonimo()
    }
  }, [invalidarCargas, pasarAAnonimo])

  // 401 `no_autenticado` en cualquier petición: la sesión caducó o se revocó.
  useEffect(() => {
    setManejadorNoAutenticado(() => {
      if (sesionActual.current.estado === 'autenticado') pasarAAnonimo()
    })
    return () => {
      setManejadorNoAutenticado(null)
      olvidarCierreVoluntario()
    }
  }, [pasarAAnonimo])

  // Comprobación inicial. La limpieza cancela la petición (StrictMode monta dos veces).
  useEffect(() => {
    void cargar()
    return invalidarCargas
  }, [cargar, invalidarCargas])

  // Al volver a esta pestaña se comprueba quién ha entrado: en otra pudo salir o cambiar la persona.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible' && sesionActual.current.estado === 'autenticado') void cargar()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [cargar])

  const valor = useMemo<AuthContextValue>(
    () => ({
      estado: sesion.estado,
      usuario: sesion.usuario,
      login,
      logout,
      refrescar: cargar,
    }),
    [sesion.estado, sesion.usuario, login, logout, cargar],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
