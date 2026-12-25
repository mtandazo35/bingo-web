/** Los permisos con su texto, como los da a elegir la pantalla de roles. El orden es el de pantalla. */
export const GRUPOS_DE_PERMISOS = [
  {
    grupo: 'Bingos',
    /** Va incluido en cuanto se elige otro del grupo; el servidor lo añade igual. */
    base: 'eventos:ver',
    permisos: [
      { permiso: 'eventos:ver', texto: 'Ver los bingos y descargar sus hojas' },
      { permiso: 'eventos:gestionar', texto: 'Crear y editar bingos y generar hojas' },
      { permiso: 'eventos:eliminar', texto: 'Eliminar bingos con sus hojas' },
      { permiso: 'eventos:jugar', texto: 'Iniciar jugadas, cantar números y anotar ganadores' },
    ],
  },
  { grupo: 'Registros', base: 'auditoria:ver', permisos: [{ permiso: 'auditoria:ver', texto: 'Ver los cambios y los accesos de todos' }] },
] as const

const TEXTOS: ReadonlyMap<string, string> = new Map<string, string>([
  ...GRUPOS_DE_PERMISOS.flatMap((g) => g.permisos.map((p) => [p.permiso, p.texto] as const)),
  ['usuarios:gestionar', 'Administrar usuarios y roles'],
  ['sistema:actualizar', 'Actualizar el sistema'],
])

export const textoDePermiso = (permiso: string) => TEXTOS.get(permiso) ?? permiso
