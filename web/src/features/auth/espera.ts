/**
 * Ayudas para el bloqueo por fuerza bruta (429 `demasiados_intentos`, contrato §2 y §4).
 * El servidor indica cuánto esperar en `extra.reintentar_en_segundos`.
 */

/**
 * Tope de la espera que respeta la interfaz: 1 hora.
 *
 * El bloqueo del contrato dura como mucho lo que queda de una ventana de 15 minutos,
 * así que 1 h ya es muy generosa. Sin tope, un valor absurdo (un error del servidor, un
 * proxy que manipula la respuesta) dejaría el botón bloqueado años (`1e9` s son 31 años)
 * o mostraría «1.67e+306 minutos» (`1e308`). Con el tope, la persona reintenta como
 * mucho en una hora y el servidor, si sigue bloqueando, vuelve a responder 429.
 */
export const ESPERA_MAXIMA_SEGUNDOS = 3600

/**
 * Segundos de espera que indica el servidor, redondeados hacia arriba y limitados a
 * `ESPERA_MAXIMA_SEGUNDOS`. `null` si el dato falta o no es un número positivo y finito
 * (no se inventa una espera).
 */
export function segundosDeEspera(extra: Record<string, unknown> | undefined): number | null {
  const valor = extra?.reintentar_en_segundos
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) return null
  return Math.min(Math.ceil(valor), ESPERA_MAXIMA_SEGUNDOS)
}

function plural(cantidad: number, singular: string, pluralTexto: string): string {
  return `${cantidad} ${cantidad === 1 ? singular : pluralTexto}`
}

/** Tiempo legible para una frase: `45 segundos`, `1 minuto`, `2 minutos y 5 segundos`, `1 hora`. */
export function formatearEspera(segundos: number): string {
  const total = Math.max(0, Math.ceil(segundos))
  if (total < 60) return plural(total, 'segundo', 'segundos')
  if (total >= 3600) {
    const horas = Math.floor(total / 3600)
    const minutos = Math.floor((total % 3600) / 60)
    const textoHoras = plural(horas, 'hora', 'horas')
    return minutos === 0 ? textoHoras : `${textoHoras} y ${plural(minutos, 'minuto', 'minutos')}`
  }
  const minutos = Math.floor(total / 60)
  const resto = total % 60
  const textoMinutos = plural(minutos, 'minuto', 'minutos')
  return resto === 0 ? textoMinutos : `${textoMinutos} y ${plural(resto, 'segundo', 'segundos')}`
}

/** Cuenta atrás corta para un botón: `0:07`, `1:05`, `15:00`, `60:00`. */
export function formatearCuentaAtras(segundos: number): string {
  const total = Math.max(0, Math.ceil(segundos))
  const minutos = Math.floor(total / 60)
  const resto = String(total % 60).padStart(2, '0')
  return `${minutos}:${resto}`
}
