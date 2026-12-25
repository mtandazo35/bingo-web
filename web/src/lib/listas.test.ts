import { describe, expect, it } from 'vitest'
import {
  enteroPositivo,
  escribirBusqueda,
  escribirOrden,
  escribirPaginacion,
  leerBusqueda,
  leerDireccion,
  leerOrden,
  leerPagina,
  leerTamanoPagina,
  LARGO_MAXIMO_BUSQUEDA,
  PAGINA_MAXIMA,
  TAMANO_PAGINA_INICIAL,
  TAMANOS_PAGINA,
  totalDePaginas,
} from './listas'

describe('enteroPositivo', () => {
  it('solo dígitos, mayor que cero y seguro', () => {
    expect(enteroPositivo('7')).toBe(7)
    expect(enteroPositivo('007')).toBe(7)
    for (const malo of [null, '', '0', '-3', '1.5', '1e3', ' 8', '8 ', 'abc', '99999999999999999999']) {
      expect(enteroPositivo(malo)).toBeNull()
    }
  })
})

describe('leerPagina', () => {
  it('lee la página válida y vuelve a la primera con cualquier otra cosa', () => {
    expect(leerPagina('3')).toBe(3)
    expect(leerPagina(null)).toBe(1)
    for (const malo of ['0', '-2', '1.5', 'abc', '99999999999999999999']) expect(leerPagina(malo)).toBe(1)
  })

  it('el servidor topa `page` en 1.000.000: más allá se vuelve a la primera', () => {
    expect(PAGINA_MAXIMA).toBe(1_000_000)
    expect(leerPagina('1000000')).toBe(1_000_000)
    expect(leerPagina('1000001')).toBe(1)
  })
})

describe('leerTamanoPagina', () => {
  it('solo los tamaños ofrecidos; nunca pasa de 100', () => {
    for (const t of TAMANOS_PAGINA) expect(leerTamanoPagina(String(t))).toBe(t)
    expect(Math.max(...TAMANOS_PAGINA)).toBe(100)
    for (const malo of [null, '101', '500', '0', '-20', 'veinte', '15']) {
      expect(leerTamanoPagina(malo)).toBe(TAMANO_PAGINA_INICIAL)
    }
  })
})

describe('leerBusqueda', () => {
  it('se recorta y se limita a 100 caracteres', () => {
    expect(leerBusqueda(null)).toBe('')
    expect(leerBusqueda('  ana ')).toBe('ana')
    expect(leerBusqueda('x'.repeat(300))).toHaveLength(LARGO_MAXIMO_BUSQUEDA)
    expect(LARGO_MAXIMO_BUSQUEDA).toBe(100)
  })
})

describe('leerOrden y leerDireccion', () => {
  const CAMPOS = ['nombre', 'creado_en'] as const

  it('el orden solo puede ser un campo de la lista blanca', () => {
    expect(leerOrden('nombre', CAMPOS)).toBe('nombre')
    expect(leerOrden('creado_en', CAMPOS)).toBe('creado_en')
    for (const malo of [null, '', 'clave', 'Nombre', 'nombre; DROP TABLE', 'constructor', '__proto__']) {
      expect(leerOrden(malo, CAMPOS)).toBeNull()
    }
  })

  it('la dirección es asc salvo que se pida desc', () => {
    expect(leerDireccion('desc')).toBe('desc')
    for (const v of [null, 'asc', 'DESC', 'raro', '']) expect(leerDireccion(v)).toBe('asc')
  })
})

describe('escribir*', () => {
  it('no escribe nada con los valores por defecto', () => {
    const busqueda = new URLSearchParams()
    escribirBusqueda(busqueda, '')
    escribirOrden(busqueda, null, 'desc')
    escribirPaginacion(busqueda, 1, TAMANO_PAGINA_INICIAL)
    expect(busqueda.toString()).toBe('')
  })

  it('escribe lo que se aparta del valor inicial', () => {
    const busqueda = new URLSearchParams()
    escribirBusqueda(busqueda, 'ana pérez')
    escribirOrden(busqueda, 'nombre', 'desc')
    escribirPaginacion(busqueda, 3, 50)
    expect(Object.fromEntries(busqueda)).toEqual({
      q: 'ana pérez',
      orden: 'nombre',
      dir: 'desc',
      page: '3',
      page_size: '50',
    })
  })

  it('un orden elegido escribe siempre la dirección (aunque sea asc)', () => {
    const busqueda = new URLSearchParams()
    escribirOrden(busqueda, 'correo', 'asc')
    expect(busqueda.toString()).toBe('orden=correo&dir=asc')
  })

  it('lo escrito se vuelve a leer sin pérdida', () => {
    const busqueda = new URLSearchParams()
    escribirBusqueda(busqueda, 'a&b=c')
    escribirOrden(busqueda, 'creado_en', 'desc')
    escribirPaginacion(busqueda, 4, 10)
    expect(leerBusqueda(busqueda.get('q'))).toBe('a&b=c')
    expect(leerOrden(busqueda.get('orden'), ['creado_en'])).toBe('creado_en')
    expect(leerDireccion(busqueda.get('dir'))).toBe('desc')
    expect(leerPagina(busqueda.get('page'))).toBe(4)
    expect(leerTamanoPagina(busqueda.get('page_size'))).toBe(10)
  })
})

describe('totalDePaginas', () => {
  it('redondea hacia arriba y una lista vacía tiene una página', () => {
    expect(totalDePaginas(0, 20)).toBe(1)
    expect(totalDePaginas(1, 20)).toBe(1)
    expect(totalDePaginas(20, 20)).toBe(1)
    expect(totalDePaginas(21, 20)).toBe(2)
    expect(totalDePaginas(134, 20)).toBe(7)
  })
})
