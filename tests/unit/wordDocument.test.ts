import AdmZip from 'adm-zip'
import { expect, it } from 'vitest'
import { wordDocument, wordIssues } from '../../src/main/wordDocument'
import { DEFAULT_PDF_EXPORT } from '../../src/shared/pdfExport'

const context = { note: 'essay.md', files: ['essay.md'], picture: async () => null }

it('exports a manuscript with native headings, numbering, footnotes, tables, links and equations', async () => {
  const source = [
    '---\nauthor: hidden\n---\n# 旧渡口',
    '%%hidden%% **Bold** *emphasis* <u>line</u> ~~strike~~ [archive](https://example.org/) [^a]',
    '> An interview.',
    '1. First\n2. Second',
    '| 名称 | 年份 |\n| --- | --- |\n| 渡口 | 1949 |',
    'A formula $x_1^2 = \\frac{1}{\\sqrt{y}}$ and a second note^[Inline source].',
    '~~~py\nprint(1)\n~~~',
    '[^a]: *Ferry archive*, 1952.'
  ].join('\n\n')
  const { data, warnings } = await wordDocument(source, { ...DEFAULT_PDF_EXPORT, font: 'serif', fontSize: 12 }, context)
  expect(warnings).toBe(0)
  const zip = new AdmZip(data)
  const body = zip.readAsText('word/document.xml')
  expect(body).not.toContain('hidden')
  for (const tag of ['Heading1', '旧渡口', '<w:b/', '<w:i/', '<w:u ', '<w:strike', '<w:hyperlink', '<w:numPr>',
    '<w:tbl>', '<w:footnoteReference', '<m:oMath>', '<m:sSubSup>', '<m:f>', '<m:rad>', 'print(1)']) expect(body).toContain(tag)
  const notes = zip.readAsText('word/footnotes.xml')
  expect(notes).toContain('Ferry archive')
  expect(notes).toContain('Inline source')
  expect(zip.readAsText('word/styles.xml')).toContain('Times New Roman')
  expect(zip.readAsText('word/_rels/document.xml.rels')).toContain('https://example.org/')
})

it('leaves unsupported formulas and missing pictures visible and reports them', async () => {
  const { data, warnings } = await wordDocument('![Portrait](gone.png) and $\\invalidMacro{x}$', DEFAULT_PDF_EXPORT, context)
  expect(warnings).toBe(2)
  const xml = new AdmZip(data).readAsText('word/document.xml')
  expect(xml).toContain('Portrait')
  expect(xml).toContain('\\invalidMacro{x}')
})

it('keeps meaningful math variants and page breaks between consecutive lines', async () => {
  const source = 'First\n\\newpage\nSecond $\\mathbf{x}$ and $\\mathbb{R}$'
  const { data, warnings } = await wordDocument(source, DEFAULT_PDF_EXPORT, context)
  const body = new AdmZip(data).readAsText('word/document.xml')
  expect(body).toContain('w:type="page"')
  expect(body).not.toContain('\\newpage')
  expect(body).toContain('<m:sty m:val="b"')
  expect(body).toContain('<m:scr m:val="double-struck"')
  expect(warnings).toBe(0)
})

it('reports the original lines of fallbacks, including in tables and after hidden lines', async () => {
  const source = [
    '---', 'title: sample', '---', '%%skip', 'me%%', 'First', '![lost](absent.png)', '',
    '$$\\overbrace{a+b}^{n}$$', '',
    '| Problem |', '| --- |', '| $\\invalid{x}$ |'
  ].join('\r\n')
  const issues = await wordIssues(source, DEFAULT_PDF_EXPORT, context)
  expect(issues.map(({ kind, line }) => [kind, line])).toEqual([['image', 7], ['equation', 9], ['equation', 13]])
  expect((await wordDocument(source, DEFAULT_PDF_EXPORT, context)).warnings).toBe(issues.length)
})

it('keeps headings with text, repeats table headings and preserves column alignment', async () => {
  const source = '# Sample\n\n| Center | Right |\n| :--: | --: |\n| A | 23 |\n\n~~~\ncode\n~~~'
  const { data } = await wordDocument(source, DEFAULT_PDF_EXPORT, context)
  const zip = new AdmZip(data)
  const body = zip.readAsText('word/document.xml')
  for (const tag of ['<w:tblHeader', '<w:cantSplit', 'w:val="center"', 'w:val="right"', 'Courier New']) expect(body).toContain(tag)
  expect(zip.readAsText('word/styles.xml')).toMatch(/styleId="Heading1"[^]*?<w:keepNext/)
})

it('uses editable Office Math rows, growing delimiters, styled runs and limits', async () => {
  const source = [
    '$$A = \\begin{pmatrix}1&0\\\\0&\\frac{2}{3}\\end{pmatrix}$$',
    '$$f(x)=\\begin{cases}x & x>0\\\\0 & \\text{otherwise}\\end{cases}$$',
    '$$\\sum_{k=1}^{n} k^2 + \\vec{v} + \\binom{n}{k}$$'
  ].join('\n\n')
  const { data, warnings } = await wordDocument(source, DEFAULT_PDF_EXPORT, context)
  expect(warnings).toBe(0)
  const xml = new AdmZip(data).readAsText('word/document.xml')
  expect(xml.match(/<m:mr>/g)).toHaveLength(4)
  for (const element of ['<m:begChr m:val="("', '<m:endChr m:val=")"', '<m:begChr m:val="{"',
    '<m:endChr m:val=""', '<m:limLow>', '<m:limUpp>', '<m:acc>', '<m:nor', 'noBar', '<m:f>']) expect(xml).toContain(element)
  expect(xml).not.toContain('\\begin')
})

it('counts literal newlines inside inline code and math before the next warning', async () => {
  const source = 'Text $x\n+y$ ![lost](missing.png)\n' + '\x60code\nspan\x60 $\\invalid{x}$'
  const issues = await wordIssues(source, DEFAULT_PDF_EXPORT, context)
  expect(issues.map((issue) => issue.line)).toEqual([2, 4])
})
