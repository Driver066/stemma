import { describe, expect, it } from 'vitest'
import { ICON_NAMES, iconFor } from '../../src/renderer/src/components/FileIcon'
import { isImage, isStructureFile } from '../../src/shared/links'

describe('iconFor', () => {
  it('gives every chemical structure file the structure icon, and reactions their own', () => {
    for (const name of ['a.ket', 'a.mol', 'a.sdf', 'a.cdxml', 'a.CDX', 'a.smi']) {
      expect(iconFor(name)).toEqual({ color: 'green', glyph: 'molecule' })
    }
    expect(iconFor('esterification.rxn').glyph).toBe('reaction')
  })

  it('has an icon of its own for every file a viewer or the structure editor opens', () => {
    for (const extension of ['ket', 'mol', 'rxn', 'sdf', 'cdxml', 'cdx', 'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'avif', 'ico', 'pdf', 'ipynb']) {
      const name = `a.${extension}`
      expect(ICON_NAMES.extensions, extension).toContain(extension)
      if (isImage(name)) expect(['image', 'vector']).toContain(iconFor(name).glyph)
      if (isStructureFile(name)) expect(['molecule', 'reaction']).toContain(iconFor(name).glyph)
    }
  })

  it('tells notebooks and Mathematica files apart', () => {
    expect(iconFor('lab.ipynb').glyph).toBe('jupyter')
    expect(iconFor('week03.nb')).toEqual({ color: 'red', glyph: 'mathematica' })
    expect(iconFor('plot.wl').label).toBe('wl')
    expect(iconFor('run.wls').label).toBe('wl')
  })

  it('knows files by their whole name or a longer ending', () => {
    expect(iconFor('Makefile').glyph).toBe('build')
    expect(iconFor('CMakeLists.txt').glyph).toBe('build')
    expect(iconFor('.gitignore').glyph).toBe('git')
    expect(iconFor('a.out').glyph).toBe('binary')
    expect(iconFor('hw.synctex.gz')).toEqual({ color: 'gray', label: 'TeX' })
    expect(iconFor('notes.tar.gz').glyph).toBe('archive')
    expect(iconFor('Drawing.excalidraw.md').glyph).toBe('drawing')
    // An ending alone is not a name with that ending.
    expect(iconFor('.excalidraw.md').glyph).toBe('markdown')
  })

  it('keeps the labels of code files and marks C++ with pluses', () => {
    expect(iconFor('main.py')).toEqual({ color: 'yellow', label: 'Py' })
    expect(iconFor('solver.cpp')).toEqual({ color: 'blue', label: 'C', plus: true })
    expect(iconFor('solver.hpp')).toEqual({ color: 'purple', label: 'H', plus: true })
    expect(iconFor('hw.tex')).toEqual({ color: 'teal', label: 'TeX' })
  })

  it('falls back to a blank page, also for inherited names', () => {
    expect(iconFor('unknown.qqq').glyph).toBe('page')
    expect(iconFor('noextension').glyph).toBe('page')
    expect(iconFor('a.constructor').glyph).toBe('page')
    expect(iconFor('constructor').glyph).toBe('page')
  })
})
