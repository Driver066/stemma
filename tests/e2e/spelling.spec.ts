import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, page, showPanel, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  '# Essay',
  '',
  'This is an exmaple of a sentence. We has two apples.',
  '',
  '这一节讨论 gradient decsent 的收敛性，中文不会被标出来。',
  '',
  'Let $x_1$ be the value of `np.gradiant` in [the notes](https://exmaple.com/speling).',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('essay.md')
const spelling = () => panel().locator('.cm-spell-mark')
const grammar = () => panel().locator('.cm-grammar-mark')
const right = () => page.locator('.side-bar[data-side="right"]')
const items = () => right().locator('.problems-panel .problem-item')

async function openNote(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'essay.md'), NOTE)
  await treeItem('essay.md').click()
  await panel().getByText('last line').click()
}

async function openSettings(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'Spelling and grammar' }).click()
}

test('marks misspelled English words and grammar, never Chinese, math, code or links, and lists them as problems', async () => {
  await openNote()
  // The checker starts on first use, which can take a moment.
  await expect(spelling()).toHaveText(['exmaple', 'decsent'], { timeout: 20_000 })
  await expect(grammar()).toHaveText(['has'])

  await showPanel('problems')
  await expect(items()).toHaveCount(3)
  await expect(items().nth(0).locator('.problem-message')).toHaveText('“exmaple” may be misspelled.')
  await expect(items().nth(0).locator('.problem-source')).toHaveText('Spelling')
  await expect(items().nth(1).locator('.problem-source')).toHaveText('Grammar')
  await expect(items().nth(2).locator('.problem-message')).toHaveText('“decsent” may be misspelled.')
})

test('checks English sentences beside Chinese but protects quotations and bibliographies', async () => {
  const doc = '作者补充。We has two apples. 原话是“We has two apples.”\n\n## References\n\nBohren. On colour.'
  await fs.writeFile(path.join(workspace, 'essay.md'), doc)
  await treeItem('essay.md').click()
  await expect(grammar()).toHaveText(['has'], { timeout: 20_000 })
  await expect(spelling()).toHaveCount(0)
  await grammar().hover()
  await page.locator('.cm-tooltip-lint').getByRole('button', { name: /have/ }).click()
  await expect(panel()).toContainText('作者补充。We have two apples. 原话是“We has two apples.”')
})

test('shows the same localized explanation on a mark and in Problems after switching languages', async () => {
  await openNote()
  await showPanel('problems')
  const problem = items().nth(1)
  await expect(problem).toContainText('The form of the verb', { timeout: 20_000 })
  await page.evaluate(() => window.stemma.settings.update({ language: 'zh-CN' }))
  const explanation = '动词的单复数形式要与作主语的代词一致。'
  await expect(problem).toContainText(explanation)
  await expect(problem.locator('.problem-source')).toHaveText('语法')
  await expect(items().first()).toContainText('「exmaple」 可能拼错了。')
  await grammar().first().hover()
  const card = page.locator('.cm-tooltip-lint')
  await expect(card.locator('.check-message')).toHaveText(explanation)
  await expect(card.locator('.check-preview del')).toHaveText('has')
  await expect(card.locator('.check-preview mark')).toHaveText('have')
  await card.getByRole('button', { name: '替换为 「have」' }).click()
  await expect(panel()).toContainText('We have two apples.')
})

test('positions the complete spelling card on its first appearance', async () => {
  await openNote()
  const word = spelling().first()
  await expect(word).toHaveText('exmaple', { timeout: 20_000 })

  // CodeMirror first mounts the tooltip off screen. Capture its first placement
  // before a resize can correct a measurement of an empty card.
  const placement = await panel().evaluateHandle((editor) => {
    let first: DOMRect | undefined
    const observer = new MutationObserver(() => {
      const box = editor.querySelector('.cm-tooltip-hover')?.getBoundingClientRect()
      if (!box || box.top < 0) return
      first = box
      observer.disconnect()
    })
    observer.observe(editor, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
    return () => first?.toJSON()
  })
  await word.hover()
  const tooltip = panel().locator('.cm-tooltip-hover')
  await expect(tooltip.locator('.check-preview').first()).toBeInViewport()
  const full = await tooltip.evaluate((el) => el.getBoundingClientRect().toJSON())
  expect(await placement.evaluate((read) => read())).toEqual(full)

  const mark = await word.boundingBox()
  const arrow = await tooltip.locator('.check-pointer').boundingBox()
  expect(Math.abs(arrow!.x + arrow!.width / 2 - (mark!.x + mark!.width / 2))).toBeLessThan(2)
})

test('previews alternatives in context and replaces just the chosen word by keyboard', async () => {
  await fs.writeFile(path.join(workspace, 'essay.md'), 'The modle fits.\n\nlast line')
  await treeItem('essay.md').click()
  await panel().getByText('last line').click()
  await expect(spelling()).toHaveText(['modle'], { timeout: 20_000 })
  await spelling().hover()
  const card = page.locator('.cm-tooltip-lint')
  await expect(card.locator('.check-preview')).toHaveText(['The mode fits.', 'The model fits.', 'The module fits.'])
  await expect(card).toBeInViewport()
  const box = await card.boundingBox()
  for (const choice of await card.locator('.check-choice').all()) {
    await choice.hover()
    await expect(choice).toHaveAttribute('data-current', '')
    expect(await card.boundingBox()).toEqual(box)
  }
  await card.locator('.check-head').hover()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(card.locator('[data-current] mark')).toHaveText('model')
  await page.keyboard.press('Enter')
  await expect(panel()).toContainText('The model fits.')
  await expect(card).toHaveCount(0)
})

test('replaces More suggestions with a choice under the pointer without moving the card', async () => {
  await fs.writeFile(path.join(workspace, 'essay.md'), '\n'.repeat(24) + 'The modle fits.\nIt is very unique.\n\nlast line' + '\n'.repeat(24))
  await treeItem('essay.md').click()
  await panel().getByText('last line').click()
  await expect(grammar()).toHaveText(['very unique'], { timeout: 20_000 })
  const card = panel().locator('.cm-tooltip-hover')
  await grammar().hover()
  await expect(card.locator('.check-choice')).toHaveCount(3)
  await expect(card).toBeInViewport()
  // Give the original card just enough space above the phrase. A taller
  // replacement used to flip it below and expose the previous line.
  const height = (await card.boundingBox())!.height
  await page.mouse.move(5, 5)
  await expect(card).toHaveCount(0)
  await grammar().evaluate((el, height) => {
    const top = document.querySelector('.title-bar')?.getBoundingClientRect().bottom ?? 0
    el.closest('.cm-scroller')!.scrollTop += el.getBoundingClientRect().top - top - height - 7
  }, height)
  await grammar().hover()
  await expect(card).toHaveClass(/cm-tooltip-above/)
  const before = await card.boundingBox()
  const more = (await card.getByRole('button', { name: 'More suggestions' }).boundingBox())!
  const x = more.x + more.width / 2, y = more.y + more.height / 2
  await page.mouse.click(x, y)
  await expect(card.locator('.check-choice')).toHaveCount(4)
  expect(await card.boundingBox()).toEqual(before)
  await page.mouse.move(x + 1, y)
  await expect(card.getByRole('button', { name: 'Replace with “unique”', exact: true })).toHaveAttribute('data-current', '')
  await page.mouse.click(x + 1, y)
  await expect(panel()).toContainText('The modle fits.')
  await expect(panel()).toContainText('It is unique.')
})

test('fixes a word from its card, and adds a word to the dictionary', async () => {
  await openNote()
  await expect(spelling()).toHaveCount(2, { timeout: 20_000 })

  await spelling().first().hover()
  const card = page.locator('.cm-tooltip-lint')
  await expect(card).toContainText('“exmaple” may be misspelled.')
  await expect(card.locator('.check-head')).toHaveCSS('color', 'rgb(229, 72, 77)')
  await card.getByRole('button', { name: 'Replace with “example”', exact: true }).click()
  await expect(panel()).toContainText('This is an example of a sentence.')
  await expect(spelling()).toHaveText(['decsent'])

  await spelling().first().hover()
  await page.locator('.cm-tooltip-lint').getByRole('button', { name: 'Add to dictionary' }).click()
  await expect.poll(async () => (await storedSettings()).spellWords).toEqual(['decsent'])
  await expect(spelling()).toHaveCount(0)
  await expect(grammar()).toHaveCount(1)
})

test('turns a kind of grammar suggestion off, and the checks off and on in the settings', async () => {
  await openNote()
  await expect(grammar()).toHaveCount(1, { timeout: 20_000 })
  await grammar().first().hover()
  const card = page.locator('.cm-tooltip-lint')
  await expect(card.locator('.check-head')).toHaveCSS('color', 'rgb(59, 130, 246)')
  await card.getByRole('button', { name: 'Turn off this kind' }).click()
  await expect(grammar()).toHaveCount(0)
  await expect.poll(async () => (await storedSettings()).grammarRulesOff).toEqual(['PronounVerbAgreement'])

  await openSettings()
  await page.getByRole('button', { name: 'Turn Pronoun verb agreement back on' }).click()
  await page.getByRole('switch', { name: 'Check spelling' }).uncheck()
  await expect.poll(async () => (await storedSettings()).spellCheck).toBe(false)
  await page.getByRole('tab', { name: 'essay.md' }).click()
  await expect(spelling()).toHaveCount(0)
  await expect(grammar()).toHaveCount(1)
})

test("checks the comments of code, not its names or strings, beside the code checker's marks", async () => {
  test.setTimeout(90_000)
  await fs.writeFile(
    path.join(workspace, 'code', 'stats.py'),
    [
      '# Retrun the averge of the valuez',
      'def averge_of(valuez):',
      '    label = "speling"',
      '    return sum(valuez) / len(valuez) + undefined_name',
      ''
    ].join('\n')
  )
  await treeItem('code').click()
  await treeItem('stats.py').click()
  const code = editor('code/stats.py')
  await expect(code.locator('.cm-spell-mark')).toHaveText(['Retrun'], { timeout: 20_000 })
  // Pyright's mark and the spelling mark stay side by side, whichever came last.
  const pyright = code.locator('.cm-lintRange:not(.cm-spell-mark):not(.cm-grammar-mark)')
  await expect(pyright).toHaveText(['undefined_name'], { timeout: 40_000 })
  await expect(code.locator('.cm-spell-mark')).toHaveText(['Retrun'])
  await code.locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' ')
  await expect(code.locator('.cm-spell-mark')).toHaveText(['Retrun'])
  await page.waitForTimeout(1500)
  await expect(pyright).toHaveText(['undefined_name'])
  await expect(code.locator('.cm-spell-mark')).toHaveText(['Retrun'])
})

test('corrects a comment in a quoted code block and respects the code comments switch', async () => {
  const doc = [
    'An exmaple. We has two apples.', '',
    '> ```python', '> # 中文 speling', '> label = "speling"', '> ```', '',
    '```cpp', '// Find the distnace using std::abs(x)', '```', '', 'last line'
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'essay.md'), doc)
  await treeItem('essay.md').click()
  await panel().getByText('last line').click()
  await expect(spelling()).toHaveText(['exmaple', 'speling', 'distnace'], { timeout: 20_000 })
  await expect(grammar()).toHaveText(['has'])
  await spelling().nth(1).hover()
  const suggestion = page.locator('.cm-tooltip-lint').getByRole('button', { name: 'Replace with “spelling”', exact: true })
  await expect(suggestion).toBeVisible()
  // Refresh the diagnostics while the card is open, as a late code check can do.
  await page.evaluate(() => window.stemma.settings.update({ grammarCheck: false }))
  await expect(grammar()).toHaveCount(0)
  await suggestion.click()
  await expect(panel()).toContainText('# 中文 spelling')
  await expect(panel()).toContainText('label = "speling"')
  await expect(spelling()).toHaveText(['exmaple', 'distnace'])
  await openSettings()
  await page.getByRole('switch', { name: 'Check comments in code' }).uncheck()
  await expect.poll(async () => (await storedSettings()).spellCheckCode).toBe(false)
  await page.getByRole('tab', { name: 'essay.md' }).click()
  await expect(spelling()).toHaveText(['exmaple'])
})

test('lists the spelling of a notebook by cell, and goes to it', async () => {
  const notebook = {
    cells: [
      {
        cell_type: 'markdown', id: 'intro', metadata: {},
        source: ['# Falling\n', '\n', 'The distnace an object falls.\n', '\n', '```python\n', '# The avergae speed\n', 'v = 1\n', '```']
      },
      {
        cell_type: 'code', execution_count: null, id: 'calc', metadata: {}, outputs: [],
        source: ['#np.mean(x)\n', '# graviy near the ground\n', 'g = 9.8']
      }
    ],
    metadata: { language_info: { name: 'python' } },
    nbformat: 4,
    nbformat_minor: 5
  }
  await fs.writeFile(path.join(workspace, 'falling.ipynb'), JSON.stringify(notebook))
  await treeItem('falling.ipynb').click()
  await expect(page.locator('.notebook-panel')).toBeVisible()
  await showPanel('problems')
  await expect(items()).toHaveCount(3, { timeout: 20_000 })
  await expect(items().nth(0)).toContainText('“distnace” may be misspelled.')
  await expect(items().nth(0)).toContainText('Cell 1')
  await expect(items().nth(1)).toContainText('“avergae” may be misspelled.')
  await expect(items().nth(1)).toContainText('Cell 1')
  await expect(items().nth(1)).toHaveAttribute('title', 'Line 6, column 7')
  await expect(items().nth(2)).toContainText('“graviy” may be misspelled.')
  await expect(items().nth(2)).toContainText('Cell 2')
  await page.evaluate(() => window.stemma.settings.update({ language: 'zh-CN' }))
  await expect(items().nth(0)).toContainText('「distnace」 可能拼错了。')
  await expect(items().nth(1)).toContainText('「avergae」 可能拼错了。')
  await expect(items().nth(2)).toContainText('「graviy」 可能拼错了。')
  await items().nth(1).click()
  // The text cell opens for editing, with the word selected and marked.
  const intro = page.locator('.nb-cell[data-cell="intro"] .cm-editor')
  await expect(intro).toBeVisible()
  await expect(intro.locator('.cm-spell-mark')).toHaveText(['distnace', 'avergae'], { timeout: 20_000 })
})

test("leaves another check's tooltip open when the spelling results come in", async () => {
  // Every check's marks are set together, and the spelling comes a moment after the others.
  // That used to close the tooltip of a chemistry mark by itself, with the pointer still on it.
  await fs.writeFile(path.join(workspace, 'chem.md'), 'Burning: $\\ce{C3H8 + O2 -> CO2 + H2O}$\n\nlast line\n')
  await treeItem('chem.md').click()
  const note = editor('chem.md')
  await note.getByText('last line').click()
  await note.getByText('Burning:').click()
  await page.keyboard.press('Home')
  for (let i = 0; i < 'Burning: $'.length + 2; i++) await page.keyboard.press('ArrowRight')
  const mark = note.locator('.cm-lintRange-warning').first()
  await expect(mark).toBeVisible()
  await mark.hover()
  const tooltip = page.locator('.cm-tooltip-lint')
  await expect(tooltip).toContainText('This equation is not balanced')
  await page.waitForTimeout(4000)
  await expect(tooltip).toContainText('This equation is not balanced')
})
