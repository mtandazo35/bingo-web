/**
 * Lectura defensiva de `usuario` en las respuestas de `/api/auth/login` y `/api/auth/me` (`usuarioDeRespuesta`).
 */
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import { crearMe, meAdministrador } from '@/test/fixtures'
import { usuarioDeRespuesta } from './respuestas'

/** El error que lanza `usuarioDeRespuesta` con `datos` (o `undefined` si no lanza). */
function capturar(datos: unknown): unknown {
  try {
    usuarioDeRespuesta(datos)
  } catch (error) {
    return error
  }
  return undefined
}

describe('usuarioDeRespuesta', () => {
  it('lee un usuario completo tal como lo manda la API', () => {
    expect(usuarioDeRespuesta({ usuario: meAdministrador })).toEqual(meAdministrador)
  })

  it('un rol que no es 1 ni 2 también vale: cada sistema añade los suyos', () => {
    expect(usuarioDeRespuesta({ usuario: crearMe({ rol: 7, rol_nombre: 'Auditoría' }) }).rol).toBe(7)
  })

  it('«permisos: null» (la lista nula de Go) se lee como sin permisos', () => {
    const usuario = usuarioDeRespuesta({ usuario: { ...crearMe(), permisos: null } })

    expect(usuario.permisos).toEqual([])
  })

  it('descarta los campos que no son del contrato (nunca se propagan a la interfaz)', () => {
    const usuario = usuarioDeRespuesta({ usuario: { ...crearMe(), clave: 'no-debe-salir', extra: 1 } })

    expect(usuario).toEqual(crearMe())
    expect(usuario).not.toHaveProperty('clave')
  })

  it.each([
    ['sin cuerpo', undefined],
    ['null', null],
    ['un texto', 'hola'],
    ['sin usuario', {}],
    ['usuario nulo', { usuario: null }],
    ['usuario incompleto', { usuario: { id: 1 } }],
    ['id que no es un entero', { usuario: { ...crearMe(), id: 1.5 } }],
    ['id de texto', { usuario: { ...crearMe(), id: '1' } }],
    ['permisos que no son una lista de textos', { usuario: { ...crearMe(), permisos: [1] } }],
    ['sin rol_nombre', { usuario: { ...crearMe(), rol_nombre: undefined } }],
  ])('%s → ApiError «respuesta_invalida»', (_caso, datos) => {
    const capturado = capturar(datos)

    expect(capturado).toBeInstanceOf(ApiError)
    expect(capturado).toMatchObject({
      status: 200,
      codigo: 'respuesta_invalida',
      mensaje: 'No se pudo completar la operación. Inténtalo de nuevo.',
    })
  })
})
