import { describe, expect, it } from 'vitest'
import { ariaSort } from './tabla'

describe('ariaSort', () => {
  it('traduce el sentido de la columna al valor de aria-sort', () => {
    expect(ariaSort('asc')).toBe('ascending')
    expect(ariaSort('desc')).toBe('descending')
    expect(ariaSort(false)).toBe('none')
  })
})
