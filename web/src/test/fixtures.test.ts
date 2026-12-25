import { describe, expect, it } from 'vitest'
import { crearMe, meAdministrador, meOperador } from './fixtures'

describe('personas de prueba', () => {
  it('el Administrador tiene todos los permisos del catálogo, ordenados por texto', () => {
    expect(meAdministrador.rol).toBe(1)
    expect(meAdministrador.permisos).toEqual(['auditoria:ver', 'eventos:eliminar', 'eventos:gestionar', 'eventos:jugar', 'eventos:ver', 'sistema:actualizar', 'usuarios:gestionar'])
    expect([...meAdministrador.permisos].sort()).toEqual(meAdministrador.permisos)
  })

  it('el Operador solo gestiona los bingos', () => {
    expect(meOperador.rol).toBe(2)
    expect(meOperador.permisos).toEqual(['eventos:eliminar', 'eventos:gestionar', 'eventos:jugar', 'eventos:ver'])
  })

  it('crearMe sustituye solo lo que se le pasa y no comparte la lista de permisos', () => {
    const me = crearMe({ nombre: 'Eva' })
    expect(me.nombre).toBe('Eva')
    expect(me.correo).toBe('ana@ejemplo.test')
    me.permisos.push('x:ver')
    expect(meAdministrador.permisos).not.toContain('x:ver')
  })

  it('todos los correos son de prueba', () => {
    for (const me of [meAdministrador, meOperador]) expect(me.correo).toMatch(/\.test$/)
  })
})
