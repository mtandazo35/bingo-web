/**
 * Tema de la interfaz (claro, oscuro o el del sistema operativo).
 *
 * La elección se recuerda en el navegador (`localStorage`) como una comodidad de la
 * persona: nada de esto viaja al servidor. El tema oscuro es la clase `dark` en
 * `<html>` (los tokens `.dark` de `index.css`). El script en línea de `index.html`
 * aplica lo mismo ANTES de pintar, para que no haya un destello claro; mantén ambas
 * lógicas iguales (misma clave y mismas reglas).
 */
import { useSyncExternalStore } from 'react'

export type Tema = 'claro' | 'oscuro' | 'sistema'
export type TemaResuelto = 'claro' | 'oscuro'

/** Clave de `localStorage`. Debe coincidir con la de `index.html`. */
export const CLAVE_TEMA = 'bingo_web_tema'

const CONSULTA_OSCURO = '(prefers-color-scheme: dark)'

function esTema(valor: unknown): valor is Tema {
  return valor === 'claro' || valor === 'oscuro' || valor === 'sistema'
}

/** Lee la elección guardada; cualquier otra cosa (o un almacenamiento bloqueado) es «sistema». */
export function leerTema(): Tema {
  try {
    const guardado = window.localStorage.getItem(CLAVE_TEMA)
    return esTema(guardado) ? guardado : 'sistema'
  } catch {
    return 'sistema'
  }
}

/** Guarda la elección. Si el navegador bloquea el almacenamiento, simplemente no se recuerda. */
export function guardarTema(tema: Tema): void {
  try {
    window.localStorage.setItem(CLAVE_TEMA, tema)
  } catch {
    // Modo privado o datos bloqueados: el tema sigue aplicándose en esta pestaña.
  }
}

/** ¿El sistema operativo pide el tema oscuro? Sin `matchMedia` (p. ej. pruebas) es «no». */
export function sistemaEsOscuro(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(CONSULTA_OSCURO).matches
}

export function resolverTema(tema: Tema): TemaResuelto {
  if (tema === 'sistema') return sistemaEsOscuro() ? 'oscuro' : 'claro'
  return tema
}

/** Pone o quita la clase `dark` en `<html>` según el tema. */
export function aplicarTema(tema: Tema): void {
  document.documentElement.classList.toggle('dark', resolverTema(tema) === 'oscuro')
}

// --- Estado compartido (lo leen los componentes con `useTema`) -------------------------

interface EstadoTema {
  tema: Tema
  resuelto: TemaResuelto
}

function calcular(tema: Tema): EstadoTema {
  return { tema, resuelto: resolverTema(tema) }
}

let estado: EstadoTema = calcular(leerTema())
const oyentes = new Set<() => void>()

/** Sustituye el estado solo si cambió algo (la referencia estable evita re-renderizados). */
function actualizar(tema: Tema): void {
  const nuevo = calcular(tema)
  if (nuevo.tema === estado.tema && nuevo.resuelto === estado.resuelto) return
  estado = nuevo
  oyentes.forEach((avisar) => avisar())
}

/** Cambia el tema: lo guarda, lo aplica y avisa a quien lo esté mostrando. */
export function establecerTema(tema: Tema): void {
  guardarTema(tema)
  aplicarTema(tema)
  actualizar(tema)
}

let iniciado = false

/**
 * Aplica el tema guardado y vigila los cambios externos: que el sistema operativo
 * cambie de claro a oscuro (si se eligió «sistema») o que se cambie el tema en otra
 * pestaña. Se llama una sola vez al arrancar.
 */
export function iniciarTema(): void {
  if (iniciado) return
  iniciado = true
  actualizar(leerTema())
  aplicarTema(estado.tema)

  if (typeof window.matchMedia === 'function') {
    window.matchMedia(CONSULTA_OSCURO).addEventListener('change', () => {
      if (estado.tema !== 'sistema') return
      aplicarTema('sistema')
      // La elección no cambió pero sí lo que significa: se fuerza el aviso.
      estado = calcular('sistema')
      oyentes.forEach((avisar) => avisar())
    })
  }

  window.addEventListener('storage', (evento) => {
    if (evento.key !== CLAVE_TEMA) return
    const tema = leerTema()
    aplicarTema(tema)
    actualizar(tema)
  })
}

function suscribir(avisar: () => void): () => void {
  oyentes.add(avisar)
  return () => {
    oyentes.delete(avisar)
  }
}

/** Tema elegido, tema efectivo (claro u oscuro) y la función para cambiarlo. */
export function useTema(): EstadoTema & { cambiar: (tema: Tema) => void } {
  const actual = useSyncExternalStore(
    suscribir,
    () => estado,
    () => estado,
  )
  return { ...actual, cambiar: establecerTema }
}
