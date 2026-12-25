import { apiDescargarArchivo, apiFetch } from '@/lib/api'
import type { DatosEvento, Evento, Hoja, ImagenDeHoja, PaginaEventos, Revision } from './tipos'

const BASE = '/api/eventos'

export interface FiltrosEventos {
  q: string
  archivados: boolean
  pagina: number
  tamano: number
}

export function listarEventos(f: FiltrosEventos, signal?: AbortSignal) {
  const p = new URLSearchParams({ page: String(f.pagina), page_size: String(f.tamano) })
  if (f.q !== '') p.set('q', f.q)
  if (f.archivados) p.set('archivados', '1')
  return apiFetch<PaginaEventos>(`${BASE}?${p}`, { signal })
}
export const leerEvento = (id: number, signal?: AbortSignal) => apiFetch<Evento>(`${BASE}/${id}`, { signal })
export const crearEvento = (cuerpo: DatosEvento) => apiFetch<Evento>(BASE, { method: 'POST', cuerpo })
export const editarEvento = (id: number, cuerpo: DatosEvento) =>
  apiFetch<Evento>(`${BASE}/${id}`, { method: 'PUT', cuerpo })
export const eliminarEvento = (id: number) => apiFetch<void>(`${BASE}/${id}`, { method: 'DELETE' })
export const accionEvento = (id: number, accion: 'duplicar' | 'archivar' | 'restaurar') =>
  apiFetch<Evento>(`${BASE}/${id}/${accion}`, { method: 'POST' })
export const generarHojas = (id: number, cantidad: number) =>
  apiFetch<Evento>(`${BASE}/${id}/hojas`, { method: 'POST', cuerpo: { cantidad } })
export const leerHoja = (id: number, numero: number) => apiFetch<Hoja>(`${BASE}/${id}/hojas/${numero}`)
export const quitarLogo = (id: number) => apiFetch<Evento>(`${BASE}/${id}/logo`, { method: 'DELETE' })

/** Descarga un PDF y lo entrega al navegador como archivo. */
async function guardar(ruta: string, porDefecto: string) {
  const { blob, nombre } = await apiDescargarArchivo(ruta)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre ?? porDefecto
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
export const descargarHojas = (id: number, desde: number, hasta: number) =>
  guardar(`${BASE}/${id}/pdf?desde=${desde}&hasta=${hasta}`, 'hojas.pdf')
export const descargarMuestra = (id: number) => guardar(`${BASE}/${id}/muestra`, 'muestra.pdf')
/** Vuelve a comparar entre sí todas las tablas generadas. */
export const revisarTablas = (id: number) => apiFetch<Revision>(`${BASE}/${id}/revision`)
/** De dónde sale una imagen: del servidor si está guardada; si es nueva, de la propia página. */
export const urlDeImagen = (evento: number | undefined, x: ImagenDeHoja) =>
  x.imagen === undefined ? `${BASE}/${evento}/imagenes/${x.id}` : `data:image/png;base64,${x.imagen}`
