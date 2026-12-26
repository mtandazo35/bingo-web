/**
 * Mantiene al día el aviso de versión nueva del menú. El servidor mira por su cuenta cada hora; aquí se le pide antes si lo
 * último que supo ya tiene tiempo. Sin nadie delante se deja de preguntar: alargaría la sesión de quien se fue.
 */
import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useComprobarVersion, useEstadoDelSistema } from './api'

/** Cada cuánto se vuelve a leer el estado con la pantalla a la vista. */
const RELEER_MS = 60_000
/** Tiempo sin tocar nada tras el que se deja de preguntar. */
const AUSENTE_MS = 10 * 60_000
/** Antigüedad de la última comprobación del servidor a partir de la que se le pide otra. */
const COMPROBAR_MS = 2 * 60_000
/** Lo que se espera su respuesta. */
const ESPERA_MS = 90_000
/** Compartida, porque el menú puede estar montado dos veces (fijo y de teléfono). */
const INTENTO = ['sistema', 'intento-de-comprobar'] as const

export function useAvisoDeVersion() {
  const cliente = useQueryClient()
  /** `comprobado_en` al pedirlo: cuando cambie, el servidor ya contestó. */
  const [esperando, setEsperando] = useState<string | null>(null)
  const { data, dataUpdatedAt, refetch } = useEstadoDelSistema(esperando !== null)
  const { mutate: comprobar } = useComprobarVersion()
  const comprobadoEn = data?.disponible?.comprobado_en
  const puede = data?.actualizador === true && data.en_curso === null

  if (esperando !== null && comprobadoEn !== undefined && comprobadoEn !== esperando) setEsperando(null)

  useEffect(() => {
    if (esperando === null) return
    const reloj = setTimeout(() => setEsperando(null), ESPERA_MS)
    return () => clearTimeout(reloj)
  }, [esperando])

  useEffect(() => {
    if (!puede || comprobadoEn === undefined) return
    const ahora = Date.now()
    if (ahora - Date.parse(comprobadoEn) < COMPROBAR_MS || ahora - (cliente.getQueryData<number>(INTENTO) ?? 0) < COMPROBAR_MS) return
    cliente.setQueryData(INTENTO, ahora)
    // Si falla no se molesta a nadie: en «Actualización» está el botón, que sí lo explica.
    comprobar(undefined, { onSuccess: () => setEsperando(comprobadoEn) })
  }, [puede, comprobadoEn, dataUpdatedAt, cliente, comprobar])

  const ultimoUso = useRef(0)
  useEffect(() => {
    ultimoUso.current = Date.now()
  }, [])
  useEffect(() => {
    const releer = () => {
      if (Date.now() - dataUpdatedAt >= RELEER_MS) void refetch({ cancelRefetch: false })
    }
    const alUsar = () => {
      ultimoUso.current = Date.now()
      releer()
    }
    // Más corto que RELEER_MS: también reintenta cuando una lectura falla y `dataUpdatedAt` no cambia.
    const reloj = setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - ultimoUso.current < AUSENTE_MS) releer()
    }, RELEER_MS / 4)
    window.addEventListener('pointerdown', alUsar)
    window.addEventListener('keydown', alUsar)
    return () => {
      clearInterval(reloj)
      window.removeEventListener('pointerdown', alUsar)
      window.removeEventListener('keydown', alUsar)
    }
  }, [dataUpdatedAt, refetch])

  return data?.hay_nueva === true
}
