/**
 * Cliente HTTP único de la interfaz. Todas las pantallas hablan con la API a
 * través de `apiFetch`. Implementa el contrato `docs/contrato.md` §2:
 *
 *  - las rutas ya vienen con el prefijo `/api/...` (no se antepone nada);
 *  - cookie de sesión por `credentials: 'same-origin'`;
 *  - cabecera `X-Requested-With: bingo-web` en TODAS las peticiones (CSRF);
 *  - cuerpo JSON cuando se pasa `cuerpo`;
 *  - 204 devuelve `undefined`;
 *  - cualquier fallo lanza `ApiError` (formato de error único del contrato).
 */

const MENSAJE_GENERICO = 'No se pudo completar la operación. Inténtalo de nuevo.'
const MENSAJE_SERVIDOR = 'El servidor tuvo un problema. Inténtalo de nuevo más tarde.'
const MENSAJE_SIN_CONEXION =
  'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'

export class ApiError extends Error {
  /** Código HTTP (0 si no hubo respuesta: sin conexión). */
  status: number
  /** Código estable en snake_case (`validacion`, `sin_permiso`, …). */
  codigo: string
  /** Texto en español pensado para mostrarse a una persona. */
  mensaje: string
  /** Errores por campo (solo en validación): `{ correo: 'El correo no es válido.' }`. */
  campos?: Record<string, string>
  /** Campos propios del código (p. ej. `reintentar_en_segundos`). */
  extra?: Record<string, unknown>

  constructor(
    status: number,
    codigo: string,
    mensaje: string,
    campos?: Record<string, string>,
    extra?: Record<string, unknown>,
  ) {
    super(mensaje)
    this.name = 'ApiError'
    this.status = status
    this.codigo = codigo
    this.mensaje = mensaje
    this.campos = campos
    this.extra = extra
  }
}

interface OpcionesComunes {
  method?: string
  signal?: AbortSignal
  /** Cabeceras extra de esta petición (p. ej. `Idempotency-Key`). Las del cliente (Accept, CSRF) siempre las pisan. */
  cabeceras?: Readonly<Record<string, string>>
}

export type OpcionesApi = OpcionesComunes & (
  | { cuerpo?: unknown; formulario?: never }
  | { cuerpo?: never; formulario: FormData }
)

let manejadorNoAutenticado: (() => void) | null = null

/**
 * Registra (o quita, con `null`) la función que se invoca cuando la API responde
 * 401 `no_autenticado`. La usa el proveedor de sesión para pasar a anónimo.
 * El `ApiError` se lanza igualmente.
 */
export function setManejadorNoAutenticado(fn: (() => void) | null): void {
  manejadorNoAutenticado = fn
}

/** Avisa al proveedor de sesión de los errores que cambian el estado de la sesión (401 `no_autenticado`). */
function avisarSesion(error: ApiError): void {
  if (error.status === 401 && error.codigo === 'no_autenticado') {
    manejadorNoAutenticado?.()
  }
}

/** Texto apto para mostrar a una persona a partir de cualquier error capturado. */
export function mensajeDeError(error: unknown): string {
  if (error instanceof ApiError) return error.mensaje
  return MENSAJE_GENERICO
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

function mensajeGenerico(status: number): string {
  return status >= 500 ? MENSAJE_SERVIDOR : MENSAJE_GENERICO
}

/** Interpreta el cuerpo de una respuesta con error según el §2 del contrato. */
function errorDesdeRespuesta(status: number, datos: unknown): ApiError {
  if (esObjeto(datos) && esObjeto(datos.error)) {
    const { codigo, mensaje, campos, ...resto } = datos.error
    if (typeof codigo === 'string' && codigo !== '' && typeof mensaje === 'string' && mensaje !== '') {
      let camposTexto: Record<string, string> | undefined
      if (esObjeto(campos)) {
        camposTexto = {}
        for (const [clave, valor] of Object.entries(campos)) {
          if (typeof valor === 'string') camposTexto[clave] = valor
        }
      }
      const extra = Object.keys(resto).length > 0 ? resto : undefined
      return new ApiError(status, codigo, mensaje, camposTexto, extra)
    }
  }
  return new ApiError(status, 'error_desconocido', mensajeGenerico(status))
}

async function leerJson(respuesta: Response): Promise<unknown> {
  const texto = await respuesta.text()
  if (texto === '') return undefined
  try {
    return JSON.parse(texto) as unknown
  } catch {
    return undefined
  }
}

export async function apiFetch<T>(ruta: string, opciones: OpcionesApi = {}): Promise<T> {
  const { method = 'GET', cuerpo, formulario, signal, cabeceras: extras } = opciones

  // Las cabeceras de quien llama van primero: las del cliente (Accept, CSRF) las pisan siempre.
  const cabeceras = new Headers(extras)
  cabeceras.set('Accept', 'application/json')
  cabeceras.set('X-Requested-With', 'bingo-web')
  const init: RequestInit = { method, headers: cabeceras, credentials: 'same-origin', signal }
  if (formulario !== undefined) {
    init.body = formulario
  } else if (cuerpo !== undefined) {
    cabeceras.set('Content-Type', 'application/json')
    init.body = JSON.stringify(cuerpo)
  }

  let respuesta: Response
  try {
    respuesta = await fetch(ruta, init)
  } catch (error) {
    // Una petición cancelada por quien llama no es un fallo de red.
    if (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, 'sin_conexion', MENSAJE_SIN_CONEXION)
  }

  if (respuesta.status === 204) return undefined as T

  const datos = await leerJson(respuesta)

  if (!respuesta.ok) {
    const error = errorDesdeRespuesta(respuesta.status, datos)
    avisarSesion(error)
    throw error
  }

  if (datos === undefined) {
    // 2xx sin cuerpo JSON válido: el contrato siempre responde JSON o 204.
    throw new ApiError(respuesta.status, 'respuesta_invalida', MENSAJE_GENERICO)
  }
  return datos as T
}

/** Un archivo descargado: su contenido y el nombre que dio el servidor (`null` si no mandó ninguno). */
export interface ArchivoDescargado {
  blob: Blob
  nombre: string | null
}

const NOMBRE_CODIFICADO = /filename\*\s*=\s*[^']*'[^']*'([^;]+)/i
const NOMBRE_ENTRE_COMILLAS = /filename\s*=\s*"((?:[^"\\]|\\.)*)"/i
const NOMBRE_SIN_COMILLAS = /filename\s*=\s*([^;\s"]+)/i

/**
 * El nombre de archivo de una cabecera `Content-Disposition` (`attachment; filename="factura-001-002-000015131.pdf"`):
 * la forma con codificación (`filename*=UTF-8''…`), la entrecomillada o la simple. Solo se conserva el último tramo de
 * la ruta (el servidor no decide en qué carpeta se guarda). `null` si no hay cabecera, no trae nombre o queda vacío.
 */
export function nombreDeContentDisposition(cabecera: string | null): string | null {
  if (cabecera === null) return null
  let crudo: string | undefined
  const codificado = NOMBRE_CODIFICADO.exec(cabecera)?.[1]
  if (codificado !== undefined) {
    try {
      crudo = decodeURIComponent(codificado.trim())
    } catch {
      crudo = undefined
    }
  }
  if (crudo === undefined) {
    const entreComillas = NOMBRE_ENTRE_COMILLAS.exec(cabecera)?.[1]
    if (entreComillas !== undefined) crudo = entreComillas.replace(/\\(.)/g, '$1')
    else crudo = NOMBRE_SIN_COMILLAS.exec(cabecera)?.[1]
  }
  const nombre = crudo?.split(/[\\/]/).pop()?.trim() ?? ''
  return nombre === '' ? null : nombre
}

/**
 * Descarga un archivo (p. ej. un `.docx`) con la misma cabecera anti-CSRF y el mismo manejo de errores que `apiFetch`:
 * si el servidor responde con un error JSON, lanza su `ApiError` (en vez de bajar el JSON como si fuera el archivo).
 * Devuelve también el nombre que dio el servidor en `Content-Disposition`, para quien quiera usarlo.
 */
export async function apiDescargarArchivo(ruta: string, signal?: AbortSignal): Promise<ArchivoDescargado> {
  const init: RequestInit = {
    method: 'GET',
    headers: new Headers({ 'X-Requested-With': 'bingo-web' }),
    credentials: 'same-origin',
    signal,
  }
  let respuesta: Response
  try {
    respuesta = await fetch(ruta, init)
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError') {
      throw error
    }
    throw new ApiError(0, 'sin_conexion', MENSAJE_SIN_CONEXION)
  }
  if (!respuesta.ok) {
    const error = errorDesdeRespuesta(respuesta.status, await leerJson(respuesta))
    avisarSesion(error)
    throw error
  }
  const nombre = nombreDeContentDisposition(respuesta.headers.get('Content-Disposition'))
  return { blob: await respuesta.blob(), nombre }
}

/** Como `apiDescargarArchivo`, pero solo con el contenido: para quien ya conoce el nombre con que lo guarda. */
export async function apiDescargar(ruta: string, signal?: AbortSignal): Promise<Blob> {
  return (await apiDescargarArchivo(ruta, signal)).blob
}
