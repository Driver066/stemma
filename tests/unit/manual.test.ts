import { promises as fs } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  chapterHeadings,
  headingAnchor,
  manualLanguage,
  manualTarget,
  plainText,
  readChapter,
  searchManual,
  sortChapters
} from '../../src/shared/manual'
import type { ManualChapter, ManualLanguage } from '../../src/shared/manual'
import { findMarkdownLinks } from '../../src/shared/links'

const SOURCE = path.join(__dirname, '../../manual')
const LANGUAGES: ManualLanguage[] = ['en', 'zh-CN']

async function chaptersIn(language: ManualLanguage): Promise<ManualChapter[]> {
  const folder = path.join(SOURCE, language)
  const names = (await fs.readdir(folder)).filter((name) => name.endsWith('.md'))
  return sortChapters(await Promise.all(names.map(async (name) => readChapter(name, await fs.readFile(path.join(folder, name), 'utf8')))))
}

describe('the manual', () => {
  it('is in Chinese for a Chinese interface and in English for any other', () => {
    expect(manualLanguage('zh-CN')).toBe('zh-CN')
    expect(manualLanguage('zh')).toBe('zh-CN')
    expect(manualLanguage('en')).toBe('en')
    expect(manualLanguage('fr')).toBe('en')
  })

  it('reads a chapter’s title from its first line', () => {
    const chapter = readChapter('../manual/en/03-math.md', '# Math and snippets\r\n\r\nWrite $x$.\r\n')
    expect(chapter).toEqual({ id: '03-math', title: 'Math and snippets', text: '\nWrite $x$.\n' })
    expect(readChapter('x.md', 'No title').title).toBe('x')
  })

  it('sorts chapters by their numbers', () => {
    const chapters = ['10-b', '2-a', '01-c'].map((id) => readChapter(id, `# ${id}`))
    expect(sortChapters(chapters).map((chapter) => chapter.id)).toEqual(['01-c', '2-a', '10-b'])
  })

  it('makes anchors of headings in any script', () => {
    expect(headingAnchor('Tab stops')).toBe('tab-stops')
    expect(headingAnchor('把笔记导出为 PDF')).toBe('把笔记导出为-pdf')
    expect(headingAnchor('What `:=` means, and **why**')).toBe('what-means-and-why')
    expect(plainText('[Math](03-math.md) and `code`')).toBe('Math and code')
  })

  it('finds the headings outside code blocks', () => {
    const chapter = readChapter('a.md', '# A\n\n## One\n\n```\n# not a heading\n```\n\n### Two ##\n')
    expect(chapterHeadings(chapter)).toEqual([
      { level: 2, text: 'One', anchor: 'one' },
      { level: 3, text: 'Two', anchor: 'two' }
    ])
  })

  it('does not take a line that starts with a code span for a fence', () => {
    const text = '# A\n\n```` ```plot ```` blocks draw.\n\n````\n```plot\n# not a heading\n```\n````\n\n## After\n'
    expect(chapterHeadings(readChapter('a.md', text))).toEqual([{ level: 2, text: 'After', anchor: 'after' }])
  })

  it('follows links to chapters and their headings, and leaves others out', () => {
    expect(manualTarget('03-math.md#tab-stops', '01-start')).toEqual({ chapter: '03-math', anchor: 'tab-stops' })
    expect(manualTarget('03-math.md', '01-start')).toEqual({ chapter: '03-math', anchor: null })
    expect(manualTarget('#snippets', '03-math')).toEqual({ chapter: '03-math', anchor: 'snippets' })
    expect(manualTarget('15-pdf.md#%E6%8A%8A%E7%AC%94%E8%AE%B0%E5%AF%BC%E5%87%BA%E4%B8%BA-pdf', 'x')).toEqual({
      chapter: '15-pdf',
      anchor: '把笔记导出为-pdf'
    })
    expect(manualTarget('https://example.com', 'x')).toBeNull()
    expect(manualTarget('../sandbox/a.md', 'x')).toBeNull()
  })

  it('searches sections, those named for the words first', () => {
    const chapters = [
      readChapter('01-a.md', '# Start\n\nOpen a folder with the snippets.\n\n## Other\n\nNothing.\n'),
      readChapter('02-b.md', '# Math\n\nIntro.\n\n## Snippets\n\n| Type | Get |\n| --- | --- |\n| `mk` | inline math |\n')
    ]
    const hits = searchManual(chapters, 'Snippets')
    expect(hits.map((hit) => [hit.chapter, hit.heading])).toEqual([
      ['02-b', 'Snippets'],
      ['01-a', null]
    ])
    expect(hits[1].snippet).toEqual({ before: 'Open a folder with the ', match: 'snippets', after: '.' })
    expect(searchManual(chapters, 'inline mk').map((hit) => hit.anchor)).toEqual(['snippets'])
    expect(searchManual(chapters, '   ')).toEqual([])
  })

  for (const language of LANGUAGES) {
    it(`has chapters in ${language} whose links all lead somewhere`, async () => {
      const chapters = await chaptersIn(language)
      expect(chapters.length).toBeGreaterThan(10)
      const anchors = new Map(chapters.map((chapter) => [chapter.id, new Set(chapterHeadings(chapter).map((heading) => heading.anchor))]))
      for (const chapter of chapters) {
        expect(chapter.title, chapter.id).not.toBe(chapter.id)
        for (const heading of chapterHeadings(chapter)) {
          // Headings are matched with the page by their order, and their text is shown in the contents as it is.
          expect(heading.text, `${chapter.id}: ${heading.text}`).not.toMatch(/[$`*[\]]/)
        }
        for (const link of findMarkdownLinks(chapter.text)) {
          if (/^https?:/.test(link.address)) continue
          const target = manualTarget(link.address, chapter.id)
          expect(target, `${chapter.id}: ${link.address}`).not.toBeNull()
          expect(anchors.has(target!.chapter), `${chapter.id}: ${link.address}`).toBe(true)
          if (target!.anchor) expect(anchors.get(target!.chapter)!.has(target!.anchor), `${chapter.id}: ${link.address}`).toBe(true)
        }
      }
    })
  }

  it('has the same chapters in both languages', async () => {
    const [english, chinese] = await Promise.all(LANGUAGES.map(chaptersIn))
    expect(chinese.map((chapter) => chapter.id)).toEqual(english.map((chapter) => chapter.id))
  })
})
