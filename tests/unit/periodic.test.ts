import { describe, expect, it } from 'vitest'
import { currentElement, gridEntry, gridNeighbour, initialTable, updateTable } from '../../src/renderer/src/chemistry/periodic'
import { ELEMENTS, elementBySymbol, shellCounts } from '../../src/shared/chemistry/element'
import { searchElements } from '../../src/shared/chemistry/search'

const element = (symbol: string) => elementBySymbol(symbol)!
const lookup = (query: string) => updateTable(initialTable, { type: 'search', query })

describe('periodic table', () => {
  it('accounts for every electron even with a noble gas core', () => {
    for (const atom of ELEMENTS) {
      expect(shellCounts(atom).reduce((a, b) => a + b), atom.symbol).toBe(atom.number)
    }
    expect(shellCounts(element('Fe'))).toEqual([2, 8, 14, 2])
    expect(shellCounts(element('Cu'))).toEqual([2, 8, 18, 1])
  })

  it('keeps exact lookups distinct from suggestions and case-sensitive formulas', () => {
    for (const query of ['Fe', 'fe', ' iron ', '26', '铁']) expect(searchElements(query)).toEqual([element('Fe')])
    expect(searchElements('t')).toContain(element('Fe'))
    expect(currentElement(lookup('Co'))).toBe(element('Co'))
    expect(Object.fromEntries(lookup('CO').formula!.atoms)).toEqual({ C: 1, O: 1 })
    for (const query of ['119', 'Xx', 'Cu(', 'H0', 'e-']) expect(currentElement(lookup(query))).toBeNull()
  })

  it('preserves the hydrate until leaving the composition or choosing a different element', () => {
    const hydrate = lookup('CuSO4*5H2O')
    expect(gridEntry(hydrate)).toBe(element('Cu'))
    expect(currentElement(hydrate)).toBeNull()
    const oxygen = updateTable(hydrate, { type: 'select', element: element('O') })
    expect(currentElement(oxygen)).toBe(element('O'))
    expect(oxygen.formula?.atoms.get('O')).toBe(9)
    expect(oxygen.query).toBe(hydrate.query)
    expect(currentElement(updateTable(oxygen, { type: 'search', query: '' }))).toBe(element('O'))
    expect(updateTable(oxygen, { type: 'select', element: element('O'), standalone: true }).formula).toBeNull()
    expect(updateTable(oxygen, { type: 'select', element: element('Na') }).query).toBe('')
  })

  it('keeps pins through element lookups and color changes, clearing them for a formula', () => {
    const pinned = updateTable(lookup('Fe'), { type: 'pin' })
    const compared = updateTable(pinned, { type: 'search', query: 'Cu' })
    expect(compared.pinned).toBe(element('Fe'))
    const swapped = updateTable(compared, { type: 'swap' })
    expect(swapped.pinned).toBe(element('Cu'))
    expect(currentElement(swapped)).toBe(element('Fe'))
    const filtered = updateTable(swapped, { type: 'category', category: 'halogen' })
    expect(currentElement(filtered)?.category).toBe('halogen')
    const heat = updateTable(filtered, { type: 'heat', on: true })
    expect(heat.category).toBeNull()
    expect(heat.pinned).toBe(element('Cu'))
    expect(updateTable(heat, { type: 'search', query: 'H2O' }).pinned).toBeNull()
  })

  it('moves by position across gaps and down into both detached rows', () => {
    expect(gridNeighbour(element('H'), 'ArrowRight')).toBe(element('He'))
    expect(gridNeighbour(element('Be'), 'ArrowRight')).toBe(element('B'))
    expect(gridNeighbour(element('Fe'), 'ArrowUp')).toBeUndefined()
    expect(gridNeighbour(element('Y'), 'ArrowDown')).toBe(element('La'))
    expect(gridNeighbour(element('La'), 'ArrowDown')).toBe(element('Ac'))
    expect(gridNeighbour(element('Ac'), 'End')).toBe(element('Lr'))
    expect(gridNeighbour(element('Lr'), 'ArrowRight')).toBeUndefined()
    expect(gridNeighbour(element('Lr'), 'ArrowUp')).toBe(element('Lu'))
  })
})
