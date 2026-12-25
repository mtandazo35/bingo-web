/**
 * `rutaDestinoSegura` (defensa contra *open redirect* en `?volver=`) y `rutaDeAcceso` (la URL de acceso que
 * recuerda a dónde volver).
 */
import { describe, expect, it } from 'vitest'
import { PARAMETRO_VOLVER, rutaDeAcceso, rutaDestinoSegura } from './rutaSegura'

describe('rutaDestinoSegura', () => {
  it.each([
    '/',
    '/usuarios',
    '/usuarios/7',
    '/usuarios?q=ana&page=2',
    '/perfil#datos',
    '/usuarios/nuevo?rol=2#arriba',
    '/loginx',
    '/mi/login',
  ])('acepta la ruta interna %j', (ruta) => {
    expect(rutaDestinoSegura(ruta)).toBe(ruta)
  })

  it('devuelve la ruta normalizada (pathname + search + hash) del navegador', () => {
    expect(rutaDestinoSegura('/ruta con espacios')).toBe('/ruta%20con%20espacios')
    expect(rutaDestinoSegura('/usuarios/../perfil?x=1#y')).toBe('/perfil?x=1#y')
    expect(rutaDestinoSegura('/a/./b')).toBe('/a/b')
    expect(rutaDestinoSegura('/usuarios?q=josé')).toBe('/usuarios?q=jos%C3%A9')
  })

  it.each([
    ['// (protocolo relativo)', '//sitio-ajeno.test'],
    ['// con ruta', '//sitio-ajeno.test/ruta'],
    ['/ + barra invertida', '/\\sitio-ajeno.test'],
    ['barra invertida doble', '\\\\sitio-ajeno.test'],
    ['barra invertida sola', '\\sitio-ajeno.test'],
    ['tres barras', '///sitio-ajeno.test'],
    ['http', 'http://sitio-ajeno.test'],
    ['https', 'https://sitio-ajeno.test/inicio'],
    ['esquema en mayúsculas', 'HTTPS://sitio-ajeno.test'],
    ['javascript', 'javascript:alert(1)'],
    ['javascript con barras', 'javascript://%0aalert(1)'],
    ['data', 'data:text/html,<script>alert(1)</script>'],
    ['vbscript', 'vbscript:msgbox(1)'],
    ['sin barra inicial', 'usuarios'],
    ['relativa con punto', './usuarios'],
    ['relativa hacia arriba', '../usuarios'],
    ['espacio delante', ' /usuarios'],
    ['espacio delante de //', ' //sitio-ajeno.test'],
    ['tabulador entre barras', '/\t/sitio-ajeno.test'],
    ['salto de línea entre barras', '/\n/sitio-ajeno.test'],
    ['retorno de carro entre barras', '/\r/sitio-ajeno.test'],
    ['carácter nulo', '/\u0000/sitio-ajeno.test'],
    ['tabulador al final', '/usuarios\t'],
    // Pasan los chequeos de texto, pero el navegador los normaliza a //sitio-ajeno.test:
    ['punto y doble barra', '/.//sitio-ajeno.test'],
    ['punto punto y doble barra', '/..//sitio-ajeno.test'],
    ['punto y barra invertida', '/./\\sitio-ajeno.test'],
    ['segmento y doble barra', '/a/..//sitio-ajeno.test'],
    ['punto punto repetido y doble barra', '/../..//sitio-ajeno.test'],
    ['punto, doble barra y ruta', '/.//sitio-ajeno.test/inicio?x=1#y'],
    ['cadena vacía', ''],
  ])('rechaza %s', (_motivo, ruta) => {
    expect(rutaDestinoSegura(ruta)).toBe('/')
  })

  it.each([
    ['undefined', undefined],
    ['null (el parámetro no está en la URL)', null],
    ['número', 42],
    ['booleano', true],
    ['objeto', { toString: () => '/usuarios' }],
    ['arreglo', ['/usuarios']],
  ])('rechaza un valor que no es texto (%s)', (_tipo, valor) => {
    expect(rutaDestinoSegura(valor)).toBe('/')
  })

  it.each([
    '/login',
    '/login/',
    '/login?volver=/',
    '/login#x',
    '/LOGIN',
    '/Login/?a=1',
    '/./login', // se normaliza a /login
    '/usuarios/../login',
  ])('no devuelve a la pantalla de inicio de sesión (%j)', (ruta) => {
    expect(rutaDestinoSegura(ruta)).toBe('/')
  })
})

describe('rutaDeAcceso', () => {
  it('lleva la ruta pedida, con su consulta, codificada en el parámetro «volver»', () => {
    const url = rutaDeAcceso('/ejemplo?q=ana&page=2')

    expect(url).toBe('/login?volver=%2Fejemplo%3Fq%3Dana%26page%3D2')
    expect(new URL(url, 'http://localhost').searchParams.get(PARAMETRO_VOLVER)).toBe('/ejemplo?q=ana&page=2')
  })

  it('desde el inicio va a /login a secas: no hay nada que recordar', () => {
    expect(rutaDeAcceso('/')).toBe('/login')
  })

  it('lo que genera lo acepta rutaDestinoSegura, de ida y vuelta', () => {
    const ruta = '/ejemplo/7?q=josé#datos'
    const volver = new URL(rutaDeAcceso(ruta), 'http://localhost').searchParams.get(PARAMETRO_VOLVER)

    expect(rutaDestinoSegura(volver)).toBe('/ejemplo/7?q=jos%C3%A9#datos')
  })
})
