/** Lo que se puede editar de un evento (JSON de `POST/PUT /api/eventos`). */
export interface DatosEvento {
  titulo: string
  subtitulo: string
  organizador: string
  lugar: string
  /** `AAAA-MM-DD` o vacío. */
  fecha: string
  /** `HH:MM` o vacío. */
  hora: string
  valor: string
  nota: string
  /** Texto de la casilla central. */
  centro: string
  premios: string[]
  /** `#rrggbb`. */
  color: string
  tablas_por_hoja: number
  /** Una máscara de 25 caracteres 0/1, por filas, por cada tabla. */
  figuras: string[]
  numero_inicial: number
}

export interface Evento extends DatosEvento {
  id: number
  archivado: boolean
  tiene_logo: boolean
  hojas: number
  ultimo_numero: number
  creado_en: string
  actualizado_en: string
}

export interface Hoja {
  numero: number
  codigo: string
  cartones: number[][]
}

export interface PaginaEventos {
  items: Evento[]
  page: number
  page_size: number
  total: number
}
