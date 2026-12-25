/**
 * Cuenta atrás en segundos para el bloqueo por demasiados intentos.
 *
 * Se calcula contra el reloj (no restando 1 por tic), así que un navegador que frena los temporizadores de una
 * pestaña en segundo plano no alarga la espera: al volver, el siguiente tic ya refleja el tiempo real.
 *
 * Devuelve `restante` (0 cuando no hay cuenta atrás), `total` (la duración con la que se inició, para pintar un
 * progreso) e `iniciar(segundos)`. `alTerminar` se invoca una vez, cuando la cuenta llega a cero.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

/** Cada cuánto se recalcula lo que falta, en milisegundos. */
const PERIODO_MS = 1000

export function useCuentaAtras(alTerminar: () => void) {
  const [limite, setLimite] = useState<number | null>(null)
  const [restante, setRestante] = useState(0)
  const [total, setTotal] = useState(0)

  const alTerminarActual = useRef(alTerminar)
  useEffect(() => {
    alTerminarActual.current = alTerminar
  }, [alTerminar])

  const iniciar = useCallback((segundos: number) => {
    const entero = Math.ceil(segundos)
    setLimite(Date.now() + segundos * 1000)
    setRestante(entero)
    setTotal(entero)
  }, [])

  useEffect(() => {
    if (limite === null) return
    const temporizador = setInterval(() => {
      const falta = Math.ceil((limite - Date.now()) / 1000)
      if (falta > 0) {
        setRestante(falta)
        return
      }
      clearInterval(temporizador)
      setRestante(0)
      setLimite(null)
      alTerminarActual.current()
    }, PERIODO_MS)
    return () => clearInterval(temporizador)
  }, [limite])

  return { restante, total, iniciar }
}
