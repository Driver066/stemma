import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  app,
  base,
  editor,
  launch,
  modifier,
  page,
  readFile,
  storedSettings,
  treeItem,
  useWorkspace,
  workspace
} from './harness'

useWorkspace()

const searchButton = () => page.getByRole('button', { name: 'Search in coursework' })
const searchBox = () => page.getByRole('combobox', { name: 'Search files by name or by text' })
const option = (text: string | RegExp) => page.getByRole('option', { name: text })
const findField = () => page.getByRole('textbox', { name: 'Find', exact: true })
const replaceField = () => page.getByRole('textbox', { name: 'Replace', exact: true })
const count = () => page.locator('.find-count')


test('shows the folder in a search field that finds files by name and path', async () => {
  await expect(searchButton()).toHaveText('coursework')
  await searchButton().click()

  // Notes are listed until something is typed; hidden files never are.
  await expect(page.getByRole('option')).toHaveText([/README\.md/, /hw1\.md/])
  await page.getByRole('radio', { name: 'Code' }).click()
  await expect(page.getByRole('option')).toHaveText([/util\.py/])
  await page.getByRole('radio', { name: 'All' }).click()

  await searchBox().fill('hw')
  await expect(page.getByRole('option')).toHaveText([/hw1\.md\s*notes/])
  await page.keyboard.press('Enter')

  await expect(editor('notes/hw1.md').locator('.cm-content')).toContainText('Newton')
  await expect(searchBox()).toHaveCount(0)

  // By a folder in the path.
  await searchButton().click()
  await searchBox().fill('code util')
  await option(/util\.py/).click()
  await expect(editor('code/util.py')).toBeVisible()
})

test('finds text inside files and goes to the line', async () => {
  await searchButton().click()
  await searchBox().fill('return 3.14')
  const match = option(/return 3\.14 \* r \* r/)
  await expect(match).toContainText('code/util.py:2')
  await expect(match.locator('mark')).toHaveText('return 3.14')

  // The arrow keys move through file names and lines alike.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await expect(match).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')

  await expect(editor('code/util.py')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 2, Col 16')
  // The match is selected, so typing replaces it.
  await page.keyboard.type('return 3.14159')
  await expect(editor('code/util.py')).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('code/util.py')).toBe('def area(r):\n    return 3.14159 * r * r\n')
})

test('goes to another line of a file that is already open', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await expect(editor('notes/hw1.md').locator('.cm-content')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 1, Col 1')

  await searchButton().click()
  await searchBox().fill('newton')
  await option(/Newton: \$F = ma\$/).click()
  await expect(page.locator('.status-bar')).toContainText('Ln 3, Col 7')
})

test('opens from the menu command, follows new files, and closes without choosing', async () => {
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'quick-open')
  )
  // Wait for the initial folder listing before starting the debounced text search.
  await expect(option(/README\.md/)).toBeVisible({ timeout: 15_000 })
  await searchBox().fill('lecture')
  await expect(searchBox()).toHaveValue('lecture')
  await expect(page.locator('.quick-open-empty')).toHaveText('Nothing found', { timeout: 15_000 })

  // A file made by another program shows up while the box is open.
  await fs.writeFile(path.join(workspace, 'lecture-5.md'), 'Angular momentum\n')
  await expect(option(/lecture-5\.md/)).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(searchBox()).toHaveCount(0)
  await expect(page.locator('.dv-tab')).toHaveCount(0)

  // A press outside the box closes it too.
  await searchButton().click()
  await page.locator('.status-bar').click({ force: true })
  await expect(searchBox()).toHaveCount(0)
})

test('finds and replaces in a note with the find bar', async () => {
  await fs.writeFile(path.join(workspace, 'find.md'), 'one two\nTwo three\ntwo\n')
  await treeItem('find.md').click()
  const panel = editor('find.md')
  await panel.locator('.cm-line').first().click()
  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press(`${modifier}+f`)

  await findField().fill('two')
  // The first match from the cursor on is selected while typing.
  await expect(count()).toHaveText('1/3')
  await page.keyboard.press('Enter')
  await expect(count()).toHaveText('2/3')
  await page.keyboard.press('Shift+Enter')
  await expect(count()).toHaveText('1/3')
  await page.getByRole('button', { name: 'Next match' }).click()
  await expect(count()).toHaveText('2/3')

  await page.getByRole('button', { name: 'Match case' }).click()
  await expect(count()).toHaveText(/\/2$/)
  await page.getByRole('button', { name: 'Match case' }).click()

  await findField().fill('four')
  await expect(count()).toHaveText('No results')

  await findField().fill('t(wo|hree)')
  await page.getByRole('button', { name: 'Regular expression' }).click()
  await expect(count()).toHaveText(/\/4$/)
  await findField().fill('t(wo')
  await expect(findField()).toHaveAttribute('aria-invalid', '')
  await page.getByRole('button', { name: 'Regular expression' }).click()

  // Replace is folded away until asked for.
  await expect(replaceField()).toBeHidden()
  await page.getByRole('button', { name: 'Show or hide replace' }).click()
  await findField().fill('two')
  await replaceField().fill('2')
  await page.getByRole('button', { name: 'Replace All' }).click()
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('find.md')).toBe('one 2\n2 three\n2\n')

  await findField().press('Escape')
  await expect(findField()).toHaveCount(0)
  await expect(panel.locator('.cm-content')).toBeFocused()
})

test('decorates only the visible lines of a long code block', async () => {
  const code = Array.from({ length: 3000 }, (_, index) => `x${index} = ${index}`).join('\n')
  await fs.writeFile(path.join(workspace, 'long.md'), `Top\n\n\`\`\`python\n${code}\n\`\`\`\n\nEnd\n`)
  await treeItem('long.md').click()
  const panel = editor('long.md')
  const lines = panel.locator('.cm-code-line')
  await expect(lines.first()).toHaveClass(/cm-code-line-first/)
  expect(await lines.count()).toBeLessThan(300)

  // The end of the block is styled as its end once it scrolls into view.
  await panel.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await expect(panel.locator('.cm-code-line-last')).toBeVisible()
  expect(await lines.count()).toBeLessThan(300)
})

test('starts the search over when another folder is opened', async () => {
  const other = path.join(base, 'other')
  await fs.mkdir(other)
  await fs.writeFile(path.join(other, 'elsewhere.md'), 'Elsewhere\n')
  await searchButton().click()
  await searchBox().fill('hw1')
  await expect(option(/hw1\.md/)).toBeVisible()

  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] })
  }, other)
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'open-folder')
  )
  await expect(page.locator('.search-button')).toHaveText('other')
  // Nothing from the folder that was left can be chosen any more.
  await expect(option(/hw1\.md/)).toHaveCount(0)
})

test('shows the find bar in the interface language', async () => {
  await app.close()
  await launch('zh-CN')
  await treeItem('README.md').click()
  await editor('README.md').locator('.cm-line').first().click()
  await page.keyboard.press(`${modifier}+f`)
  await expect(page.getByRole('textbox', { name: '查找' })).toBeFocused()
  await expect(page.getByRole('button', { name: '区分大小写' })).toBeVisible()
  await expect(page.locator('.cm-panels')).not.toContainText(/next|previous|regexp/i)
})

test('highlights code blocks in a note by their language', async () => {
  await fs.writeFile(
    path.join(workspace, 'code.md'),
    'Text\n\n```python\ndef f(a, b):\n    return a + b\n```\n\n```\nplain block\n```\n\nlast\n'
  )
  await treeItem('code.md').click()
  const panel = editor('code.md')
  await panel.getByText('last').click()

  await expect(panel.locator('.cm-code-line')).toHaveCount(7)
  // The keyword gets a color of its own once the language has loaded.
  const keyword = panel.locator('.cm-code-line span', { hasText: /^def$/ })
  await expect(keyword).toBeVisible()
  const colors = await panel.locator('.cm-code-line', { hasText: 'def f' }).evaluate((line) => ({
    line: getComputedStyle(line).color,
    keyword: getComputedStyle(
      [...line.querySelectorAll('span')].find((span) => span.textContent === 'def') as Element
    ).color
  }))
  expect(colors.keyword).not.toBe(colors.line)
  // A block that names no language keeps the color of plain text.
  const plain = await panel.locator('.cm-code-line', { hasText: 'plain block' }).evaluate((line) =>
    [line, ...line.querySelectorAll('span')].map((part) => getComputedStyle(part).color)
  )
  expect(new Set(plain).size).toBe(1)
})

test('turns on line numbers for notes and changes the highlight color in the settings', async () => {
  await treeItem('README.md').click()
  const panel = editor('README.md')
  await expect(panel.locator('.cm-content')).toBeVisible()
  await expect(panel.locator('.cm-lineNumbers')).toHaveCount(0)

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await page.getByRole('switch', { name: 'Show line numbers in notes' }).check()
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click()
  const color = page.getByLabel('Highlight color for matching text')
  await expect(page.getByRole('button', { name: 'Use default' })).toHaveCount(0)
  await color.fill('#ff8800')
  await expect
    .poll(storedSettings)
    .toMatchObject({ noteLineNumbers: true, matchColor: '#ff8800' })
  const variable = () =>
    page.evaluate(() => document.documentElement.style.getPropertyValue('--selection-match'))
  expect(await variable()).toContain('#ff8800')

  await page.locator('.dv-tab', { hasText: 'README.md' }).click()
  await expect(panel.locator('.cm-lineNumbers')).toBeVisible()

  await page.locator('.dv-tab', { hasText: 'Settings' }).click()
  await page.getByRole('button', { name: 'Use default' }).click()
  await expect.poll(async () => (await storedSettings()).matchColor).toBeNull()
  expect(await variable()).toBe('')
})

test('narrows the search to a kind of file, leaves folders out, and starts with recent files', async () => {
  await fs.mkdir(path.join(workspace, 'Attachments'), { recursive: true })
  for (let index = 0; index < 15; index++) {
    await fs.writeFile(path.join(workspace, 'Attachments', `Pasted image ${index}.png`), 'png')
  }
  await fs.writeFile(path.join(workspace, 'reading.pdf'), '%PDF-1.4\n')
  await fs.writeFile(path.join(workspace, 'Attachments', 'Pasted notes.md'), 'kept apart\n')

  // Nothing typed: notes, not a heap of screenshots.
  await searchButton().click()
  await expect(option(/Pasted image/)).toHaveCount(0)
  await expect(option(/hw1\.md/)).toHaveCount(1)

  // A kind of file, picked by a button or by Tab.
  await page.getByRole('radio', { name: 'PDF' }).click()
  await expect(page.getByRole('option')).toHaveCount(1)
  await expect(option(/reading\.pdf/)).toHaveCount(1)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: 'Images' })).toHaveAttribute('aria-checked', 'true')
  await expect(option(/Pasted image/)).toHaveCount(12)
  await page.getByRole('radio', { name: 'All' }).click()

  // A folder left out, in the settings.
  await page.evaluate(() => window.stemma.settings.update({ searchExclude: 'Attachments' }))
  await searchBox().fill('pasted')
  await expect(option(/Pasted/)).toHaveCount(0)
  await expect(page.locator('.quick-open-excluded')).toContainText('16 left out')
  await page.keyboard.press('Escape')

  // A file opened comes first next time.
  await page.evaluate(() => window.stemma.settings.update({ searchExclude: '' }))
  await searchButton().click()
  await searchBox().fill('reading')
  await page.keyboard.press('Enter')
  await searchButton().click()
  await expect(page.locator('.quick-open-heading').first()).toHaveText('Recent')
  await expect(page.getByRole('option').first()).toContainText('reading.pdf')
})
