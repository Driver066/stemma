import { _electron as electron, expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, editor, launch, modifier, page, treeItem, useWorkspace, workspace } from './harness'

/** Exercises that check themselves, and the welcome page's guide that leads to them. */

useWorkspace()

const NOTE = [
  '> [!exercise] Make a word bold %%has **word**%%',
  '> Make "word" below bold.',
  '',
  'A word here.',
  '',
  '> [!exercise] Bold with the keys %%key bold in practice.md%%',
  '> Press Cmd/Ctrl+B.',
  '',
  '> [!exercise] The command palette %%key command-palette%%',
  '> Press Cmd/Ctrl+Shift+P.',
  '',
  '> [!exercise] The outline %%did show-outline%%',
  '> Show the outline.',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('practice.md')
const badges = () => panel().locator('.cm-exercise-badge')
const status = () => page.locator('.status-exercises')
// The file tree can show Index.md before the link index knows about practice.md.
const practiceLink = () => editor('Index.md').locator('.cm-wikilink:not(.cm-wikilink-missing)')

async function send(channel: string, value: string): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, [name, argument]) => BrowserWindow.getAllWindows()[0].webContents.send(name, argument),
    [channel, value] as const
  )
}

test('checks each exercise as it is done, and counts them in the status bar', async () => {
  await fs.writeFile(path.join(workspace, 'practice.md'), NOTE)
  await treeItem('practice.md').click()
  await panel().getByText('last line').click()
  await expect(badges()).toHaveText(['○ To do', '○ To do', '○ To do', '○ To do'])
  // The checks are hidden while the cursor is elsewhere.
  await expect(panel()).not.toContainText('%%has')
  await expect(status()).toHaveText('Exercises 0/4')

  // The answer, the text below the first exercise: select "word" and bold it
  // with the keys, which does both exercises.
  await panel().getByText('A word here.').click()
  await page.keyboard.press('Home')
  for (let step = 0; step < 2; step++) await page.keyboard.press('ArrowRight')
  for (let step = 0; step < 4; step++) await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press(`${modifier}+B`)
  await expect(badges().nth(0)).toHaveText('✓ Done')
  await expect(badges().nth(1)).toHaveText('✓ Done')
  await expect(panel().locator('.cm-exercise-done').first()).toBeVisible()
  await expect(status()).toHaveText('Exercises 2/4')

  // A shortcut of the menus, and a command, however it was given.
  await send('menu:shortcut', 'command-palette')
  await expect(badges().nth(2)).toHaveText('✓ Done')
  await page.keyboard.press('Escape')
  await send('menu:command', 'show-outline')
  await expect(badges().nth(3)).toHaveText('✓ Done')
  await expect(status()).toHaveText('✓ Exercises 4/4')

  // Remembered, for the next time the note is opened.
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('stemma.exercises') ?? '{}') as Record<string, { done: string[] }>)
  // Kept by the folder and the note's path in it.
  const key = Object.keys(stored).find((name) => name.endsWith('|practice'))
  expect(key).toBeDefined()
  expect(key?.startsWith('|')).toBe(false)
  expect(stored[key ?? '']?.done).toHaveLength(4)
})

test('counts and navigates basics and optional work independently', async () => {
  await fs.writeFile(path.join(workspace, 'practice.md'), [
    '> [!exercise] Extra %%has more%% %%optional%%',
    '',
    'extra answer',
    '',
    '> [!exercise] Main %%has ready%%',
    '> Write in the line below.',
    '',
    'main answer'
  ].join('\n'))
  await fs.writeFile(path.join(workspace, 'Index.md'), '[[practice]]\n\n%%exercise-progress%%')
  await treeItem('practice.md').click()
  await panel().getByText('main answer').click()
  await expect(status()).toHaveText(['Basics 0/1', 'Optional 0/1'])
  await expect(badges()).toHaveText(['Optional · ○ To do', '○ To do'])
  await expect(panel()).not.toContainText('%%optional%%')
  await status().first().click()
  await expect(page.locator('.status-position')).toContainText('Ln 6,')
  await expect(panel()).not.toContainText('%%has ready%%')
  await panel().getByText('main answer').click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' ready')
  await expect(status()).toHaveText(['✓ Basics 1/1', 'Optional 0/1'])
  await treeItem('Index.md').click()
  await expect(editor('Index.md').locator('.cm-exercise-progress')).toHaveText('✓ Basics 1/1')
  await treeItem('practice.md').click()
  await status().last().click()
  await expect(page.locator('.status-position')).toContainText('Ln 1,')
  await panel().getByText('extra answer').click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' more')
  await expect(status()).toHaveText(['✓ Basics 1/1', '✓ Optional 1/1'])
  await expect(badges()).toHaveText(['Optional · ✓ Done', '✓ Done'])
  await page.evaluate(() => window.stemma.settings.update({ language: 'zh-CN' }))
  await expect(status()).toHaveText(['✓ 基础 1/1', '✓ 选做 1/1'])
  await expect(badges()).toHaveText(['选做 · ✓ 完成', '✓ 完成'])
  await treeItem('Index.md').click()
  await expect(editor('Index.md').locator('.cm-exercise-progress')).toHaveText('✓ 基础 1/1')
  await page.evaluate(() => window.stemma.settings.update({ language: 'en' }))
  await expect(editor('Index.md').locator('.cm-exercise-progress')).toHaveText('✓ Basics 1/1')
})

test('credits a corrected step when the missing term is added at the end', async () => {
  const note = [
    '> [!exercise] Fix a step %%step a = (b + c)^2%%',
    '',
    '$$',
    'a = (b + c)^2 = b^2 + c^2',
    '$$',
    '',
    '## Next'
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'practice.md'), note)
  await treeItem('practice.md').click()
  await panel().getByText('Next').click()
  await expect(badges()).toHaveText('○ To do')
  await panel().locator('.cm-math-display.cm-math-flagged').click()
  await panel().locator('.cm-line').filter({ hasText: 'b^2 + c^2' }).click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' + 2bc')
  await expect(badges()).toHaveText('✓ Done')
  await expect(status()).toHaveText('✓ Exercises 1/1')
  await page.keyboard.insertText(' + 1')
  await expect(badges()).toHaveText('✓ Done before')
  await expect(status()).toHaveText('Exercises 0/1')
})

test('keeps credit for mutually exclusive settings when moving on to optional practice', async () => {
  await fs.writeFile(path.join(workspace, 'practice.md'), [
    '> [!exercise] Section %%setting focusUnit = "section"%%',
    '> Focus on a section.',
    '',
    '> [!exercise] Line %%setting focusUnit = "line"%%',
    '> Focus on a line.',
    '',
    '> [!exercise] Block %%setting focusUnit = "block"%% %%optional%%',
    '> Focus on a block.',
    '',
    'last line'
  ].join('\n'))
  const setUnit = (unit: 'line' | 'section' | 'block') =>
    page.evaluate((focusUnit) => window.stemma.settings.update({ focusUnit }), unit)
  await setUnit('section')
  await treeItem('practice.md').click()
  await panel().getByText('last line').click()
  await expect(status()).toHaveText(['Basics 1/2', 'Optional 0/1'])
  await setUnit('line')
  await expect(status()).toHaveText(['✓ Basics 2/2', 'Optional 0/1'])
  await setUnit('block')
  await expect(badges()).toHaveText(['✓ Done before', '✓ Done before', 'Optional · ✓ Done'])
  await expect(status()).toHaveText(['✓ Basics 2/2', '✓ Optional 1/1'])
  await send('menu:command', 'reset-exercises')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio').last().check()
  await dialog.getByRole('button', { name: 'Reset this folder’s progress' }).click()
  await expect(status()).toHaveText(['Basics 0/2', '✓ Optional 1/1'])
})

test('refreshes grouped progress from another window without grading its copy of the note', async () => {
  await fs.writeFile(path.join(workspace, 'practice.md'), [
    '> [!exercise] First %%has answer%%',
    '',
    '> [!exercise] Second %%key command-palette%% %%optional%%',
    '',
    'last line'
  ].join('\n'))
  await treeItem('practice.md').click()
  await panel().getByText('last line').click()
  await send('menu:shortcut', 'command-palette')
  await page.keyboard.press('Escape')
  await expect(status()).toHaveText(['Basics 0/1', '✓ Optional 1/1'])

  const opened = app.waitForEvent('window')
  await page.evaluate(() => window.stemma.workspace.newWindow())
  const other = await opened
  await expect(other.locator('.welcome')).toBeVisible()
  const key = await other.evaluate(() =>
    Object.keys(JSON.parse(localStorage.getItem('stemma.exercises') ?? '{}')).find((k) => k.endsWith('|practice'))
  )
  if (!key) throw new Error('Missing practice progress')
  // The other copy includes an extra exercise. A history refresh must not
  // rewrite its total or discard titles that are missing in this window.
  const saved = JSON.stringify({ [key]: { total: 3, done: ['First', 'Second', 'Third'] } })
  await other.evaluate((value) => localStorage.setItem('stemma.exercises', value), saved)
  await expect(badges()).toHaveText(['✓ Done before', 'Optional · ✓ Done'])
  await expect(status()).toHaveText(['✓ Basics 1/1', '✓ Optional 1/1'])
  expect(await page.evaluate(() => localStorage.getItem('stemma.exercises'))).toBe(saved)

  // Reset and register the same note again before the first window catches up.
  await other.evaluate((key) => {
    localStorage.setItem('stemma.exercises', '{}')
    localStorage.setItem('stemma.exercises', JSON.stringify({ [key]: { total: 2, done: [] } }))
  }, key)
  await expect(badges()).toHaveText(['○ To do', 'Optional · ○ To do'])
  await expect(status()).toHaveText(['Basics 0/1', 'Optional 0/1'])
})

test('shows exercise badges in a hover preview without checking answers or recording progress', async () => {
  const practice = [
    '> [!exercise] Make a word bold %%has **word**%% %%key bold%%',
    '> Select the word below.',
    '',
    'A word here.',
    '',
    '> [!exercise] Clear formatting %%re /^plain$/m%%',
    '',
    'plain',
    '',
    '%%exercise-progress%%'
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'practice.md'), practice)
  await fs.writeFile(path.join(workspace, 'Index.md'), '[[practice]]\n\nLast line')
  await treeItem('Index.md').click()
  const index = editor('Index.md')
  await index.getByText('Last line').click()
  await practiceLink().hover()
  await page.keyboard.down(modifier)
  const preview = page.locator('.link-preview-body')
  await expect(preview).toContainText('Clear formatting')
  await page.keyboard.up(modifier)
  await expect(preview).toContainText('Make a word bold')
  await expect(preview).toContainText('Select the word below.')
  await expect(preview).not.toContainText('%%')
  // The second answer already matches. A preview must still show it as unchecked.
  const shown = preview.locator('.cm-exercise-badge')
  await expect(shown).toHaveText(['○ To do', '○ To do'])
  expect(await page.evaluate(() => localStorage.getItem('stemma.exercises'))).toBeNull()

  // Editing the title reveals its checks, just as in a tab.
  await preview.locator('.cm-line').filter({ hasText: 'Make a word bold' }).click()
  await expect(preview).toContainText('%%has **word**%%')
  await expect(preview).not.toContainText('%%re')
  await preview.getByText('A word here.').click()
  await expect(preview).not.toContainText('%%')
})

test('previews the latest exercise results and distinguishes earlier completions', async () => {
  await fs.writeFile(path.join(workspace, 'practice.md'), [
    '> [!exercise] First %%has one%%',
    '',
    'one',
    '',
    // Even exercises with the same title can have different current results.
    '> [!exercise] First %%has two%%',
    '',
    'two',
    '',
    '> [!exercise] Third %%has three%%',
    '',
    'Last line'
  ].join('\n'))
  await fs.writeFile(path.join(workspace, 'Index.md'), '[[practice]]\n\nLast line')
  await treeItem('practice.md').click()
  await expect(badges()).toHaveText(['✓ Done', '✓ Done', '○ To do'])
  await panel().getByText('two', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('Backspace')
  await expect(badges()).toHaveText(['✓ Done', '✓ Done before', '○ To do'])

  await treeItem('Index.md').click()
  const index = editor('Index.md')
  await index.getByText('Last line').click()
  await practiceLink().hover()
  await page.keyboard.down(modifier)
  const preview = page.locator('.link-preview-body')
  await expect(preview.locator('.cm-exercise-badge')).toHaveText(['✓ Done', '✓ Done before', '○ To do'])
  await page.keyboard.up(modifier)
  await expect(preview.locator('.cm-exercise-done')).toContainText('First')
  await expect(preview).not.toContainText('%%')
})

test('adjusts the welcome page in place and leads through the guide to the learning path', async () => {
  test.setTimeout(90_000)
  await app.close()
  const packaged = process.env.STEMMA_APP
  const closed = await electron.launch({
    ...(packaged ? { executablePath: packaged } : {}),
    args: [...(packaged ? [] : ['.']), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      STEMMA_WORKSPACE: path.join(base, 'not-there'),
      STEMMA_USER_DATA: path.join(base, 'user-data-guide'),
      STEMMA_LOCALE: 'en'
    }
  })
  try {
    const window = await closed.firstWindow()
    const guide = window.locator('.welcome-guide')
    const welcome = window.locator('.welcome')
    const art = welcome.locator('.welcome-art')
    const tool = (name: string) => welcome.locator('.welcome-tools').getByRole('button', { name, exact: true })
    const start = welcome.getByRole('button', { name: 'Getting started', exact: true })
    await expect(start).toBeVisible()
    await expect(guide).toBeHidden()
    await expect(welcome.locator('.env-check')).toHaveCount(0)
    await expect(welcome.getByRole('button', { name: 'Learning Path', exact: true })).toBeVisible()

    await tool('Language').click()
    await tool('简体中文').click()
    await expect(welcome.getByRole('button', { name: '进入沙盒' })).toBeVisible()
    await tool('语言').click()
    await tool('English').click()
    await tool('Appearance').click()
    await tool('Dark').click()
    await expect(art).toHaveAttribute('src', /stemma-dark/)
    await tool('Welcome artwork').click()
    await expect(art).toHaveCount(0)
    await tool('Welcome artwork').click()
    const paper = welcome.locator('[data-scene="paper"]')
    await paper.hover()
    await expect(art).toHaveAttribute('src', /paper-dark/)
    await window.keyboard.press('Escape')
    await expect(art).toHaveAttribute('src', /stemma-dark/)
    await expect(tool('Appearance')).toBeFocused()
    await start.click()
    await expect(guide).toBeVisible()
    await expect(art).toHaveAttribute('src', /stemma-dark-guide/)
    const language = guide.getByRole('button', { name: 'Language' })
    await language.click()
    await expect(welcome.getByRole('dialog')).toBeVisible()
    await language.click()
    await expect(welcome.getByRole('dialog')).toHaveCount(0)
    await guide.getByRole('button', { name: 'Appearance' }).click()
    await paper.click()
    await expect(art).toHaveAttribute('src', /paper-dark-guide/)
    await guide.getByRole('button', { name: 'Next step' }).click()
    await guide.getByRole('button', { name: 'Environment' }).click()
    const check = welcome.locator('.env-check')
    await expect(check.getByRole('status')).not.toHaveText('Checking…', { timeout: 60_000 })
    await expect(check.locator('.env-check-row').first()).toBeHidden()
    await expect(guide).toContainText('PDF')
    await check.getByRole('button', { name: 'Notebooks', exact: true }).focus()
    await window.keyboard.press('Enter')
    await expect(check.locator('[data-item="jupyter"]')).toBeVisible()
    await expect(check.locator('[data-item="latex"]')).toHaveCount(0)
    await check.getByText('Show each program').click()
    await expect(check.locator('.env-check-row[data-item="python"]')).toBeVisible()

    // Change tools here and return to the same step. The full settings never open.
    await tool('Runtimes').click()
    await expect(welcome.getByRole('combobox', { name: 'Python', exact: true })).toBeVisible()
    await tool('LaTeX').click()
    const builder = welcome.getByRole('combobox', { name: 'Build with' })
    await builder.selectOption('tectonic')
    await expect(builder).toHaveValue('tectonic')
    await expect(window.locator('.settings-standalone')).toHaveCount(0)
    // Clicking text can leave focus on the document. Escape still closes one layer at a time.
    await welcome.getByRole('dialog').getByRole('heading').click()
    await window.keyboard.press('Escape')
    await expect(guide.getByRole('button', { name: 'Environment' })).toBeFocused()
    await expect(guide.getByRole('heading')).toHaveText('Write your first note')
    await guide.getByRole('heading').click()
    await window.keyboard.press('Escape')
    await expect(guide).toBeHidden()
    await expect(start).toBeFocused()
    await expect(art).toHaveAttribute('src', /paper-dark/)
    await tool('Environment').click()
    await tool('LaTeX').click()
    await expect(builder).toHaveValue('tectonic')
    await tool('Environment').click()
    await expect(welcome.getByRole('dialog')).toHaveCount(0)

    // The guide counts only the built-in exercises, not the user's own.
    await window.evaluate(() => localStorage.setItem('stemma.exercises', JSON.stringify({
      'sandbox|practice': { total: 3, done: ['First', 'Second'] },
      '/coursework|practice': { total: 3, done: ['First'] }
    })))
    await start.click()
    await guide.getByRole('button', { name: 'Open your own folder' }).click()
    await expect(guide.getByRole('button', { name: 'Open Folder…' })).toBeVisible()
    await guide.getByRole('button', { name: 'Previous step' }).click()
    await expect(guide.locator('.welcome-guide-progress')).toHaveText('Sandbox exercises completed: 2 · Notes: 1')

    // The sandbox opens on its learning path.
    await guide.getByRole('button', { name: 'Start the Learning Path' }).click()
    await expect(window.locator('.sandbox-badge')).toBeVisible()
    await expect(window.locator('.editor-panel[data-path="Learning path.md"]')).toContainText('A Note basics')
  } finally {
    await closed.close()
  }
})

test('is in Chinese for a Chinese interface', async () => {
  await app.close()
  await launch('zh-CN')
  await fs.writeFile(path.join(workspace, 'practice.md'), NOTE)
  await treeItem('practice.md').click()
  await panel().getByText('last line').click()
  await expect(badges().first()).toHaveText('○ 待做')
  await expect(status()).toHaveText('练习 0/4')
})

test('checks the destination and tab of a link, not just whether the note was open', async () => {
  await fs.writeFile(path.join(workspace, 'Target.md'), 'Target note\n')
  await fs.writeFile(path.join(workspace, 'practice.md'), [
    '> [!exercise] Here %%event link:here Target.md%%',
    '',
    '> [!exercise] New tab %%event link:tab Target.md%%',
    '',
    '[[Target]]',
    '',
    'Last line'
  ].join('\n'))
  await treeItem('Target.md').click()
  await expect(editor('Target.md')).toBeVisible()
  await treeItem('practice.md').click()
  await expect(status()).toHaveText('Exercises 0/2')
  await panel().getByText('Last line').click()
  await panel().locator('.cm-wikilink').click()
  await expect(editor('Target.md')).toBeVisible()
  await page.locator('.nav-back').click()
  await expect(status()).toHaveText('Exercises 1/2')
  await panel().getByText('Last line').click()
  await panel().locator('.cm-wikilink').click({ modifiers: [modifier] })
  await expect(editor('Target.md')).toBeVisible()
  await page.locator('.dv-tab', { hasText: 'practice.md' }).click()
  await expect(status()).toHaveText('✓ Exercises 2/2')
})
