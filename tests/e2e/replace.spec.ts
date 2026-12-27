import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, installed, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** Does what a menu item of the menu bar does. */
async function menu(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, command)
}

const searchField = () => page.getByRole('combobox', { name: 'Search the text of all files' })
const replaceField = () => page.getByRole('textbox', { name: 'Replace with' })
const lines = () => page.locator('.quick-open-item')

async function writeNotes(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'notes', 'kinematics.md'), 'The acceleraton $a$ is constant.\nacceleraton again, and acceleraton.\n')
  await fs.writeFile(path.join(workspace, 'notes', 'dynamics.md'), 'F = m a: the acceleraton grows with F.\n')
  await fs.writeFile(path.join(workspace, 'notes', 'vectors.md'), 'Velocity $\\vec{v}$ and force $\\vec{F}$.\n')
}

test('replaces across files, leaving out what is taken off the list, and undoes it', async () => {
  await writeNotes()
  // One of the files is open, with an edit not yet saved.
  await treeItem('notes').click()
  await treeItem('dynamics.md').click()
  const open = editor('notes/dynamics.md')
  await open.locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Unsaved.')

  await menu('replace-in-files')
  await searchField().fill('acceleraton')
  await replaceField().fill('acceleration')
  // Every match is listed, several in a line too, with what it turns into.
  await expect(lines()).toHaveCount(4)
  await expect(page.locator('.quick-open-file')).toHaveCount(2)
  await expect(lines().first().locator('del')).toHaveText('acceleraton')
  await expect(lines().first().locator('ins')).toHaveText('acceleration')
  await expect(page.locator('.quick-open-summary')).toHaveText('4 matches in 2 files')

  // One match is taken off the list and stays as it is.
  const kept = lines().filter({ hasText: 'again' }).first()
  await kept.hover()
  await kept.getByRole('button', { name: 'Leave this match out' }).click()
  await expect(lines()).toHaveCount(3)

  await page.getByRole('button', { name: 'Replace All · 2 files', exact: true }).click()
  await expect(page.locator('.quick-open-summary')).toContainText('Replaced 3 matches in 2 files.')
  await expect.poll(() => readFile('notes/kinematics.md')).toBe('The acceleration $a$ is constant.\nacceleraton again, and acceleration.\n')
  // The open file changed in its editor, keeping its unsaved edit, and was saved.
  await expect(open.locator('.cm-content')).toContainText('the acceleration grows with F. Unsaved.')
  await expect.poll(() => readFile('notes/dynamics.md')).toBe('F = m a: the acceleration grows with F. Unsaved.\n')
  // What is left of the search shows again, without the match taken off the list.
  await expect(page.locator('.quick-open-summary')).toContainText('Replaced 3 matches')
  await expect(lines()).toHaveCount(0)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.quick-open-summary')).toContainText('The replacement was undone.')
  await expect.poll(() => readFile('notes/kinematics.md')).toBe('The acceleraton $a$ is constant.\nacceleraton again, and acceleraton.\n')
  await expect.poll(() => readFile('notes/dynamics.md')).toBe('F = m a: the acceleraton grows with F. Unsaved.\n')
})

test('replaces with a regular expression, one match at a time, and keeps the fields for next time', async () => {
  await writeNotes()
  await menu('replace-in-files')
  await page.locator('[data-toggle="regex"]').click()
  await searchField().fill('\\\\vec\\{(\\w)\\}')
  await replaceField().fill('\\mathbf{$1}')
  await expect(lines()).toHaveCount(2)
  await expect(lines().nth(1).locator('ins')).toHaveText('\\mathbf{F}')

  // Cmd/Ctrl+Enter replaces the match picked.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect.poll(() => readFile('notes/vectors.md')).toBe('Velocity $\\vec{v}$ and force $\\mathbf{F}$.\n')
  await expect(lines()).toHaveCount(1)

  // A pattern that is not valid says so.
  await searchField().fill('\\vec{(')
  await expect(page.locator('.quick-open-empty')).toContainText('Not a valid regular expression')

  await page.keyboard.press('Escape')
  await menu('replace-in-files')
  await expect(searchField()).toHaveValue('\\vec{(')
  await expect(replaceField()).toHaveValue('\\mathbf{$1}')
  await expect(page.locator('[data-toggle="regex"]')).toHaveAttribute('aria-pressed', 'true')
})

test('a match taken off the list stays off when an earlier one on its line is replaced', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'foo.md'), 'foo foo\n')
  await menu('replace-in-files')
  await searchField().fill('foo')
  await replaceField().fill('X')
  await expect(lines()).toHaveCount(2)
  await lines().nth(1).hover()
  await lines().nth(1).getByRole('button', { name: 'Leave this match out' }).click()
  await expect(lines()).toHaveCount(1)
  // A new replacement text keeps it off the list.
  await replaceField().fill('Y')
  await expect(lines().first().locator('ins')).toHaveText('Y')
  await replaceField().fill('X')
  await expect(lines().first().locator('ins')).toHaveText('X')
  await expect(lines()).toHaveCount(1)
  await lines().first().hover()
  await lines().first().getByRole('button', { name: 'Replace', exact: true }).click()
  await expect.poll(() => readFile('notes/foo.md')).toBe('X foo\n')
  await expect(page.locator('.quick-open-summary')).toContainText('Replaced 1 matches')
  await expect(lines()).toHaveCount(0)
  await page.getByRole('button', { name: 'Replace All' }).click({ force: true })
  await expect.poll(() => readFile('notes/foo.md')).toBe('X foo\n')
  // Undo brings the first match back, and the second is still left out.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => readFile('notes/foo.md')).toBe('foo foo\n')
  await expect(lines()).toHaveCount(1)
  await expect(lines().first().locator('del')).toHaveCount(1)
  await expect(lines().first()).toContainText('fooX foo')
})

test('keeps repeated line numbers and both sides of a change visible, with context for the exact match', async () => {
  const long = 'prefix '.repeat(24) + 'needle between needle ' + 'suffix '.repeat(24)
  await fs.writeFile(path.join(workspace, 'notes', 'long.md'), '\r\n'.repeat(1232) + 'Above\r\n' + long + '\r\nBelow')
  await menu('replace-in-files')
  await searchField().fill('needle')
  await replaceField().fill('new text')
  await expect(lines()).toHaveCount(2)
  await expect(lines().locator('.replace-line-number')).toHaveText(['line 1234', 'line 1234'])
  const second = lines().nth(1)
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const position = await second.locator('del').boundingBox()
  await second.hover()
  await expect(second.getByRole('button', { name: 'Leave this match out' })).toBeVisible()
  expect(await second.locator('del').boundingBox()).toEqual(position)
  for (const selector of ['.replace-line-number', 'del', 'ins']) {
    expect(await second.locator(selector).evaluate((el) => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth)).toBe(true)
  }

  const preview = page.locator('.replace-preview')
  await page.keyboard.down(modifier)
  await expect(preview).toBeVisible()
  await page.keyboard.up(modifier)
  await expect(preview).toContainText('Above')
  await expect(preview).toContainText('Below')
  await expect(preview.locator('[data-current] .quick-open-line')).toHaveText(long.replace('between needle', 'between needlenew text'))
  await expect(preview.locator('ins')).toHaveText('new text')
  const row = (await second.boundingBox())!
  const box = (await preview.boundingBox())!
  expect(box.x >= row.x + row.width || box.y >= row.y + row.height - 1 || box.y + box.height <= row.y + 1).toBe(true)
  await expect(replaceField()).toBeFocused()
  await preview.hover()
  await expect(preview).toBeVisible()
  await replaceField().fill('different')
  await expect(preview).toHaveCount(0)
  await expect(second.locator('ins')).toHaveText('different')
  await page.keyboard.down(modifier)
  await lines().first().hover()
  await expect(preview.locator('[data-current] .quick-open-line')).toHaveText(long.replace('needle between', 'needledifferent between'))
  await page.keyboard.up(modifier)
  await lines().first().getByRole('button', { name: 'Leave this match out' }).click()
  await expect(preview).toHaveCount(0)
  await expect(lines()).toHaveCount(1)
})

test('respects hover and disabled previews and avoids marking a stale replacement', async () => {
  const file = path.join(workspace, 'notes', 'sample.md')
  await fs.writeFile(file, 'First\nunique match\nLast')
  await menu('replace-in-files')
  await searchField().fill('unique match')
  const preview = page.locator('.replace-preview')
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await lines().first().hover()
  await expect(preview.locator('del')).toHaveText('unique match')
  await searchField().hover()
  await expect(preview).toHaveCount(0)
  await fs.writeFile(file, 'First\nchanged text\nLast')
  await lines().first().hover()
  await expect(preview).toContainText('Search again')
  await expect(preview.locator('del')).toHaveCount(0)
  await searchField().hover()
  await expect(preview).toHaveCount(0)
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'off' }))
  await page.keyboard.down(modifier)
  await lines().first().hover()
  await page.waitForTimeout(600)
  await expect(preview).toHaveCount(0)
  await page.keyboard.up(modifier)
})

test('matches case and whole words when asked to, in the box that searches the text', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'words.md'), 'Mass mass massive\n')
  await menu('search-contents')
  await searchField().fill('mass')
  await expect(lines()).toHaveCount(1)
  await page.locator('[data-toggle="caseSensitive"]').click()
  await page.locator('[data-toggle="wholeWord"]').click()
  await expect(lines().first().locator('mark')).toHaveText('mass')
  await expect(lines().first()).toContainText('notes/words.md:1')
})

test('puts spaces between Chinese and English, outside code and math, and Undo takes them back', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'zh.md'), '用Python算3次，`x=1`不变，公式$x$也不变。\n')
  await treeItem('notes').click()
  await treeItem('zh.md').click()
  await editor('notes/zh.md').locator('.cm-content').click()
  // At the start, with nothing selected, as a click on the math could select it.
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home')
  await menu('cjk-spacing')
  await expect(page.getByText('Added 4 spaces between Chinese and English.')).toBeVisible()
  await expect.poll(() => readFile('notes/zh.md'), { timeout: 5000 }).toBe('用 Python 算 3 次，`x=1`不变，公式$x$也不变。\n')
  await page.keyboard.press(`${modifier}+z`)
  await expect.poll(() => readFile('notes/zh.md'), { timeout: 5000 }).toBe('用Python算3次，`x=1`不变，公式$x$也不变。\n')
})

test('adds the spaces when Save is pressed, if the settings ask for it', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'zh.md'), '第1章\n')
  await treeItem('notes').click()
  await treeItem('zh.md').click()
  await page.evaluate(() => window.stemma.settings.update({ cjkSpacingOnSave: true }))
  await editor('notes/zh.md').locator('.cm-content').click()
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home')
  await page.keyboard.press('End')
  await page.keyboard.type('讲Newton')
  // Typing saves on its own, and leaves the words as typed.
  await expect.poll(() => readFile('notes/zh.md')).toBe('第1章讲Newton\n')
  await menu('save')
  await expect.poll(() => readFile('notes/zh.md')).toBe('第 1 章讲 Newton\n')
})

test('shows the headings above the top line once the note is scrolled, and goes to one when clicked', async () => {
  const filler = (count: number): string => Array.from({ length: count }, (_, index) => `Line ${index + 1}.`).join('\n\n')
  await fs.writeFile(
    path.join(workspace, 'notes', 'long.md'),
    `# Chapter $2$\n\n${filler(10)}\n\n## Forces\n\n${filler(10)}\n\n### Friction\n\n${filler(80)}\n`
  )
  await treeItem('notes').click()
  await treeItem('long.md').click()
  const bar = editor('notes/long.md').locator('.cm-heading-path')
  await expect(bar).toBeHidden()
  await editor('notes/long.md').locator('.cm-scroller').evaluate((scroller) => {
    scroller.scrollTop = scroller.scrollHeight / 2
  })
  await expect(bar).toBeVisible()
  await expect(bar.locator('.cm-heading-path-crumb')).toHaveCount(3)
  // Math in a heading is typeset.
  await expect(bar.locator('.cm-heading-path-crumb').first().locator('.katex')).toHaveCount(1)
  await expect(bar.locator('.cm-heading-path-crumb').nth(2)).toHaveText('Friction')

  await bar.locator('.cm-heading-path-crumb', { hasText: 'Forces' }).click()
  // The heading is at the top, so the path ends above it.
  await expect(bar.locator('.cm-heading-path-crumb', { hasText: 'Friction' })).toHaveCount(0)
  await expect(bar.locator('.cm-heading-path-crumb', { hasText: 'Forces' })).toHaveCount(0)
  const line = await page.evaluate(() => {
    const selection = window.getSelection()
    return selection?.anchorNode?.parentElement?.closest('.cm-line')?.textContent ?? ''
  })
  expect(line).toContain('Forces')
})

test('formats the code block at the cursor in a note, keeping its quote marks', async () => {
  test.skip(!installed('ruff') && !installed('black'), 'needs ruff or black')
  await fs.writeFile(path.join(workspace, 'notes', 'code.md'), 'Text\n\n> ```python\n> x=[1,2 ,3]\n> ```\n\nAfter\n')
  await treeItem('notes').click()
  await treeItem('code.md').click()
  await editor('notes/code.md').getByText('x=[1,2 ,3]').click()
  await menu('format-code')
  await expect.poll(() => readFile('notes/code.md'), { timeout: 15000 }).toBe('Text\n\n> ```python\n> x = [1, 2, 3]\n> ```\n\nAfter\n')
  // A quote inside a list item keeps its quote marks too.
  await fs.writeFile(path.join(workspace, 'notes', 'nested.md'), '- > ```python\n  > def f( ):\n  >     return [1,2]\n  > ```\n')
  await treeItem('nested.md').click()
  await editor('notes/nested.md').getByText('return [1,2]').click()
  await menu('format-code')
  await expect
    .poll(() => readFile('notes/nested.md'), { timeout: 15000 })
    .toBe('- > ```python\n  > def f():\n  >     return [1, 2]\n  > ```\n')
})

test('formats a C++ file when Save is pressed, if the settings ask for it', async () => {
  test.skip(!installed('clang-format'), 'needs clang-format')
  await fs.writeFile(path.join(workspace, 'code', 'main.cpp'), 'int main(){return 0;}\n')
  await treeItem('code').click()
  await treeItem('main.cpp').click()
  await page.evaluate(() => window.stemma.settings.update({ formatOnSave: true }))
  await editor('code/main.cpp').locator('.cm-content').click()
  await menu('save')
  await expect.poll(() => readFile('code/main.cpp'), { timeout: 15000 }).toMatch(/^int main\(\) \{\s+return 0;\s+\}\n$/)
})

test('only a completed click or keyboard activation submits a replacement', async () => {
  await writeNotes()
  await menu('replace-in-files')
  await searchField().fill('acceleraton')
  await replaceField().fill('acceleration')
  await expect(lines()).toHaveCount(4)
  const all = page.getByRole('button', { name: 'Replace All · 2 files', exact: true })
  const original = await readFile('notes/dynamics.md')
  // Observe native menus without leaving one open over the test window on macOS.
  const menus = await app.evaluateHandle(({ Menu }) => {
    const state = { count: 0 }
    Menu.prototype.popup = function (options) {
      state.count++
      options?.callback?.()
    }
    return state
  })
  const resultMenus = () => menus.evaluate((state) => state.count)
  for (const button of [all, lines().first().getByRole('button', { name: 'Replace', exact: true }), page.locator('.quick-open-file').first().locator('button').first()]) {
    if (button !== all) await button.locator('xpath=../..').hover()
    await button.click({ button: 'right', force: true })
    await button.click({ button: 'middle', force: true })
  }
  expect(await resultMenus()).toBe(0)
  await lines().first().locator('del').click({ button: 'right' })
  await expect.poll(resultMenus).toBe(1)
  await all.hover()
  await page.mouse.down()
  await page.mouse.move(2, 2)
  await page.mouse.up()
  await expect(lines()).toHaveCount(4)
  expect(await readFile('notes/dynamics.md')).toBe(original)
  await replaceField().focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.locator('[data-toggle]').first()).toBeFocused()
  await all.press('Space')
  await expect(page.locator('.quick-open-summary')).toContainText('Replaced 4 matches in 2 files.')
  await expect(lines()).toHaveCount(0)
  const undo = page.getByRole('button', { name: 'Undo' })
  await undo.click({ button: 'right' })
  expect(await readFile('notes/dynamics.md')).not.toBe(original)
  await searchField().focus()
  await page.keyboard.press('Shift+Tab')
  await expect(undo).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(lines()).toHaveCount(4)
  expect(await readFile('notes/dynamics.md')).toBe(original)
})
