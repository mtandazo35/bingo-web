import { ajustar, guardarColumnas, leerColumnas, mover } from './columnas'

afterEach(() => localStorage.clear())
const ids = ['a', 'b', 'c', 'd']

it('mueve en los dos sentidos', () => {
  expect(mover(ids, 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
  expect(mover(ids, 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
  expect(mover(ids, 'x', 'b')).toEqual(ids)
  expect(mover(ids, 'a', 'x')).toEqual(ids)
})

it('una columna nueva aparece en su sitio y una quitada se olvida', () => {
  expect(ajustar({ orden: ['d', 'vieja', 'a', 'c', 'a'], ocultas: ['vieja', 'c'], anchos: { vieja: 90, a: 90, c: 3, d: 'x' } }, ids))
    .toEqual({ orden: ['d', 'a', 'b', 'c'], ocultas: ['c'], anchos: { a: 90 } })
})

it('con datos dañados o todo oculto vuelve a lo normal', () => {
  for (const malo of [null, 3, 'x', [], { orden: 1, ocultas: ids, anchos: [] }]) {
    expect(ajustar(malo, ids)).toEqual({ orden: ids, ocultas: [], anchos: {} })
  }
  localStorage.setItem('bingo-web.columnas.t', '{roto')
  expect(leerColumnas('t', ids).orden).toEqual(ids)
})

it('recuerda cada tabla por separado', () => {
  guardarColumnas('t', { orden: ['b', 'a', 'c', 'd'], ocultas: [], anchos: {} })
  expect(leerColumnas('t', ids).orden).toEqual(['b', 'a', 'c', 'd'])
  expect(leerColumnas('otra', ids).orden).toEqual(ids)
  guardarColumnas('t', null)
  expect(leerColumnas('t', ids).orden).toEqual(ids)
})
