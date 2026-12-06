import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PDF_EXPORT,
  marginTemplate,
  normalizePdfExport,
  paperSize,
  printLayout
} from '../../src/shared/pdfExport'
import { DEFAULT_SETTINGS, normalizeSettings } from '../../src/shared/settings'
import { propertiesTable, renderNote } from '../../src/renderer/src/print/renderNote'

describe('the choices for export to PDF', () => {
  it('gives the defaults for anything that is not an object', () => {
    for (const raw of [undefined, null, 'A4', 3, []]) expect(normalizePdfExport(raw)).toEqual(DEFAULT_PDF_EXPORT)
  })

  it('keeps valid choices and drops invalid ones', () => {
    const choices = normalizePdfExport({
      pageSize: 'Letter',
      landscape: true,
      margin: 'custom',
      customMargins: { top: 10, right: 'wide', bottom: 500, left: 12.26 },
      scale: 5,
      font: 'comic',
      fontSize: 12.3,
      header: 'a\nb',
      footer: 42,
      pageBreak: 'h2',
      css: 'h1 { color: red }'
    })
    expect(choices).toMatchObject({
      pageSize: 'Letter',
      landscape: true,
      margin: 'custom',
      customMargins: { top: 10, right: DEFAULT_PDF_EXPORT.customMargins.right, bottom: 80, left: 12.5 },
      scale: 50,
      font: 'sans',
      fontSize: 12.5,
      header: 'a b',
      footer: DEFAULT_PDF_EXPORT.footer,
      pageBreak: 'h2',
      css: 'h1 { color: red }'
    })
  })

  it('is part of the settings, kept when the settings do not mention it', () => {
    const settings = normalizeSettings({ pdfExport: { pageSize: 'A5' } })
    expect(settings.pdfExport.pageSize).toBe('A5')
    expect(normalizeSettings({ fontSize: 18 }, settings).pdfExport.pageSize).toBe('A5')
    expect(DEFAULT_SETTINGS.pdfExport).toEqual(DEFAULT_PDF_EXPORT)
  })

  it('turns the paper for landscape and gives Electron inches', () => {
    const choices = normalizePdfExport({ pageSize: 'A4', landscape: true, margin: 'narrow', scale: 80 })
    expect(paperSize(choices)).toEqual({ width: 297, height: 210 })
    const layout = printLayout(choices)
    expect(layout.pageSize.width).toBeCloseTo(297 / 25.4)
    expect(layout.margins.top).toBeCloseTo(12 / 25.4)
    expect(layout.scale).toBe(0.8)
    expect(layout.landscape).toBe(false)
    const custom = normalizePdfExport({ pageSize: 'custom', customWidth: 100, customHeight: 2000 })
    expect(paperSize(custom)).toEqual({ width: 100, height: 1000 })
  })
})

describe('the header and the footer', () => {
  const fill = { title: 'HW <1>', date: '2026/12/5' }
  const sides = { left: 17, right: 17 }

  it('prints nothing for an empty line', () => {
    expect(marginTemplate('  ', fill, sides)).toBeNull()
  })

  it('fills in the title, the date and the page numbers, escaped', () => {
    const html = marginTemplate('{title} — {page} of {pages}, {date}', fill, sides)!
    expect(html).toContain('HW &lt;1&gt; — <span class="pageNumber"></span> of <span class="totalPages"></span>, 2026/12/5')
    expect(html).toContain('text-align:center')
  })

  it('splits into left, middle and right at |', () => {
    const html = marginTemplate('{title}||{date}', fill, sides)!
    const cells = [...html.matchAll(/text-align:(\w+)[^>]*>([^<]*)</g)].map((match) => [match[1], match[2]])
    expect(cells).toEqual([
      ['left', 'HW &lt;1&gt;'],
      ['center', ''],
      ['right', '2026/12/5']
    ])
  })
})

describe('what the export prints besides the note', () => {
  const context = {
    notePath: 'hw.md',
    files: ['hw.md'],
    calloutLook: () => ({ color: 'blue', icon: 'M0 0' }),
    calloutTitle: (kind: string) => kind
  }

  it('starts a new page at \\newpage, \\pagebreak and a page-break div', () => {
    const html = renderNote(
      'one\n\n\\newpage\n\ntwo\n\n\\pagebreak\n\nmore\n\n<div style="page-break-after: always;"></div>\n\nthree\n',
      context
    )
    expect(html.match(/<div class="page-break"><\/div>/g)).toHaveLength(3)
    expect(html).not.toContain('newpage')
    expect(html).not.toContain('pagebreak')
    expect(html).toContain('<p>three</p>')
  })

  it('starts a new page at a marker line inside a paragraph', () => {
    const html = renderNote('first\n\\newpage\nsecond\n', context)
    expect(html).toBe('<p>first</p>\n<div class="page-break"></div>\n<p>second</p>\n')
  })

  it('leaves \\newpage inside a line alone', () => {
    expect(renderNote('see \\newpage here\n', context)).not.toContain('page-break')
  })

  it('shows the front matter as a table', () => {
    const html = propertiesTable('---\ncourse: PHYSICS 2300\ntags: [hw, "<b>"]\ndue: 2026-12-05\n---\nbody')
    expect(html).toContain('<th>course</th><td>PHYSICS 2300</td>')
    expect(html).toContain('<th>tags</th><td>hw, &lt;b&gt;</td>')
    expect(html).toContain('<th>due</th><td>2026-12-05</td>')
    expect(propertiesTable('no front matter')).toBe('')
    expect(propertiesTable('---\n: [bad\n---\n')).toBe('')
  })
})
