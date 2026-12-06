import { describe, expect, it } from 'vitest'
import { isSmilesFence, readSmilesBlock } from '../../src/shared/chemistry/smiles'
import { isBinaryStructure, isStructureFile, structureName } from '../../src/shared/links'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import type { RenderContext } from '../../src/renderer/src/print/renderNote'

describe('SMILES blocks', () => {
  it('knows its fence, with or without settings after it', () => {
    expect(isSmilesFence('smiles')).toBe(true)
    expect(isSmilesFence(' SMILES {width=200}')).toBe(true)
    expect(isSmilesFence('smi')).toBe(false)
    expect(isSmilesFence('python')).toBe(false)
  })

  it('reads a structure on each line, with its name, and leaves out notes and empty lines', () => {
    expect(readSmilesBlock('CCO ethanol\n\n# alcohols\n  CC(C)O   isopropyl alcohol  \nc1ccccc1')).toEqual([
      { smiles: 'CCO', name: 'ethanol', reaction: false },
      { smiles: 'CC(C)O', name: 'isopropyl alcohol', reaction: false },
      { smiles: 'c1ccccc1', name: '', reaction: false }
    ])
  })

  it('tells reactions apart', () => {
    expect(readSmilesBlock('CC=O.[H][H]>>CCO reduction')[0]).toEqual({ smiles: 'CC=O.[H][H]>>CCO', name: 'reduction', reaction: true })
  })
})

describe('structure files', () => {
  it('knows the formats the editor opens, and which are binary', () => {
    for (const name of ['a.ket', 'a.mol', 'a.rxn', 'a.sdf', 'a.cdxml', 'A.CDX']) expect(isStructureFile(name)).toBe(true)
    expect(isStructureFile('a.md')).toBe(false)
    expect(isStructureFile('a.smi')).toBe(false)
    expect(isBinaryStructure('a.cdx')).toBe(true)
    expect(isBinaryStructure('a.cdxml')).toBe(false)
  })

  it('names a new structure by when it was made', () => {
    expect(structureName(new Date(2026, 11, 6, 9, 4, 7), 'ket')).toBe('Structure 20261206090407.ket')
  })
})

describe('structures in a printed note', () => {
  const context: RenderContext = {
    notePath: 'chem/hw.md',
    files: ['chem/hw.md', 'chem/aspirin.cdxml'],
    calloutLook: () => ({ color: 'blue', icon: 'M0 0' }),
    calloutTitle: (kind) => kind
  }

  it('leaves a place for the picture of an embedded structure file, at its size', () => {
    expect(renderNote('![[aspirin.cdxml|200]]', context)).toContain(
      '<img class="structure-picture" data-structure-file="chem/aspirin.cdxml" alt="aspirin.cdxml" style="width:200px">'
    )
    expect(renderNote('![aspirin](aspirin.cdxml)', context)).toContain('data-structure-file="chem/aspirin.cdxml" alt="aspirin"')
  })

  it('makes a figure for each line of a SMILES block', () => {
    const html = renderNote('```smiles\nCCO ethanol\nC<O\n```\n', context)
    expect(html).toContain('<img class="structure-picture" data-smiles="CCO" alt="ethanol"><figcaption>ethanol</figcaption>')
    expect(html).toContain('data-smiles="C&lt;O" alt="C&lt;O"')
    expect(html).not.toContain('<pre>')
  })
})
