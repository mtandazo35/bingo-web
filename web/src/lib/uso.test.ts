import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import { describirUso, esErrorEnUso, usoDeError } from './uso'

const enUso = (uso: unknown, status = 409, codigo = 'zona_en_uso') =>
  new ApiError(status, codigo, 'La zona está en uso.', undefined, uso === undefined ? undefined : { uso })

describe('esErrorEnUso', () => {
  it('solo un 409 cuyo código termina en _en_uso', () => {
    expect(esErrorEnUso(enUso({ contratos: 2 }))).toBe(true)
    expect(esErrorEnUso(new ApiError(409, 'categoria_en_uso', 'x'))).toBe(true)
    expect(esErrorEnUso(new ApiError(409, 'zona_activa', 'x'))).toBe(false)
    expect(esErrorEnUso(new ApiError(409, 'categoria_protegida', 'x'))).toBe(false)
    expect(esErrorEnUso(new ApiError(422, 'zona_en_uso', 'x'))).toBe(false)
    expect(esErrorEnUso(new Error('zona_en_uso'))).toBe(false)
    expect(esErrorEnUso(null)).toBe(false)
  })
})

describe('usoDeError', () => {
  it('lee el recuento de un 409', () => {
    expect(usoDeError(enUso({ rangos_ip: 2, contratos: 87 }))).toEqual({ rangos_ip: 2, contratos: 87 })
  })

  it('sin uso, con la forma equivocada o en otro estado HTTP: null', () => {
    expect(usoDeError(enUso(undefined))).toBeNull()
    expect(usoDeError(enUso('muchos'))).toBeNull()
    expect(usoDeError(enUso(['a', 'b']))).toBeNull()
    expect(usoDeError(enUso(null))).toBeNull()
    expect(usoDeError(enUso({}))).toBeNull()
    expect(usoDeError(enUso({ contratos: 2 }, 422))).toBeNull()
    expect(usoDeError(new Error('x'))).toBeNull()
    expect(usoDeError(undefined)).toBeNull()
  })

  it('solo conserva recuentos positivos y finitos (a enteros)', () => {
    const uso = usoDeError(
      enUso({ bien: 3, decimal: 2.9, cero: 0, negativo: -4, texto: '7', infinito: Number.POSITIVE_INFINITY, nada: null }),
    )
    expect(uso).toEqual({ bien: 3, decimal: 2 })
    // Todo a cero: no hay nada que explicar.
    expect(usoDeError(enUso({ a: 0, b: 0 }))).toBeNull()
  })
})

describe('describirUso', () => {
  const etiquetas = {
    rangos_ip: ['rango IP', 'rangos IP'],
    contratos: ['contrato', 'contratos'],
  } as const

  it('singular y plural según la cantidad, en el orden del recuento', () => {
    expect(describirUso({ rangos_ip: 2, contratos: 1 }, etiquetas)).toEqual(['2 rangos IP', '1 contrato'])
    expect(describirUso({ contratos: 87 }, etiquetas)).toEqual(['87 contratos'])
  })

  it('formatea los miles en español', () => {
    expect(describirUso({ contratos: 12345 }, etiquetas)).toEqual(['12.345 contratos'])
  })

  it('una clave sin etiqueta se muestra con su nombre; nunca se oculta', () => {
    expect(describirUso({ ips_anuladas: 5 }, etiquetas)).toEqual(['5 ips anuladas'])
    expect(describirUso({ productos: 3 })).toEqual(['3 productos'])
  })
})
