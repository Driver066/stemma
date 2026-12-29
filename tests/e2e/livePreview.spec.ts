import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, editor, launch, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  '---',
  'title: "MATH 5520H · Midterm 2"',
  'tags:',
  '  - midterm',
  '  - review',
  'exam_date: 2026-11-13',
  '---',
  '',
  '**第一条：分数大部分在证明上。**M01P07 的 243 分',
  '',
  '- [x] 准确说出定义',
  '- [ ] 证明的骨架',
  '- 一个圆点',
  '',
  '---',
  '',
  '| 项目 | 内容 |',
  '| --- | --- |',
  '| 日期 | $x^2$ |',
  '',
  '> [!note] 考试',
  '> | 项目 | 内容 |',
  '> | --- | --- |',
  '> | 分值 | 1700 |',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('note.md')

async function openNote(text = NOTE): Promise<void> {
  await fs.writeFile(path.join(workspace, 'note.md'), text)
  await treeItem('note.md').click()
  await panel().getByText('last line').click()
}

test('shows front matter as properties, and bold next to Chinese punctuation', async () => {
  await openNote()
  const properties = panel().locator('.cm-properties')
  await expect(properties).toBeVisible()
  await expect(properties.locator('.cm-property-key')).toHaveText(['title', 'tags', 'exam_date'])
  await expect(properties.locator('.cm-property-chip')).toHaveText(['#midterm', '#review'])
  await expect(panel().locator('.cm-content')).not.toContainText('exam_date: 2026')
  // No heading was made of the YAML.
  await expect(panel().locator('.cm-content')).not.toContainText('---')

  // The bold ends at its closing marks, which are hidden.
  const bold = panel().locator('.cm-line', { hasText: 'M01P07' })
  await expect(bold).toHaveText('第一条：分数大部分在证明上。M01P07 的 243 分')

  // A press on the properties shows the YAML to edit.
  await properties.click()
  await expect(panel().locator('.cm-content')).toContainText('exam_date: 2026-11-13')
})

test('shows tasks as boxes that a click ticks, bullets as dots and rules as lines', async () => {
  await openNote()
  const boxes = panel().locator('.cm-task-box')
  await expect(boxes).toHaveCount(2)
  await expect(boxes.first()).toBeChecked()
  await expect(boxes.nth(1)).not.toBeChecked()
  await expect(panel().locator('.cm-list-bullet')).toHaveCount(1)
  await expect(panel().locator('.cm-line', { hasText: '准确说出定义' })).toHaveText('准确说出定义')
  await expect(panel().locator('.cm-hr')).toHaveCount(1)

  await boxes.nth(1).click()
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('- [x] 证明的骨架')
})

test('shows page break labels and reveals the original marker for editing', async () => {
  const note = 'first\n\\pagebreak\n\\newpage\n<div style="page-break-before: always;"></div>\nlast line\n'
  await openNote(note)
  const labels = panel().locator('.cm-block-label')
  await expect(labels).toHaveText(['Page break', 'Page break', 'Page break'])
  await labels.first().click()
  await expect(panel().locator('.cm-block-marker')).toHaveText('\\pagebreak')
  await expect(labels).toHaveCount(2)
  await panel().getByText('last line').click()
  await expect(labels).toHaveCount(3)
  expect(await readFile('note.md')).toBe(note)
})

test('shows tables, in callouts too, and edits their cells in place', async () => {
  await openNote()
  const tables = panel().locator('.cm-table-preview table')
  await expect(tables).toHaveCount(2)
  await expect(tables.first().locator('th')).toHaveText(['项目', '内容'])
  await expect(tables.first().locator('.katex')).toHaveCount(1)
  // The one in the callout sits in the callout's box.
  await expect(panel().locator('.cm-callout-frame .cm-table-preview td')).toHaveText(['分值', '1700'])

  // A press on a cell edits it, and the table stays a table (tables.spec.ts has more).
  await tables.first().locator('td').first().click()
  await expect(panel().locator('.cm-table-cell-active .cm-editor')).toHaveCount(1)
  await expect(panel().locator('.cm-line', { hasText: '| 日期 |' })).toHaveCount(0)
  await expect(tables).toHaveCount(2)

  // In the callout too, once the first table is left and drawn as it was.
  await page.keyboard.press('Escape')
  await expect(panel().locator('.cm-table-cell-active')).toHaveCount(0)
  await panel().locator('.cm-callout-frame .cm-table-preview td').last().click()
  await expect(panel().locator('.cm-callout-frame .cm-table-cell-active .cm-editor')).toHaveCount(1)
  await page.keyboard.press('End')
  await page.keyboard.type('0')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('> | 分值 | 17000 |')
  await expect(tables).toHaveCount(2)
})

test('adds table rows and moves between cells, and continues quotes', async () => {
  await openNote('last line\n')
  await panel().locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('| a | b |')
  await page.keyboard.press('Enter')
  // The delimiter row came by itself; the cursor is in the first cell of a new row.
  await page.keyboard.type('1')
  await page.keyboard.press('Tab')
  await page.keyboard.type('2')
  await page.keyboard.press('Tab')
  await page.keyboard.type('3')
  await page.keyboard.press('Enter')
  // Enter on an empty row ends the table.
  await page.keyboard.press('Enter')
  await page.keyboard.type('> quoted')
  await page.keyboard.press('Enter')
  await page.keyboard.type('more')
  // Tab and Enter lined the columns up, as Advanced Tables does.
  await expect
    .poll(() => readFile('note.md'), { timeout: 5000 })
    .toBe('last line\n\n| a   | b   |\n| --- | --- |\n| 1   | 2   |\n| 3   |     |\n> quoted\n> more')
})

test('completes a table header below text in a callout and keeps typing in the first cell', async () => {
  await openNote('> [!info] 常用单位\n> 写在这里：\n\nlast line\n')
  await panel().getByText('写在这里：', { exact: false }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('| 这是一个表 | 正确的 |')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('长度')
  // Wait for the editor to commit the inserted text to its table model
  // before moving the selection. macOS may still be composing this input.
  await expect.poll(() => readFile('note.md')).toMatch(/> \| 长度 +\| +\|/)
  await page.keyboard.press('Tab')
  await page.keyboard.type('m')
  await panel().getByText('last line').click()
  const grid = panel().locator('.cm-callout-frame .cm-table-preview')
  await expect(grid.locator('th')).toHaveText(['这是一个表', '正确的'])
  await expect(grid.locator('td')).toHaveText(['长度', 'm'])
  await expect.poll(() => readFile('note.md')).toMatch(
    /^> \[!info\] 常用单位\n> 写在这里：\n> \| 这是一个表 +\| 正确的 +\|\n> \| -+ \| -+ \|\n> \| 长度 +\| m +\|\n\nlast line/
  )
})

test('keeps nested quote prefixes on new table rows without completing code as a table', async () => {
  await openNote('> > | A | B |\n\n> ```text\n> | sample | code |\n> ```\n\nlast line\n')
  await panel().getByText('sample', { exact: false }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('more')
  await panel().getByText('| A | B |', { exact: false }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('1')
  await expect.poll(() => readFile('note.md')).toContain(
    '> > | A | B |\n> > | --- | --- |\n> > | 1 |  |\n\n> ```text\n> | sample | code |\n> more\n> ```'
  )
})

test('keeps formulas with bars, as in $|x|$, in their cell', async () => {
  await openNote(
    [
      '| 名称 | 公式 |',
      '| --- | --- |',
      '| 绝对值 | $|x|$ |',
      '| 范数 | $\\|v\\|$ |',
      '',
      '> [!note] 集合',
      '> | 名称 | 公式 |',
      '> | --- | --- |',
      '> | 单位圆盘 | $\\{z \\mid |z| < 1\\}$ |',
      '',
      'last line',
      ''
    ].join('\n')
  )
  const tables = panel().locator('.cm-table-preview table')
  await expect(tables).toHaveCount(2)
  await expect(tables.first().locator('tr')).toHaveCount(3)
  for (const row of await tables.locator('tr').all()) await expect(row.locator('th, td')).toHaveCount(2)
  await expect(tables.locator('.katex')).toHaveCount(3)
  await expect(tables.locator('.katex-error')).toHaveCount(0)

  // Tab goes from a name to its formula, the whole of it.
  await tables.first().locator('td').first().click()
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('$|x|$')
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('范数')
})

test('keeps line numbers beside their lines under properties and when the text changes size', async () => {
  await app.close()
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(path.join(base, 'user-data', 'settings.json'), JSON.stringify({ noteLineNumbers: true }))
  await launch()
  await openNote(
    [
      '---',
      'tags: [physics5680, midterm2, practice]',
      '---',
      '# Midterm 2 Practice',
      '',
      'Choose the best answer. 在每题的“你的答案”后面写字母，写完告诉我。',
      '',
      '## Question 1',
      'A. Each vector has to be learned with gradient descent.',
      '',
      'last line',
      ''
    ].join('\n')
  )
  await expect(panel().locator('.cm-properties')).toBeVisible()

  /** How far each line number sits from the top of its line, in pixels. */
  const offsets = () =>
    panel().evaluate((element) => {
      const numbers = [...element.querySelectorAll<HTMLElement>('.cm-lineNumbers .cm-gutterElement')]
      const lines = [...element.querySelectorAll<HTMLElement>('.cm-line')]
      return (
        [
          ['4', 'Midterm'],
          ['6', 'Choose'],
          ['9', 'A. Each'],
          ['11', 'last line']
        ] as const
      ).map(([number, text]) => {
        const gutter = numbers.find((candidate) => candidate.textContent === number)
        const line = lines.find((candidate) => candidate.textContent?.startsWith(text))
        if (!gutter || !line) return NaN
        return Math.round(gutter.getBoundingClientRect().top - line.getBoundingClientRect().top)
      })
    })
  const aligned = [0, 0, 0, 0]
  await expect.poll(offsets).toEqual(aligned)

  // The settings change these while the note stays open beside them.
  const setVariable = (name: string, value: string) =>
    page.evaluate(([name, value]) => document.documentElement.style.setProperty(name, value), [name, value])
  await setVariable('--editor-font-size', '21px')
  await expect.poll(offsets).toEqual(aligned)
  await setVariable('--note-width', '360px')
  await expect.poll(offsets).toEqual(aligned)
})

test('sizes code in a heading with the heading, as code is sized with the text', async () => {
  await openNote(['# Heading with `code`', '', '### Smaller `code`', '', 'Body with `code`', '', 'last line', ''].join('\n'))
  /** The font size of the code on a line, over that of the words before it. */
  const ratio = (start: string) =>
    panel().evaluate((element, start) => {
      const line = [...element.querySelectorAll<HTMLElement>('.cm-line')].find((each) => each.textContent?.startsWith(start))
      if (!line) return NaN
      const spans = [...line.querySelectorAll<HTMLElement>('span')]
      const words = spans.find((span) => span.textContent?.startsWith(start))
      const code = spans.find((span) => span.textContent === 'code')
      if (!words || !code) return NaN
      return Math.round((parseFloat(getComputedStyle(code).fontSize) / parseFloat(getComputedStyle(words).fontSize)) * 100) / 100
    }, start)
  /** The font size of the code on a line, in pixels. */
  const codeSize = (start: string) =>
    panel().evaluate((element, start) => {
      const line = [...element.querySelectorAll<HTMLElement>('.cm-line')].find((each) => each.textContent?.startsWith(start))
      const code = line && [...line.querySelectorAll<HTMLElement>('span')].find((span) => span.textContent === 'code')
      return code ? parseFloat(getComputedStyle(code).fontSize) : NaN
    }, start)
  await expect.poll(() => ratio('Heading with')).toBe(0.92)
  await expect.poll(() => ratio('Smaller')).toBe(0.92)
  const body = await codeSize('Body with')
  expect(await codeSize('Heading with')).toBeCloseTo(body * 1.6, 0)
  expect(await codeSize('Smaller')).toBeCloseTo(body * 1.15, 0)
})
