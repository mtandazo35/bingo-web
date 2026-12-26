/**
 * Mantiene al día el aviso de versión nueva del menú. El servidor mira por su cuenta cada hora; aquí se le pide antes si lo
 * último que supo ya tiene tiempo. Solo se pregunta cuando la persona hace algo: preguntar solo alargaría la sesión de quien se fue.
 */
import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useComprobarVersion, useEstadoDelSistema } from './api'

/** Cada cuánto, como mucho, se vuelve a leer el estado con la persona usando el sistema. */
const RELEER_MS = 2 * 60_000
/** Antigüedad de la última comprobación del servidor a partir de la que se le pide otra. */
const COMPROBAR_MS = 10 * 60_000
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

  useEffect(() => {
    const alUsar = () => {
      if (Date.now() - dataUpdatedAt > RELEER_MS) void refetch({ cancelRefetch: false })
    }
    window.addEventListener('pointerdown', alUsar)
    window.addEventListener('keydown', alUsar)
    return () => {
      window.removeEventListener('pointerdown', alUsar)
      window.removeEventListener('keydown', alUsar)
    }
  }, [dataUpdatedAt, refetch])

  return data?.hay_nueva === true
}
