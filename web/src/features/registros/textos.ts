/** Cómo se dice en pantalla lo que guardan `auditoria` y `accesos`. Un valor sin texto se enseña tal cual. */

import { textoDePermiso } from '@/features/auth/permisos'

export const ACCIONES: Readonly<Record<string, string>> = {
  usuario_creado: 'Cuenta creada',
  usuario_editado: 'Datos editados',
  usuario_rol_cambiado: 'Rol cambiado',
  usuario_desactivado: 'Cuenta desactivada',
  usuario_restaurado: 'Cuenta restaurada',
  usuario_clave_fijada: 'Contraseña cambiada por un administrador',
  perfil_editado: 'Editó su perfil',
  perfil_clave_cambiada: 'Cambió su contraseña',
  rol_creado: 'Rol creado',
  rol_editado: 'Rol editado',
  rol_eliminado: 'Rol eliminado',
  evento_creado: 'Bingo creado',
  evento_editado: 'Bingo editado',
  evento_duplicado: 'Bingo duplicado',
  evento_archivado: 'Bingo archivado',
  evento_restaurado: 'Bingo restaurado',
  evento_eliminado: 'Bingo eliminado',
  evento_logo_cambiado: 'Logo cambiado',
  evento_logo_quitado: 'Logo quitado',
  hojas_generadas: 'Hojas generadas',
  partida_iniciada: 'Jugada iniciada',
  partida_cerrada: 'Jugada cerrada',
  partida_reabierta: 'Jugada reabierta',
  bingo_terminado: 'Bingo terminado',
  bingo_continuado: 'Bingo continuado',
  bola_anulada: 'Número anulado',
  ganador_anotado: 'Ganador anotado',
  ganador_quitado: 'Ganador quitado',
  actualizacion_pedida: 'Actualización pedida',
  actualizacion_terminada: 'Actualización terminada',
}

/** Los objetos que se auditan, con la ruta de su ficha y sus acciones para el filtro. */
export const OBJETOS = [
  { tipo: 'usuario', nombre: 'Usuario', plural: 'Usuarios', ruta: '/usuarios', es: (a: string) => /^(usuario|perfil)_/.test(a) },
  { tipo: 'rol', nombre: 'Rol', plural: 'Roles', ruta: '/usuarios/roles', es: (a: string) => a.startsWith('rol_') },
  { tipo: 'evento', nombre: 'Bingo', plural: 'Bingos', ruta: '/eventos', es: (a: string) => /^(evento|hojas|partida|bola|ganador)_/.test(a) },
  { tipo: 'actualizacion', nombre: 'Versión', plural: 'Actualizaciones', ruta: '/sistema/actualizacion', es: (a: string) => a.startsWith('actualizacion_') },
] as const

const CAMPOS: Readonly<Record<string, string>> = {
  nombre: 'Nombre', apellido: 'Apellido', correo: 'Correo', telefono: 'Teléfono', direccion: 'Dirección', rol: 'Rol', permisos: 'Permisos',
  titulo: 'Título', subtitulo: 'Subtítulo', organizador: 'Organizador', lugar: 'Lugar', fecha: 'Fecha', hora: 'Hora',
  valor: 'Valor', nota: 'Nota', centro: 'Texto del centro', premios: 'Premios', color: 'Color', tablas_por_hoja: 'Tablas por hoja',
  figuras: 'Figuras', numero_inicial: 'Número inicial', hojas: 'Hojas', desde: 'Desde la hoja', hasta: 'Hasta la hoja',
  numeros_iguales: 'Mismos números en todas las tablas', encabezado: 'Estilo del encabezado', imagenes: 'Imágenes',
  origen: 'Copia del bingo n.º', partida: 'Jugada', modalidad: 'Cómo se gana', sigue: 'Si nadie gana el bingo loco', tabla: 'Tabla', tablas: 'Tablas', bola: 'Número', bolas: 'Números cantados',
  cantadas: 'Cuántos se cantaron', ganadoras: 'Hojas ganadoras', hoja: 'Hoja', version_desde: 'Desde la versión', version_hasta: 'A la versión', resultado: 'Resultado',
}

export interface LineaDeDetalle {
  campo: string
  /** Solo en un cambio; si falta, `despues` es un dato suelto. */
  antes?: string
  despues: string
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function texto(v: unknown): string {
  if (Array.isArray(v)) return v.length === 0 ? 'vacío' : v.map(texto).join(', ')
  if (typeof v === 'number') return String(v)
  if (typeof v === 'boolean') return v ? 'sí' : 'no'
  return typeof v === 'string' && v !== '' ? textoDePermiso(v) : 'vacío'
}

function cambio(clave: string, antes: unknown, despues: unknown): LineaDeDetalle {
  const campo = CAMPOS[clave] ?? clave
  // Una figura se guarda como 25 ceros y unos y el encabezado son diez datos: solo se dice que cambiaron.
  return ['figuras', 'imagenes', 'encabezado'].includes(clave) ? { campo, despues: clave === 'encabezado' ? 'modificado' : 'modificadas' } : { campo, antes: texto(antes), despues: texto(despues) }
}

/**
 * El detalle de un evento en líneas legibles. Hay tres formas: `{cambios: {campo: {antes, despues}}}`, el registro
 * entero antes y después (`{antes: {…}, despues: {…}}`, del que solo interesa lo distinto) y datos sueltos.
 */
export function lineasDeDetalle(detalle: unknown): LineaDeDetalle[] {
  if (!esObjeto(detalle)) return []
  const { cambios, antes, despues } = detalle
  if (esObjeto(cambios)) {
    return Object.entries(cambios).map(([k, x]) => (esObjeto(x) ? cambio(k, x.antes, x.despues) : { campo: CAMPOS[k] ?? k, despues: texto(x) }))
  }
  if (esObjeto(antes) && esObjeto(despues)) {
    return Object.keys({ ...antes, ...despues })
      .filter((k) => JSON.stringify(antes[k]) !== JSON.stringify(despues[k]))
      .map((k) => cambio(k, antes[k], despues[k]))
  }
  if (detalle.recortado === true) return [{ campo: 'Detalle', despues: 'demasiado largo; no se guardó' }]
  return Object.entries(detalle).map(([k, v]) => ({ campo: CAMPOS[k] ?? k, despues: texto(v) }))
}

export const RESULTADOS: Readonly<Record<string, { texto: string; tono: 'exito' | 'alerta' | 'aviso' | 'neutro' }>> = {
  ok: { texto: 'Entró', tono: 'exito' },
  clave_incorrecta: { texto: 'Contraseña incorrecta', tono: 'alerta' },
  usuario_inexistente: { texto: 'Correo no registrado', tono: 'alerta' },
  inactivo: { texto: 'Cuenta desactivada', tono: 'alerta' },
  bloqueado: { texto: 'Bloqueado', tono: 'alerta' },
  rol_invalido: { texto: 'Rol no válido', tono: 'alerta' },
  salida: { texto: 'Cerró sesión', tono: 'neutro' },
  sesion_revocada: { texto: 'Sesión cerrada', tono: 'aviso' },
}

export const MOTIVOS: Readonly<Record<string, string>> = {
  cuenta_desactivada: 'Se desactivó la cuenta',
  clave_fijada: 'Un administrador cambió la contraseña',
  clave_cambiada: 'Cambió su contraseña en otro equipo',
  nuevo_ingreso: 'Volvió a entrar en el mismo navegador',
}

/** «Chrome en Windows» a partir de la cabecera del navegador; es orientativo, el navegador puede mentir. */
export function equipo(agente: string): string {
  if (agente === '') return '—'
  const de = (pares: readonly (readonly [RegExp, string])[]) => pares.find(([forma]) => forma.test(agente))?.[1]
  // El orden importa: Edge y Opera también dicen «Chrome», y Chrome dice «Safari».
  const navegador = de([[/Edg/, 'Edge'], [/OPR\//, 'Opera'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']])
  const sistema = de([[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'], [/Mac OS/, 'macOS'], [/Linux/, 'Linux']])
  if (navegador === undefined) return sistema ?? 'Otro programa'
  return sistema === undefined ? navegador : `${navegador} en ${sistema}`
}
