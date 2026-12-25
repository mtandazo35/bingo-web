import { renderHook } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { aplicarErrorDeServidor, textoDeError } from './errores'

interface Valores {
  nombre: string
  correo: string
  telefono: string
}
const CAMPOS = ['nombre', 'correo', 'telefono'] as const

/** Un formulario real de react-hook-form con `setError` y `setFocus` espiados. */
function formulario() {
  const { result } = renderHook(() =>
    useForm<Valores>({ defaultValues: { nombre: '', correo: '', telefono: '' } }),
  )
  const f = result.current
  return { f, setError: vi.spyOn(f, 'setError'), setFocus: vi.spyOn(f, 'setFocus') }
}

describe('textoDeError', () => {
  it('un ApiError da su mensaje; cualquier otra cosa, el genérico en español', () => {
    expect(textoDeError(new ApiError(404, 'no_encontrado', 'No se encontró lo que buscas.'))).toBe(
      'No se encontró lo que buscas.',
    )
    expect(textoDeError(new Error('boom'))).toBe('No se pudo completar la operación. Inténtalo de nuevo.')
    expect(textoDeError(undefined)).toBe('No se pudo completar la operación. Inténtalo de nuevo.')
  })

  it('un 429 demasiados_intentos se explica como una espera con el formato del Login', () => {
    const e = (segundos: unknown) =>
      new ApiError(429, 'demasiados_intentos', 'Espera.', undefined, { reintentar_en_segundos: segundos })
    expect(textoDeError(e(45))).toBe('Demasiados intentos. Vuelve a intentarlo en 45 segundos.')
    expect(textoDeError(e(125))).toBe('Demasiados intentos. Vuelve a intentarlo en 2 minutos y 5 segundos.')
    expect(textoDeError(e(1))).toBe('Demasiados intentos. Vuelve a intentarlo en 1 segundo.')
  })

  it('un 429 sin una espera válida usa el mensaje del servidor (no se inventa una espera)', () => {
    for (const valor of [undefined, 'mucho', -3, 0, Number.NaN]) {
      const e = new ApiError(429, 'demasiados_intentos', 'Espera un momento.', undefined, {
        reintentar_en_segundos: valor,
      })
      expect(textoDeError(e)).toBe('Espera un momento.')
    }
  })
})

describe('aplicarErrorDeServidor', () => {
  it('un error que no es de la API se devuelve como texto, sin tocar el formulario', () => {
    const { f, setError, setFocus } = formulario()
    const texto = aplicarErrorDeServidor(new TypeError('x'), f, { campos: CAMPOS })
    expect(texto).toBe('No se pudo completar la operación. Inténtalo de nuevo.')
    expect(setError).not.toHaveBeenCalled()
    expect(setFocus).not.toHaveBeenCalled()
  })

  it('422: cada mensaje va a su campo y el foco al PRIMERO en el orden de la pantalla', () => {
    const { f, setError, setFocus } = formulario()
    // El servidor los manda en otro orden que el de la pantalla.
    const error = new ApiError(422, 'validacion', 'Hay datos que corregir.', {
      telefono: 'El teléfono no es válido.',
      nombre: 'El nombre es obligatorio.',
    })
    const sobrante = aplicarErrorDeServidor(error, f, { campos: CAMPOS })

    expect(sobrante).toBeNull()
    expect(setError).toHaveBeenCalledWith('telefono', { type: 'server', message: 'El teléfono no es válido.' })
    expect(setError).toHaveBeenCalledWith('nombre', { type: 'server', message: 'El nombre es obligatorio.' })
    expect(setFocus).toHaveBeenCalledTimes(1)
    expect(setFocus).toHaveBeenCalledWith('nombre')
  })

  it('un campo que el formulario no tiene NO se pierde: va al aviso general', () => {
    const { f, setError } = formulario()
    const error = new ApiError(422, 'validacion', 'Hay datos que corregir.', {
      correo: 'El correo no es válido.',
      grupo_trabajo_id: 'El grupo de trabajo no existe.',
    })
    const sobrante = aplicarErrorDeServidor(error, f, { campos: CAMPOS })

    expect(sobrante).toBe('El grupo de trabajo no existe.')
    expect(setError).toHaveBeenCalledTimes(1)
    expect(setError).toHaveBeenCalledWith('correo', { type: 'server', message: 'El correo no es válido.' })
  })

  it('si NINGÚN campo de la respuesta existe en el formulario, todo va al aviso general', () => {
    const { f, setError, setFocus } = formulario()
    const error = new ApiError(422, 'validacion', 'Hay datos que corregir.', { otro: 'Mal.', raro: 'Peor.' })
    expect(aplicarErrorDeServidor(error, f, { campos: CAMPOS })).toBe('Mal. Peor.')
    expect(setError).not.toHaveBeenCalled()
    expect(setFocus).not.toHaveBeenCalled()
  })

  it('alias: un nombre del servidor se muestra en otro campo', () => {
    const { f, setError, setFocus } = formulario()
    const error = new ApiError(422, 'validacion', 'x', { clave_nueva: 'La clave es débil.' })
    const resultado = aplicarErrorDeServidor(error, f, {
      campos: CAMPOS,
      alias: { clave_nueva: 'nombre' },
    })
    expect(resultado).toBeNull()
    expect(setError).toHaveBeenCalledWith('nombre', { type: 'server', message: 'La clave es débil.' })
    expect(setFocus).toHaveBeenCalledWith('nombre')
  })

  it('porCodigo: un 409 con código propio de un campo se muestra bajo ese campo', () => {
    const { f, setError, setFocus } = formulario()
    const error = new ApiError(409, 'correo_duplicado', 'Ya existe un usuario con ese correo.')
    const resultado = aplicarErrorDeServidor(error, f, { campos: CAMPOS, porCodigo: { correo_duplicado: 'correo' } })
    expect(resultado).toBeNull()
    expect(setError).toHaveBeenCalledWith('correo', { type: 'server', message: 'Ya existe un usuario con ese correo.' })
    expect(setFocus).toHaveBeenCalledWith('correo')
  })

  it('un 409 de regla de negocio (sin campo) es un aviso general', () => {
    const { f, setError } = formulario()
    const error = new ApiError(409, 'ultimo_administrador', 'No se puede dejar el sistema sin un administrador activo.')
    expect(aplicarErrorDeServidor(error, f, { campos: CAMPOS, porCodigo: { correo_duplicado: 'correo' } })).toBe(
      'No se puede dejar el sistema sin un administrador activo.',
    )
    expect(setError).not.toHaveBeenCalled()
  })

  it('un 422 sin campos, un 404, un 5xx y «sin conexión» dan su mensaje', () => {
    const { f, setError } = formulario()
    for (const error of [
      new ApiError(422, 'validacion', 'Hay datos que corregir.'),
      new ApiError(404, 'no_encontrado', 'No se encontró lo que buscas.'),
      new ApiError(500, 'error_interno', 'Ocurrió un error inesperado. Intenta de nuevo.'),
      new ApiError(0, 'sin_conexion', 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'),
    ]) {
      expect(aplicarErrorDeServidor(error, f, { campos: CAMPOS })).toBe(error.mensaje)
    }
    expect(setError).not.toHaveBeenCalled()
  })

  it('un 429 se explica como una espera', () => {
    const { f } = formulario()
    const error = new ApiError(429, 'demasiados_intentos', 'x', undefined, { reintentar_en_segundos: 30 })
    expect(aplicarErrorDeServidor(error, f, { campos: CAMPOS })).toBe(
      'Demasiados intentos. Vuelve a intentarlo en 30 segundos.',
    )
  })
})
