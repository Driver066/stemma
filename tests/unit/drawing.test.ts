import { compressToBase64 } from 'lz-string'
import { describe, expect, it } from 'vitest'
import {
  drawingName,
  drawingText,
  embeddedTarget,
  emptyDrawing,
  isDrawing,
  isEmptyScene,
  isObsidianDrawing,
  parseDrawing,
  parseScene,
  serializeScene,
  writeDrawing,
  embeddedFormula,
  formulaEntry
} from '../../src/shared/drawing'
import { previewKind } from '../../src/shared/filePreview'
import { resolveWikiTarget, wikiTargetFor } from '../../src/shared/links'

const box = { id: 'box', type: 'rectangle', x: 0, y: 0, width: 10, height: 10, isDeleted: false }
const word = { id: 'word', type: 'text', x: 0, y: 0, text: 'mass\nm', originalText: 'mass m', isDeleted: false }
const gone = { id: 'gone', type: 'rectangle', isDeleted: true }
const picture = { id: 'pic', type: 'image', fileId: 'f1', isDeleted: false }
const file = { id: 'f1', mimeType: 'image/png', dataURL: 'data:image/png;base64,AAAA', created: 1 }

const sceneJson = (elements: unknown[], files: object = {}): string =>
  JSON.stringify({ type: 'excalidraw', version: 2, source: 'test', elements, appState: { viewBackgroundColor: '#fff', zoom: { value: 2 } }, files })

function obsidian(json: string, { compressed = true, hidden = false } = {}): string {
  return [
    '---',
    '',
    'excalidraw-plugin: parsed',
    'tags: [excalidraw]',
    '',
    '---',
    '==⚠  Switch to EXCALIDRAW VIEW in the MORE OPTIONS menu of this document. ⚠==',
    '',
    'A note written above the drawing.',
    '',
    hidden ? '%%' : '',
    '# Excalidraw Data',
    '',
    '## Text Elements',
    'old text ^word',
    '',
    '## Element Links',
    'box: [[Newton]]',
    '',
    '## Embedded Files',
    'f1: [[block.png]]',
    'f2: $$\\int_0^1 f$$',
    '',
    ...(hidden ? [] : ['%%']),
    '## Drawing',
    compressed ? '```compressed-json' : '```json',
    compressed ? compressToBase64(json).replace(/(.{256})/g, '$1\n\n') : json,
    '```',
    '%%',
    ''
  ].join('\n')
}

describe('drawing files', () => {
  it('are known by their extension, Obsidian’s included', () => {
    expect(isDrawing('a/Sketch.excalidraw')).toBe(true)
    expect(isDrawing('Lever.excalidraw.md')).toBe(true)
    expect(isDrawing('notes.md')).toBe(false)
    expect(isObsidianDrawing('Lever.excalidraw.md')).toBe(true)
    expect(isObsidianDrawing('Sketch.excalidraw')).toBe(false)
    // A link preview shows the picture, not the note.
    expect(previewKind('Lever.excalidraw.md')).toBe('drawing')
  })

  it('are found by the name Obsidian links them by, without .md', () => {
    const files = ['Lever.excalidraw.md', 'notes/hw.md']
    expect(resolveWikiTarget('Lever.excalidraw', 'notes/hw.md', files)).toBe('Lever.excalidraw.md')
    expect(wikiTargetFor('Lever.excalidraw.md', files)).toBe('Lever.excalidraw')
  })

  it('get names as Obsidian’s plugin gives them', () => {
    expect(drawingName(new Date(2026, 11, 12, 9, 5, 7))).toBe('Drawing 20261212090507.excalidraw')
  })
})

describe('Excalidraw’s JSON', () => {
  it('reads a scene, leaving out what is not an element', () => {
    const scene = parseScene(sceneJson([box, 3, word], { f1: file, bad: { id: 'bad' } }))
    expect(scene.elements.map((element) => element.id)).toEqual(['box', 'word'])
    expect(Object.keys(scene.files)).toEqual(['f1'])
    expect(() => parseScene('{"type":"other"}')).toThrow()
  })

  it('writes the elements still on the board, the pictures they use and the settings worth keeping', () => {
    const text = serializeScene({ elements: [box, gone, picture], appState: { viewBackgroundColor: '#fff', zoom: 2, gridModeEnabled: true }, files: { f1: file, unused: { ...file, id: 'unused' } } })
    const data = JSON.parse(text) as { type: string; elements: { id: string }[]; appState: object; files: object }
    expect(data.type).toBe('excalidraw')
    expect(data.elements.map((element) => element.id)).toEqual(['box', 'pic'])
    expect(data.appState).toEqual({ viewBackgroundColor: '#fff', gridModeEnabled: true })
    expect(Object.keys(data.files)).toEqual(['f1'])
  })

  it('takes an empty file for an empty drawing', () => {
    expect(isEmptyScene(parseDrawing('new.excalidraw', '').scene)).toBe(true)
    expect(isEmptyScene(parseDrawing('new.excalidraw', emptyDrawing()).scene)).toBe(true)
    expect(isEmptyScene({ elements: [gone], appState: {}, files: {} })).toBe(true)
    expect(isEmptyScene({ elements: [box], appState: {}, files: {} })).toBe(false)
  })

  it('gives the text written on the board', () => {
    expect(drawingText({ elements: [box, word], appState: {}, files: {} })).toBe('mass m')
  })
})

describe('Obsidian’s .excalidraw.md', () => {
  it('reads the drawing, compressed or not, and the pictures kept as files of the vault', () => {
    for (const compressed of [true, false]) {
      const document = parseDrawing('Lever.excalidraw.md', obsidian(sceneJson([box, word]), { compressed }))
      expect(document.kind).toBe('obsidian')
      expect(document.scene.elements.map((element) => element.id)).toEqual(['box', 'word'])
      expect(document.obsidian?.compressed).toBe(compressed)
      expect(document.obsidian?.embedded).toEqual([
        { id: 'f1', written: '[[block.png]]' },
        { id: 'f2', written: '$$\\int_0^1 f$$' }
      ])
      expect(document.obsidian?.elementLinks).toEqual(['box: [[Newton]]'])
      expect(document.obsidian?.before).toContain('A note written above the drawing.')
    }
    expect(() => parseDrawing('Plain.excalidraw.md', '# Just a note\n')).toThrow()
  })

  it('names the vault file of an embedded picture', () => {
    expect(embeddedTarget('[[block.png]]')).toBe('block.png')
    expect(embeddedTarget('[[pics/block.png|100%]]')).toBe('pics/block.png')
    expect(embeddedTarget('$$\\int f$$')).toBeNull()
  })

  it('writes back what it read: the note around it, the text elements, links, embedded files and compression', () => {
    const text = obsidian(sceneJson([box, word], { f1: file }))
    const document = parseDrawing('Lever.excalidraw.md', text)
    const written = writeDrawing(document, { ...document.scene, files: { f1: file } })
    expect(written.startsWith('---\n\nexcalidraw-plugin: parsed\ntags: [excalidraw]\n\n---\n==⚠  Switch to EXCALIDRAW VIEW')).toBe(true)
    expect(written).toContain('A note written above the drawing.\n\n# Excalidraw Data\n\n## Text Elements\nmass m ^word\n\n## Element Links\nbox: [[Newton]]\n\n## Embedded Files\nf1: [[block.png]]\nf2: $$\\int_0^1 f$$\n\n%%\n## Drawing\n```compressed-json\n')
    expect(written.endsWith('```\n%%\n')).toBe(true)

    // Read again, it is the same drawing; the vault's picture stays out of the JSON.
    const again = parseDrawing('Lever.excalidraw.md', written)
    expect(again.scene.elements.map((element) => element.id)).toEqual(['box', 'word'])
    expect(again.scene.files).toEqual({})
    expect(again.obsidian?.embedded).toEqual(document.obsidian?.embedded)
    expect(writeDrawing(again, again.scene)).toBe(written)
  })

  it('keeps all the data hidden when it was, and names pictures newly saved as files', () => {
    const document = parseDrawing('Lever.excalidraw.md', obsidian(sceneJson([box]), { compressed: false, hidden: true }))
    expect(document.obsidian?.allHidden).toBe(true)
    const written = writeDrawing(document, { ...document.scene, elements: [box, picture], files: { f9: { ...file, id: 'f9' } } }, [{ id: 'f9', written: '[[Pasted Image.png]]' }])
    expect(written).toContain('A note written above the drawing.\n\n%%\n# Excalidraw Data')
    expect(written).toContain('f9: [[Pasted Image.png]]\n')
    expect(written).toContain('\n## Drawing\n```json\n')
    expect(written).not.toContain('\n%%\n## Drawing')
    expect(written).not.toContain('data:image/png')
  })

  it('keeps what is written below the drawing', () => {
    const below = '\n## Observations\n\nThe lever balances at 2 m.\n'
    const text = obsidian(sceneJson([box]), { compressed: false }) + below
    const document = parseDrawing('Lever.excalidraw.md', text)
    const written = writeDrawing(document, { ...document.scene, elements: [box, word] })
    expect(written.endsWith('```\n%%\n' + below)).toBe(true)
    expect(writeDrawing(parseDrawing('Lever.excalidraw.md', written), parseDrawing('Lever.excalidraw.md', written).scene)).toBe(written)
  })

  it('reads a drawing written with Windows line ends', () => {
    for (const compressed of [true, false]) {
      const text = obsidian(sceneJson([box, word]), { compressed, hidden: true }).replace(/\n/g, '\r\n')
      const document = parseDrawing('Lever.excalidraw.md', text)
      expect(document.scene.elements.map((element) => element.id)).toEqual(['box', 'word'])
      expect(document.obsidian?.allHidden).toBe(true)
      expect(document.obsidian?.embedded.map((entry) => entry.id)).toEqual(['f1', 'f2'])
      const written = writeDrawing(document, document.scene)
      expect(written.match(/^# Excalidraw Data/gm)).toHaveLength(1)
      expect(written.match(/^%%/gm)).toHaveLength(2)
      expect(written).toContain('A note written above the drawing.')
      expect(written).not.toContain('\n%%\n## Drawing')
    }
  })
})

describe('formulas on Obsidian drawings', () => {
  it('retires an original formula only after the last copy changes, preserving undo and unrelated entries', () => {
    const first = { ...picture, fileId: 'f2' }
    const second = { ...first, id: 'copy' }
    const text = obsidian(sceneJson([first, second])).replace('## Embedded Files', '## Embedded Files\nother: $$x$$')
    const document = parseDrawing('a.excalidraw.md', text)
    const edited = { ...first, fileId: 'f3' }
    const save = (elements: typeof first[]) => {
      const added = elements.some((item) => item.fileId === 'f3') ? [{ id: 'f3', written: formulaEntry('y') }] : []
      const saved = writeDrawing(document, { ...document.scene, elements }, added)
      return parseDrawing('a.excalidraw.md', saved).obsidian!.embedded.map(({ id }) => id)
    }
    expect(save([edited, second])).toEqual(['other', 'f1', 'f2', 'f3'])
    expect(save([edited, { ...second, isDeleted: true }])).toEqual(['other', 'f1', 'f3'])
    expect(save([first, second])).toEqual(['other', 'f1', 'f2'])
  })

  it('reads the LaTeX of a formula entry, and writes one as the plugin does', () => {
    expect(embeddedFormula('$$\\int_0^1 x\\,dx$$')).toBe('\\int_0^1 x\\,dx')
    expect(embeddedFormula(' $E = mc^2$ ')).toBe('E = mc^2')
    expect(embeddedFormula('[[a.png]]')).toBeNull()
    expect(embeddedFormula('$$ $$')).toBeNull()
    expect(formulaEntry(' a+b ')).toBe('$$a+b$$')
  })

  it('keeps a formula of several lines when the drawing is read and written again', () => {
    const tex = '\\begin{align}\na &= b \\\\\nc: d &= e\n\\end{align}'
    const document = parseDrawing('a.excalidraw.md', obsidian(sceneJson([box])))
    const written = writeDrawing(document, document.scene, [{ id: 'f3', written: formulaEntry(tex) }])
    const again = parseDrawing('a.excalidraw.md', written)
    const embedded = again.obsidian?.embedded ?? []
    const entry = embedded.find((file) => file.id === 'f3')
    expect(entry && embeddedFormula(entry.written)).toBe(tex)
    expect(embedded.map((file) => file.id)).toEqual(['f1', 'f2', 'f3'])
    expect(writeDrawing(again, again.scene)).toBe(written)
  })
})
