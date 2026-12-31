import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('shares the first dictionary load between requests and keeps the answers separate', async () => {
  const entries = await page.evaluate(() => Promise.all(
    ['happy', 'running', 'zzzzzznotaword', 'happy'].map((word) => window.stemma.dictionary.lookUp(word))
  ))
  expect(entries.map((entry) => entry?.word ?? null)).toEqual(['happy', 'run', null, 'happy'])
  expect(entries[0]).toEqual(entries[3])
})

/** Sends a command of the menu bar, as its item or its keys do. */
async function command(name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, wanted) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', wanted)
  }, name)
}

async function open(name: string, content: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), content)
  await treeItem(name).click()
  await expect(editor(name).locator('.cm-content')).toBeFocused()
}

/** Puts the cursor just after `text` in the note's editor, with a click there. */
async function cursorAfter(name: string, text: string): Promise<void> {
  const point = await editor(name).evaluate((panel, wanted) => {
    const walker = document.createTreeWalker(panel.querySelector('.cm-content')!, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const index = node.textContent!.indexOf(wanted)
      if (index === -1) continue
      const range = document.createRange()
      range.setStart(node, index + wanted.length)
      range.setEnd(node, index + wanted.length)
      const box = range.getBoundingClientRect()
      return { x: box.left, y: box.top + box.height / 2 }
    }
    return null
  }, text)
  if (!point) throw new Error(`No “${text}” in ${name}`)
  await page.mouse.click(point.x, point.y)
}

test('shows a word’s senses and synonyms, and puts one in its place', async () => {
  await open('essay.md', 'The ending was happy for everyone.\n')
  await cursorAfter('essay.md', 'hap')
  await command('show-synonyms')
  const card = page.locator('.cm-dictionary-card')
  await expect(card).toBeVisible()
  await expect(card.locator('.cm-dictionary-word')).toHaveText('happy')
  await expect(card).toContainText('enjoying or showing or marked by joy or pleasure')
  await card.getByRole('button', { name: 'blissful', exact: true }).click()
  await expect(card).toHaveCount(0)
  await expect.poll(() => readFile('essay.md')).toBe('The ending was blissful for everyone.\n')

  // An inflected word is found under its dictionary form; Escape closes the card.
  await open('verbs.md', 'She was running late.\n')
  await cursorAfter('verbs.md', 'runn')
  await command('show-synonyms')
  await expect(card.locator('.cm-dictionary-word')).toHaveText('run')
  await expect(card.locator('.cm-dictionary-form')).toContainText('running')
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
})

test('shows the words of a note against the goal its front matter sets', async () => {
  await open('goal.md', '---\nword-goal: 10\nword-limit: 12\n---\nOne two three $x^2 + y^2$ four.\n')
  const goal = page.locator('.status-goal')
  // Math counts, unless the settings or the note say not to.
  await expect(goal).toHaveText('8 / 10–12 words')
  await expect(goal).toHaveAttribute('data-state', 'under')
  await cursorAfter('goal.md', 'four.')
  await page.keyboard.type(' Five six.')
  await expect(goal).toHaveText('10 / 10–12 words')
  await expect(goal).toHaveAttribute('data-state', 'reached')
  await page.keyboard.type(' Seven eight nine.')
  await expect(goal).toHaveAttribute('data-state', 'over')

  // Math left out, as the note says; and a page goal, estimated.
  await open('pages.md', '---\npage-goal: 2\nwords-per-page: 4\nword-count-skip: [math]\n---\nOne two three $x^2 + y^2$ four.\n')
  await expect(page.locator('.status-goal')).toHaveText('about 1 / 2 pages')
})

test('counts footnotes separately, applies defaults and honors the current note’s override', async () => {
  const total = page.locator('.status-words')
  const details = page.locator('.status-word-details')
  const named = '城市[^a]记忆。[^a]\n\n[^a]: 访谈记录，第2页。\n'
  await open('named.md', '---\nword-limit: 12\n---\n' + named)
  await expect(total).toHaveText('11 / 12 words at most')
  await total.hover()
  await expect(details).toBeVisible()
  await expect(details.locator('b')).toHaveText(['4 words', '7 words'])
  await expect(details).toContainText('1 word remaining')
  await page.evaluate(() => window.stemma.settings.update({ wordCountSkip: ['footnotes'] }))
  await expect(total).toHaveText('4 / 12 words at most')
  await page.locator('.status-word-count').focus()
  await expect(details).toBeVisible()
  await expect(details).toContainText('Footnotes (excluded)')
  await page.keyboard.press('Escape')
  await expect(details).toBeHidden()

  await open('inline.md', '---\nword-count-skip: []\n---\n城市记忆。^[访谈记录，第2页。]\n')
  await expect(total).toHaveText('11 words')
  await total.hover()
  await expect(details.locator('b')).toHaveText(['4 words', '7 words'])
  await page.evaluate(() => window.stemma.settings.update({ wordCountSkip: [] }))
  await open('body.md', '---\n字数不计: [脚注]\n---\n' + named)
  await expect(total).toHaveText('4 words')
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+a' : 'Control+a')
  await expect(total).toHaveText('4 selected')
})

test('reads a note aloud, or says why it cannot', async () => {
  await open('read.md', 'First sentence here. Second one $E = mc^2$ follows.\n')
  await cursorAfter('read.md', 'First')
  await command('read-aloud')
  // Machines without voices, as CI's Linux, say so; others read, and stop when asked.
  const reading = page.locator('.status-reading')
  const notice = page.locator('.app-notice')
  await expect(reading.or(notice)).toBeVisible()
  if (await reading.isVisible()) {
    await expect(editor('read.md').locator('.cm-reading-sentence')).toBeVisible()
    await reading.click()
    await expect(reading).toHaveCount(0)
    await expect(editor('read.md').locator('.cm-reading-sentence')).toHaveCount(0)
  } else {
    await expect(notice).toContainText('no voice')
  }
})

test('raises powers in the calculator while keeping the original input and full result', async () => {
  await command('show-draft-calculator')
  const bar = page.locator('.drafts')
  const input = bar.locator('.calc-input')
  const last = bar.locator('.calc-entry').last()
  for (const expression of ['m = 2', 'v = 3', '1/2 m v^2']) {
    await input.fill(expression)
    await input.press('Enter')
  }
  await expect(last.locator('.calc-entry-input .mfrac')).toBeVisible()
  await expect(last.locator('.calc-entry-input .msupsub')).toHaveText('2')
  await expect(last.locator('.calc-entry-value')).toHaveText('= 9')
  await last.locator('.calc-entry-input').click()
  await expect(input).toHaveValue('1/2 m v^2')

  await input.fill('h*c')
  await expect(bar.locator('.calc-preview-value sup')).toHaveText('−25')
  await input.press('Enter')
  const result = last.locator('.calc-entry-value')
  const power = result.locator('sup')
  await expect(power).toHaveText('−25')
  await expect(power).toHaveCSS('white-space', 'nowrap')
  expect(await power.evaluate((el) => parseFloat(getComputedStyle(el).fontSize) < parseFloat(getComputedStyle(el.parentElement!).fontSize))).toBe(true)
  await result.click()
  await expect(input).toHaveValue(String(6.62607015e-34 * 299792458))

  // Replacing the recalled value immediately must keep the new selection intact.
  await input.fill('2^(1+2) + 2^3^2')
  await expect(input).toHaveValue('2^(1+2) + 2^3^2')
  await input.press('Enter')
  await expect(last.locator('.calc-entry-input annotation')).toHaveText('2^{1 + 2} + 2^{3^{2}}')
  await expect(last.locator('.calc-entry-input .msupsub .msupsub')).toHaveText('2')

  // Entries from older versions and math KaTeX cannot render retain readable powers.
  await page.evaluate(() => {
    const key = 'stemma.calculator'
    const state = JSON.parse(localStorage.getItem(key)!)
    delete state.history.at(-1).expressionLatex
    state.history[2].expressionLatex = '\\badCommand'
    localStorage.setItem(key, JSON.stringify(state))
    window.dispatchEvent(new StorageEvent('storage', { key }))
  })
  await expect(bar.locator('.calc-entry').nth(2).locator('.calc-entry-input sup')).toHaveText('2')
  await expect(last.locator('.calc-entry-input > sup').first()).toHaveText('(1 + 2)')
  await expect(last.locator('.calc-entry-input sup sup')).toHaveText('2')
})

test('previews examples, keeps the original math and copies either the equation or the number', async () => {
  await command('show-draft-calculator')
  const bar = page.locator('.calculator-panel')
  const input = bar.locator('.calc-input')
  const entries = bar.locator('.calc-entry')
  const clipboard = () => app.evaluate(({ clipboard }) => clipboard.readText())
  await bar.getByRole('button', { name: /Fractions/ }).click()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('1/3 + 1/6')
  await expect(entries).toHaveCount(0)
  await expect(bar.locator('.calc-preview-expression .mfrac')).toHaveCount(2)
  await expect(bar.locator('.calc-preview-value .mfrac')).toBeVisible()
  await input.press('Enter')
  await expect(entries.first().locator('.calc-entry-input .mfrac')).toHaveCount(2)
  await expect(entries.first().locator('.calc-entry-exact annotation')).toHaveText('\\frac{1}{2}')
  await entries.first().getByRole('button', { name: 'Copy LaTeX' }).click()
  await expect.poll(clipboard).toBe('\\frac{1}{3} + \\frac{1}{6} = \\frac{1}{2}')
  await entries.first().getByRole('button', { name: 'Copy Result' }).click()
  await expect.poll(clipboard).toBe('0.5')

  await input.fill('sin(30) + Ans')
  await input.press('Enter')
  await bar.getByRole('button', { name: 'DEG', exact: true }).click()
  await input.fill('1/0')
  await input.press('Enter')
  await expect(bar.getByRole('alert')).toBeVisible()
  await entries.last().locator('.calc-entry-input').click()
  await expect(bar.getByRole('alert')).toHaveCount(0)
  await expect(input).toHaveValue('sin(30) + Ans')
  await expect(entries.last().locator('.calc-entry-input annotation')).toHaveText('\\sin\\left(30^\\circ\\right) + \\left(\\frac{1}{2}\\right)')
  await expect(bar.locator('.calc-preview-expression annotation')).toHaveText('\\sin\\left(30\\right) + 1')
})

test('copies a rounded result with units without changing Copy Result or Ans', async () => {
  await command('show-draft-calculator')
  const bar = page.locator('.calculator-panel')
  const input = bar.locator('.calc-input')
  const clipboard = () => app.evaluate(({ clipboard }) => clipboard.readText())
  await input.fill('65 mph to m/s')
  await input.press('Enter')
  await chooseFromNextMenu('3 significant figures · 29.1 m/s')
  await bar.getByRole('button', { name: 'Copy with significant figures' }).click()
  await expect.poll(clipboard).toBe('29.1 m/s')
  const copy = bar.getByRole('button', { name: 'Copy Result', exact: true })
  await chooseFromNextMenu('4 significant figures · 29.06 m/s')
  await copy.click({ button: 'right' })
  await expect.poll(clipboard).toBe('29.06 m/s')
  await copy.click()
  await expect.poll(clipboard).toBe('29.0576')
  await input.fill('Ans * 10000')
  await expect(bar.locator('.calc-preview-value')).toContainText('290576')
})

test('converts units in the calculator, US customary ones too', async () => {
  await open('hw.md', 'Speed:\n')
  await command('show-draft-calculator')
  const bar = page.locator('.drafts')
  const input = bar.locator('.calc-input')
  await expect(input).toBeFocused()
  await page.keyboard.type('65 mph to m/s')
  await expect(bar.locator('.calc-preview-value')).toHaveText('= 29.0576 m/s')
  await expect(bar.locator('.calc-alternatives')).toContainText('104.6 km/h')
  await page.keyboard.press('Enter')
  const entry = bar.locator('.calc-entry').first()
  await expect(entry.locator('.calc-entry-value')).toContainText('29.0576 m/s')
  await expect(entry.locator('.calc-entry-input annotation')).toHaveText('65\\,\\mathrm{mph} \\to \\mathrm{m}/\\mathrm{s}')

  // A temperature is a reading on its scale.
  await page.keyboard.type('350 F to C')
  await expect(bar.locator('.calc-preview-value')).toHaveText('≈ 176.6666667 °C')
  await expect(bar.locator('.calc-hint')).toHaveCount(2)
  await page.keyboard.press('Enter')

  // Into the note, as math with its units.
  await cursorAfter('hw.md', 'Speed:')
  await entry.hover()
  await entry.getByRole('button', { name: 'Insert into Note' }).click()
  await expect.poll(() => readFile('hw.md')).toContain('65\\,\\mathrm{mph} = 29.0576\\,\\mathrm{m}/\\mathrm{s}')
})
