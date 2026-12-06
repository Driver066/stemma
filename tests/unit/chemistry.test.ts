import { describe, expect, it } from 'vitest'
import { checkChemistry, checkReaction } from '../../src/shared/chemistry/check'
import {
  cellOf,
  configurationLatex,
  ELEMENTS,
  elementBySymbol,
  fullConfiguration,
  groundLevelLatex,
  massText,
  valenceElectrons
} from '../../src/shared/chemistry/element'
import { atomsOf, composition, hillFormula, molarMass, parseSpecies } from '../../src/shared/chemistry/formula'
import { balance, chemGroups, imbalance, parseReaction, withCounts } from '../../src/shared/chemistry/reaction'
import { searchElements } from '../../src/shared/chemistry/search'
import { parseUnitValue } from '../../src/shared/formulas/unitTable'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'
import { noteToTex } from '../../src/shared/texExport'
import katex from '../../src/renderer/src/katex'

function atoms(formula: string): Record<string, number> | null {
  const read = atomsOf(formula)
  return read ? Object.fromEntries(read) : null
}

function mass(formula: string): number {
  const species = parseSpecies(formula)
  if (!species) throw new Error(`cannot read ${formula}`)
  return Number(molarMass(species.atoms).toFixed(3))
}

describe('elements', () => {
  it('has all 118, in order, each in its own place in the table', () => {
    expect(ELEMENTS).toHaveLength(118)
    ELEMENTS.forEach((element, index) => expect(element.number).toBe(index + 1))
    const places = new Set(ELEMENTS.map((element) => JSON.stringify(cellOf(element))))
    expect(places.size).toBe(118)
    expect(cellOf(elementBySymbol('Fe')!)).toEqual({ row: 4, column: 8 })
    expect(cellOf(elementBySymbol('Ce')!)).toEqual({ row: 9, column: 4 })
    expect(cellOf(elementBySymbol('Lr')!)).toEqual({ row: 10, column: 17 })
  })

  it('knows weights, names and configurations', () => {
    const iron = elementBySymbol('Fe')!
    expect(iron.mass).toBe(55.845)
    expect(iron.name).toEqual({ en: 'Iron', zh: '铁' })
    expect(iron.configuration).toBe('[Ar] 3d6 4s2')
    expect(iron.groundLevel).toBe('5D4')
    expect(iron.oxidationStates).toEqual(expect.arrayContaining([2, 3]))
    expect(massText(elementBySymbol('Tc')!)).toBe('[98]')
    expect(massText(elementBySymbol('U')!)).toBe('238.02891')
    expect(elementBySymbol('Cl')!.electronegativity).toBe(3.16)
  })

  it('writes configurations and terms in LaTeX', () => {
    expect(configurationLatex('[Ar] 3d6 4s2')).toBe('[\\mathrm{Ar}]\\,3d^{6}\\,4s^{2}')
    expect(groundLevelLatex('4S°3/2')).toBe('{}^{4}\\mathrm{S}^{\\circ}_{3/2}')
    expect(fullConfiguration('[Ne] 3s2 3p4')).toBe('1s2 2s2 2p6 3s2 3p4')
    expect(valenceElectrons(elementBySymbol('S')!)).toBe(6)
    expect(valenceElectrons(elementBySymbol('Fe')!)).toBeNull()
    // Every configuration and term typesets.
    for (const element of ELEMENTS) {
      expect(() => katex.renderToString(configurationLatex(element.configuration), { throwOnError: true })).not.toThrow()
      if (element.groundLevel) expect(groundLevelLatex(element.groundLevel)).not.toBe('')
    }
  })

  it('finds elements by symbol, number, name and pinyin', () => {
    expect(searchElements('fe')[0].symbol).toBe('Fe')
    expect(searchElements('26')[0].symbol).toBe('Fe')
    expect(searchElements('铁')[0].symbol).toBe('Fe')
    expect(searchElements('iron')[0].symbol).toBe('Fe')
    expect(searchElements('sodium')[0].symbol).toBe('Na')
    expect(searchElements('na')[0].symbol).toBe('Na')
  })
})

describe('formulas', () => {
  it('reads formulas as mhchem writes them', () => {
    expect(atoms('H2O')).toEqual({ H: 2, O: 1 })
    expect(atoms('Ca(OH)2')).toEqual({ Ca: 1, O: 2, H: 2 })
    expect(atoms('[Cu(NH3)4]')).toEqual({ Cu: 1, N: 4, H: 12 })
    expect(atoms('CuSO4*5H2O')).toEqual({ Cu: 1, S: 1, O: 9, H: 10 })
    expect(atoms('CuSO4.5H2O')).toEqual({ Cu: 1, S: 1, O: 9, H: 10 })
    expect(atoms('CH2=CH2')).toEqual({ C: 2, H: 4 })
    expect(atoms('Co')).toEqual({ Co: 1 })
    expect(atoms('CO')).toEqual({ C: 1, O: 1 })
    expect(atoms('H_{2}O')).toEqual({ H: 2, O: 1 })
  })

  it('gives up on what it cannot read for certain', () => {
    expect(parseSpecies('R-OH')).toBeNull()
    expect(parseSpecies('(C2H4)_n')).toBeNull()
    expect(parseSpecies('Xy2')).toBeNull()
    expect(parseSpecies('water')).toBeNull()
  })

  it('reads counts, charges and states', () => {
    const water = parseSpecies('2H2O(l)')!
    expect(water.coefficient).toEqual({ num: 2n, den: 1n })
    expect(water.charge).toBe(0)
    expect(parseSpecies('1/2 O2')!.coefficient).toEqual({ num: 1n, den: 2n })
    expect(parseSpecies('SO4^{2-}')!.charge).toBe(-2)
    expect(parseSpecies('Fe^3+')!.charge).toBe(3)
    expect(parseSpecies('NH4+')!.charge).toBe(1)
    expect(parseSpecies('OH-')!.charge).toBe(-1)
    expect(parseSpecies('Fe^{III}')!.charge).toBe(0)
    const electron = parseSpecies('e-')!
    expect(electron.electron).toBe(true)
    expect(electron.charge).toBe(-1)
  })

  it('works out molar masses and composition', () => {
    expect(mass('H2O')).toBe(18.015)
    expect(mass('NaCl')).toBe(58.44)
    expect(mass('CuSO4*5H2O')).toBe(249.677)
    expect(mass('C6H12O6')).toBe(180.156)
    const parts = composition(atomsOf('H2O')!)
    expect(parts.map((part) => part.symbol)).toEqual(['H', 'O'])
    expect(parts[1].fraction).toBeCloseTo(0.888, 3)
    expect(hillFormula(atomsOf('CH3CH2OH')!)).toBe('C2H6O')
  })

  it('knows a written isotope, whose mass is not the element\'s', () => {
    expect(parseSpecies('^{14}C')?.isotope).toBe(true)
    expect(parseSpecies('^{235}_{92}U')?.isotope).toBe(true)
    expect(parseSpecies('CO2')?.isotope).toBe(false)
  })
})

describe('reactions', () => {
  function sides(text: string) {
    const reaction = parseReaction(text)
    if (!reaction) throw new Error(`cannot read ${text}`)
    return reaction.sides
  }

  it('reads reactions with the arrows of mhchem', () => {
    const reaction = parseReaction('2H2 + O2 ->[\\Delta] 2H2O')!
    expect(reaction.sides.map((side) => side.length)).toEqual([2, 1])
    expect(reaction.arrows[0]).toMatchObject({ text: '->[\\Delta]', conditions: true })
    expect(parseReaction('N2 + 3H2 <=> 2NH3')!.arrows[0].text).toBe('<=>')
    // Light and heat are not species; a gas and a precipitate are marked after their formula.
    expect(sides('2AgCl ->[] 2Ag + Cl2 ^ + hv')[1]).toHaveLength(2)
    expect(sides('Ag+ + Cl- -> AgCl v')[0].map((species) => species.charge)).toEqual([1, -1])
    expect(parseReaction('H2O')).toBeNull()
    expect(parseReaction('A -> B')).toBeNull()
  })

  it('finds what does not balance', () => {
    expect(imbalance(...(sides('2H2 + O2 -> 2H2O') as [never, never]))).toBeNull()
    expect(imbalance(...(sides('H2 + O2 -> H2O') as [never, never]))).toEqual({
      atoms: [{ symbol: 'O', left: 2, right: 1 }],
      charge: null
    })
    expect(imbalance(...(sides('Fe^{3+} + e- -> Fe^{2+}') as [never, never]))).toBeNull()
    expect(imbalance(...(sides('Fe^{3+} -> Fe^{2+}') as [never, never]))).toEqual({
      atoms: [],
      charge: { left: 3, right: 2 }
    })
  })

  it('balances equations, redox ones too', () => {
    const balanced = (text: string): string => {
      const [left, right] = sides(text)
      const counts = balance(left, right)
      return counts ? withCounts(text, [...left, ...right], counts) : 'none'
    }
    expect(balanced('H2 + O2 -> H2O')).toBe('2H2 + O2 -> 2H2O')
    expect(balanced('C3H8 + O2 -> CO2 + H2O')).toBe('C3H8 + 5O2 -> 3CO2 + 4H2O')
    expect(balanced('MnO4- + Fe^{2+} + H+ -> Mn^{2+} + Fe^{3+} + H2O')).toBe(
      'MnO4- + 5Fe^{2+} + 8H+ -> Mn^{2+} + 5Fe^{3+} + 4H2O'
    )
    // Counts already written are replaced, and 1 is left out.
    expect(balanced('2 Al + 2 O2 -> Al2O3')).toBe('4 Al + 3 O2 -> 2Al2O3')
    expect(balanced('3H2 -> 2O2')).toBe('none')
  })

  it('finds the \\ce{} and \\pu{} of a formula', () => {
    expect(chemGroups('n(\\ce{H2O}) = \\pu{2 mol} + \\ce{ {a} }')).toEqual([
      { command: 'ce', text: 'H2O', from: 6, to: 9 },
      { command: 'pu', text: '2 mol', from: 18, to: 23 },
      { command: 'ce', text: ' {a} ', from: 31, to: 36 }
    ])
  })
})

describe('the check of a note', () => {
  const item = (latex: string, ignored = false) => ({ latex, from: 10, section: 0, given: false, ignored, display: false })

  it('marks an unbalanced reaction and offers the balanced one', () => {
    const [finding] = checkChemistry([item('\\ce{H2 + O2 -> H2O}')])
    expect(finding).toMatchObject({ from: 14, to: 28, balanced: '2H2 + O2 -> 2H2O' })
  })

  it('leaves alone what is right, ignored, or not an equation', () => {
    expect(checkChemistry([item('\\ce{2H2 + O2 -> 2H2O}')])).toEqual([])
    expect(checkChemistry([item('\\ce{H2 + O2 -> H2O}', true)])).toEqual([])
    // An organic step with reagents over the arrow.
    expect(checkReaction('CH3CH2OH ->[KMnO4] CH3COOH')).toBeNull()
    // A decomposition with heat is checked.
    expect(checkReaction('KClO3 ->[\\Delta] KCl + O2')?.balanced).toBe('2KClO3 ->[\\Delta] 2KCl + 3O2')
    // A chain of steps, and what cannot be read, are not.
    expect(checkReaction('A -> B -> C')).toBeNull()
    expect(checkReaction('R-OH + HBr -> R-Br')).toBeNull()
    expect(checkChemistry([item('\\pu{25 mL}')])).toEqual([])
    // A nuclear reaction does not keep its elements.
    expect(checkReaction('^{238}_{92}U -> ^{234}_{90}Th + ^{4}_{2}He')).toBeNull()
  })

  it('balances by changing the counts alone, so a quote around the reaction stays', () => {
    // The note's math, as it is checked, has spaces where the quote's > are.
    const finding = checkReaction('2 Al + O2\n  -> Al2O3')!
    expect(finding.edits).toEqual([
      { from: 0, to: 2, insert: '4 ' },
      { from: 7, to: 7, insert: '3' },
      { from: 15, to: 15, insert: '2' }
    ])
  })
})

describe('units of chemistry', () => {
  it('reads prefixed and chemical units', () => {
    expect(parseUnitValue('kJ/mol').factor).toBe(1000)
    expect(parseUnitValue('mL').factor).toBeCloseTo(1e-6)
    expect(parseUnitValue('M').dimension).toEqual(parseUnitValue('mol/m^3').dimension)
    expect(parseUnitValue('atm').factor).toBe(101325)
    expect(parseUnitValue('L*atm/(mol*K)').factor).toBeCloseTo(101.325)
    expect(parseUnitValue('cm^-1').factor).toBeCloseTo(100)
    // Names that are more often something else stay unknown.
    expect(() => parseUnitValue('pH')).toThrow()
    expect(() => parseUnitValue('dV')).toThrow()
  })
})

describe('typesetting and export', () => {
  it('typesets mhchem', () => {
    const html = katex.renderToString('\\ce{2H2 + O2 -> 2H2O}', { throwOnError: true })
    expect(html).toContain('katex')
  })

  it('loads mhchem in an exported LaTeX file that uses it', () => {
    const context = { notePath: 'hw.md', files: [], calloutTitle: (kind: string) => kind }
    const tex = noteToTex('Water: $\\ce{H2O}$', DEFAULT_TEX_PROFILES[0], context)
    expect(tex).toContain('\\usepackage[version=4]{mhchem}')
    expect(noteToTex('No chemistry: $x$', DEFAULT_TEX_PROFILES[0], context)).not.toContain('mhchem')
    // A profile that loads it among other packages keeps its own load.
    const grouped = { ...DEFAULT_TEX_PROFILES[0], preamble: '\\usepackage{amsmath,mhchem}' }
    expect(noteToTex('Water: $\\ce{H2O}$', grouped, context)).not.toContain('[version=4]{mhchem}')
  })
})
