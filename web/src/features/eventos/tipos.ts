export type Tamano = 'chico' | 'normal' | 'grande'
export type Lado = 'izquierda' | 'centro' | 'derecha'
/** `completo` ocupa todo el ancho; `tabla` va encima de las letras BINGO. */
export type Lugar = Lado | 'completo' | 'tabla'

export interface ImagenDeHoja {
  /** El de una imagen ya guardada. */
  id?: number
  /** Una nueva, en base64. */
  imagen?: string
  lugar: Lugar
  /** Solo con `lugar: 'tabla'`: 0 = en todas. */
  tabla: number
  tamano: Tamano
}

/** Aspecto de la parte de arriba de la hoja. Un color vacío es el automático. */
export interface Encabezado {
  /** `false` no imprime título, subtítulo ni organizador (van dentro de una imagen). */
  textos: boolean
  alineacion: Lado
  fondo: string
  /** Lo que va delante del organizador. */
  etiqueta: string
  titulo_tamano: Tamano
  titulo_color: string
  subtitulo_tamano: Tamano
  subtitulo_color: string
  organizador_tamano: Tamano
  organizador_color: string
  /** `true` no imprime el código QR de cada hoja. */
  sin_qr: boolean
  /** La hoja entera es una sola tabla: sin «Tabla 1»… encima de cada una y con el número una vez, arriba. */
  sin_rotulo: boolean
}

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
  /** Los mismos números en todas las tablas de la hoja, para varias jugadas. */
  numeros_iguales: boolean
  encabezado: Encabezado
  imagenes: ImagenDeHoja[]
}

export interface Evento extends DatosEvento {
  id: number
  archivado: boolean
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

export interface Revision {
  hojas: number
  tablas: number
  /** Las que repiten a propósito otra de su misma hoja. */
  copias: number
  repetidas: number
  mal_formadas: number
  lista: { hoja: number; tabla: number; otra_hoja: number; otra_tabla: number }[]
}

export interface PaginaEventos {
  items: Evento[]
  page: number
  page_size: number
  total: number
}
