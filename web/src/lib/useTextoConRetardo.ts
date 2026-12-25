import { createContext, useContext, useEffect, useState } from 'react'

/** Retardo, en milisegundos, entre la última tecla y la consulta al servidor (como el buscador de las listas). */
export const RETARDO_DE_SELECTORES_MS = 300

/**
 * El retardo que usan los selectores con búsqueda. Vale `RETARDO_DE_SELECTORES_MS` en la aplicación; las pruebas lo
 * acortan para no esperar tiempo real en cada búsqueda (y una prueba aparte comprueba el valor real).
 */
export const RetardoDeBusquedaContext = createContext<number>(RETARDO_DE_SELECTORES_MS)

/**
 * El `texto` que se escribe, pero solo cuando la persona deja de teclear el retardo del contexto: así un selector
 * con búsqueda en el servidor hace una consulta por palabra y no una por tecla.
 */
export function useTextoConRetardo(texto: string): string {
  const ms = useContext(RetardoDeBusquedaContext)
  const [valor, setValor] = useState(texto)
  useEffect(() => {
    const temporizador = setTimeout(() => setValor(texto), ms)
    return () => clearTimeout(temporizador)
  }, [texto, ms])
  return valor
}
