import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { languageSupport } from '../../src/renderer/src/editor/languages'
import { moveTo, orderIssue, paragraphEdits, paragraphsOf, stepOrder } from '../../src/renderer/src/editor/paragraphs'

const extensions = await languageSupport('markdown')
const note = (doc: string) => EditorState.create({ doc, extensions })
const rows = (doc: string) => paragraphsOf(note(doc))

it('uses a complete first sentence with Unicode punctuation and English abbreviations', () => {
  const result = rows([
    '[^lin]: 林，访谈。下一句。',
    '他说：“到了！” 再回头。',
    'Dr. Smith paid **3.25** pounds.[^1] The rest.',
    'First line\ncontinues. Last.'
  ].join('\n\n'))
  expect(result[0].info).toEqual({ kind: 'footnote', label: 'lin' })
  expect(result.map((row) => row.summary)).toEqual(['林，访谈。', '他说：“到了！”', 'Dr. Smith paid 3.25 pounds.', 'First line continues.'])
})

it('keeps literal punctuation inside code and math, hides comments, and keeps code spans in the visible sentence', () => {
  const [row] = rows('Check `if (!ok)` %%secret!%% then $n!$ and [**run**](file.md). Next `skip`.')
  expect(row.summary).toBe('Check if (!ok) then n! and run.')
  expect(row.inlineCode?.map(({ from, to }) => row.summary.slice(from, to))).toEqual(['if (!ok)'])
  expect(rows('见 `n!`。下文。')[0].summary).toBe('见 n!。')
  expect(rows('`![[image.png]]` in a note.')[0].summary).toBe('![[image.png]] in a note.')
})

it('lists both heading styles at the written level without cutting off the title at punctuation', () => {
  const result = rows('# Why? **Proof**\n\n###### Six ##\n\nTitle\n===\n\nTwo %%hidden%% ^id\n---')
  expect(result.map((r) => r.info)).toEqual([1, 6, 1, 2].map((level) => ({ kind: 'heading', level })))
  expect(result.map((r) => r.summary)).toEqual(['Why? Proof', 'Six', 'Title', 'Two'])
})

it('keeps a callout together, uses its visible title or body and leaves nested quotes inside it', () => {
  const result = rows([
    '> [!exercise|custom]- **Do it!** Now %%event panel:outline%%\n> Ignore.\n> > [!tip] Inner',
    '> [!my-hint]+\n> Use [[path|this]]. Next.',
    '> [!note]',
    '> A quote. Next.'
  ].join('\n\n'))
  expect(result.map((r) => r.summary)).toEqual(['Do it! Now', 'Use this.', '', 'A quote.'])
  expect(result.map((r) => r.info)).toEqual([
    { kind: 'callout', name: 'exercise' }, { kind: 'callout', name: 'my-hint' },
    { kind: 'callout', name: 'note' }, { kind: 'quote' }
  ])
  expect(result[0].text).toContain('[!tip] Inner')
  expect(rows('> [!solution]\n> $$\n> x = 2\n> $$')[0].summary).toBe('x = 2')
  expect(rows('> [!tip]\n> - Start\n> - Finish')[0].summary).toBe('Start')
})

it('counts only top-level items and tasks and uses the first outstanding task', () => {
  const [tasks, ordered, mixed] = rows([
    '- [X] Done\n- [ ] Next\n  - [ ] Child\n- [ ] Later',
    '1) Install\n2) Run',
    '- [[a|Intro]]: long description\n- [x] More'
  ].join('\n\n'))
  expect(tasks).toMatchObject({ summary: 'Next', info: { kind: 'tasks', done: 1, count: 3 } })
  expect(ordered).toMatchObject({ summary: 'Install', info: { kind: 'ordered', count: 2 } })
  expect(mixed).toMatchObject({ summary: 'Intro', info: { kind: 'list', count: 2 } })
  expect(rows('- [x] One\n- [x] Two')[0]).toMatchObject({ summary: 'One', info: { done: 2 } })
})

it('counts empty columns, ignores escaped and nested bars, and falls back to data for blank headers', () => {
  const result = rows('| [[file|Name]] | $|x|$ | | A\\|B |\n|--|--|--|--|\n|1|2|3|4|\n\n| | |\n|---|---|\n|first|row|\n\nA | B\n--- | ---')
  expect(result[0]).toMatchObject({ summary: 'Name · |x| · A|B', info: { kind: 'table', columns: 4, rows: 1 } })
  expect(result[1]).toMatchObject({ summary: 'first · row', info: { columns: 2, rows: 1 } })
  expect(result[2]).toMatchObject({ summary: 'A · B', info: { columns: 2, rows: 0 } })
})

it('reads the first nonempty code line without interpreting Markdown and distinguishes C and C++', () => {
  const result = rows(['~~~{.python .numberLines}\n\nif not x:\n    print("!")\n~~~', '```c\n#include <stdio.h>\n```',
    '    a = 1\n    b = 2', '```\n```', '```cpp\nint main() {\n'].join('\n\n'))
  expect(result[0]).toMatchObject({ summary: 'if not x:', info: { language: 'Python', lines: 3, closed: true, preview: 'if not x:\n    print("!")' } })
  expect(result[1]).toMatchObject({ summary: '#include <stdio.h>', info: { language: 'C', lines: 1 } })
  expect(result[2]).toMatchObject({ summary: 'a = 1', info: { kind: 'code', language: '', lines: 2 } })
  expect(result[3]).toMatchObject({ summary: '', info: { lines: 0, closed: true } })
  expect(result[4]).toMatchObject({ summary: 'int main() {', info: { language: 'C++', lines: 1, closed: false } })
})

it('names virtual experiments even when the fence has no settings', () => {
  const [lab, code] = rows('~~~lab pendulum\n~~~\n\n~~~lab unknown\n~~~')
  expect(lab.info).toEqual({ kind: 'lab', experiment: 'pendulum' })
  expect(code.info.kind).toBe('code')
})

it('keeps meaningful names for embeds, math and markers and never copies hidden text into summaries', () => {
  const result = rows(['![[fig/ball.png|320]]', '![](a/flight%20path.png)', '![Alt|200](img.png)', '![[a.mol]]',
    '$$\nE=mc^2\n$$', '---', '%%secret%%', '<!--secret-->', '\\newpage', '^third-law'].join('\n\n'))
  expect(result.map((r) => r.summary)).toEqual(['ball.png', 'flight path.png', 'Alt', 'a.mol', 'E=mc^2', '', '', '', '', 'third-law'])
  expect(result.map((r) => r.info.kind)).toEqual(['image', 'image', 'image', 'structure', 'math', 'rule', 'comment', 'htmlComment', 'pageBreak', 'blockId'])
})

it('preflights the exact edit, blocking changed boundaries and identifying only genuine list merges', () => {
  const check = (source: string, order: number[]) => {
    const state = note(source)
    const before = paragraphsOf(state)
    expect(before).toHaveLength(order.length)
    const issue = orderIssue(state, before, order, paragraphEdits(source, before, order))
    expect(state.doc.toString()).toBe(source)
    return issue
  }
  expect(check('First.\n\n---\n\nLast.\n', [1, 0, 2])).toBe('frontMatter')
  expect(check('First.\n\n```js\ncode\n', [1, 0])).toBe('boundary')
  expect(check('First.\n\n```js\ncode\n```\n', [1, 0])).toBeNull()
  expect(check('<center>\nText\n</center>\n\nMore.', [2, 0, 1, 3])).toBe('center')
  expect(check('- A\n\nText\n\n- B\n', [0, 2, 1])).toBe('mergeLists')
  expect(check('1. A\n\nText\n\n1. B\n', [0, 2, 1])).toBe('mergeLists')
  expect(check('- A\n\nText\n\n* B\n', [0, 2, 1])).toBeNull()
  expect(check('---\ntags: [a]\n---\n# Title\nFirst.\n\nSecond.\n', [1, 2, 0])).toBeNull()
})

it('moves a selection as a group on drop, and one step per run with the arrows', () => {
  const ids = [0, 1, 2, 3, 4]
  const picked = new Set([1, 3])
  expect(moveTo(ids, picked, 5)).toEqual([0, 2, 4, 1, 3])
  expect(moveTo(ids, picked, 0)).toEqual([1, 3, 0, 2, 4])
  expect(stepOrder(ids, picked, -1)).toEqual([1, 0, 3, 2, 4])
  expect(stepOrder(ids, picked, 1)).toEqual([0, 2, 1, 4, 3])
  expect(stepOrder(ids, new Set([1, 2]), 1)).toEqual([0, 3, 1, 2, 4])
  expect(paragraphEdits('', [], [])).toEqual([])
})
