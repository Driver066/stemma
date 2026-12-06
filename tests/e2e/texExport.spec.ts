import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Settings } from '../../src/shared/settings'
import { app, editor, modifier, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

function installed(command: string): boolean {
  try {
    execFileSync(command, ['--version'], { stdio: 'ignore', timeout: 20000 })
    return true
  } catch {
    return false
  }
}

// Tectonic where latexmk is missing, as on the macOS and Windows machines of CI.
const buildTool: Settings['texTool'] | null = installed('latexmk') ? 'latexmk' : installed('tectonic') ? 'tectonic' : null

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

const NOTE = [
  '# Problem 1',
  '',
  'Newton: $F = ma$, about 5% of the work.',
  '',
  '> [!theorem] Work and energy',
  '> $$W = \\Delta K$$',
  '',
  '- one',
  '- two',
  '',
  // A name with a space and Chinese letters, as Obsidian names a pasted picture.
  '![[图 1.png]]',
  ''
].join('\n')

test('exports a note to LaTeX beside it, ready to build', async () => {
  test.setTimeout(240_000)
  await fs.writeFile(path.join(workspace, '图 1.png'), Buffer.from(PNG, 'base64'))
  await fs.writeFile(path.join(workspace, 'notes', 'hw1.md'), NOTE)
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('Unsaved words.')

  await menuCommand('export-tex')
  await expect(page.locator('.app-toast')).toHaveText('Exported hw1.tex.')
  const tex = await fs.readFile(path.join(workspace, 'notes', 'hw1.tex'), 'utf8')
  expect(tex).toContain('% Made by Stemma from notes/hw1.md with the export profile "Article".')
  expect(tex).toContain('\\section{Problem 1}')
  expect(tex).toContain('about 5\\% of the work')
  expect(tex).toContain('\\begin{theorem}[{Work and energy}]')
  expect(tex).toContain('\\includegraphics[width=0.8\\linewidth]{\\detokenize{../图 1.png}}')
  expect(tex).toContain('Unsaved words.')
  // The LaTeX opens beside the note.
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(editor('notes/hw1.tex')).toBeVisible()
  await expect(editor('notes/hw1.md')).toBeVisible()

  // Exporting again replaces what an export wrote, and the open file follows.
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(' More.')
  await menuCommand('export-tex')
  await expect.poll(() => fs.readFile(path.join(workspace, 'notes', 'hw1.tex'), 'utf8')).toContain('More.')
  await editor('notes/hw1.tex').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await expect(editor('notes/hw1.tex').locator('.cm-content')).toContainText('More.')

  if (!buildTool) return
  // The LaTeX builds as it is.
  await page.evaluate((texTool) => window.stemma.settings.update({ texTool }), buildTool)
  await expect.poll(async () => (await storedSettings()).texTool).toBe(buildTool)
  await editor('notes/hw1.tex').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(page.locator('.pdf-panel[data-path="notes/hw1.pdf"] .textLayer').first()).toContainText('Problem', {
    timeout: 180_000
  })
  await expect(page.locator('.tex-status')).toHaveCount(0)
})

test('leaves alone a LaTeX file that an export did not make', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'hw2.md'), 'New text.\n')
  await fs.writeFile(path.join(workspace, 'notes', 'hw2.tex'), '\\documentclass{article}% my own\n')
  await treeItem('notes').click()
  await treeItem('hw2.md').click()
  await expect(editor('notes/hw2.md').locator('.cm-content')).toContainText('New text.')
  await menuCommand('export-tex')
  await expect(page.locator('.app-notice')).toContainText('hw2.tex is already there and was not made by an export')
  expect(await fs.readFile(path.join(workspace, 'notes', 'hw2.tex'), 'utf8')).toBe('\\documentclass{article}% my own\n')
})

test('edits the export profiles in the settings', async () => {
  await page.locator('.title-bar').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'LaTeX', exact: true }).click()
  const profile = page.getByRole('combobox', { name: 'Export profile' })
  await expect(profile).toHaveValue('article')
  await page.getByRole('button', { name: 'Duplicate' }).click()
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Article (copy)')
  await page.getByRole('textbox', { name: 'Headings' }).fill('chapter, section')
  await page.getByRole('combobox', { name: 'Display math' }).selectOption('equation*')
  await expect
    .poll(async () => {
      // The file can be missing for a moment while it is replaced, on Windows.
      const settings = (await storedSettings()) as unknown as Partial<Settings>
      return settings.texExportProfiles?.find((candidate) => candidate.id === settings.texExportProfile)
    })
    .toMatchObject({ name: 'Article (copy)', headings: ['chapter', 'section'], displayMath: 'equation*' })

  // Without the whole document, the class and preamble have nothing to do.
  await page.getByRole('switch', { name: 'Whole document' }).click()
  await expect(page.getByRole('textbox', { name: 'Preamble' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(profile).toHaveValue('article')
  await expect.poll(async () => ((await storedSettings()) as unknown as Partial<Settings>).texExportProfiles?.length).toBe(2)
})

test('exports a note in Chinese with a profile that can show it', async () => {
  await fs.writeFile(path.join(workspace, 'notes', '中文.md'), '| 名称 | 公式 |\n| --- | --- |\n| 绝对值 | $|x|$ |\n')
  await treeItem('notes').click()
  await treeItem('中文.md').click()
  await expect(editor('notes/中文.md')).toBeVisible()
  await menuCommand('export-tex')
  await expect(page.locator('.app-toast')).toContainText('with the profile “中文文章（ctex）”')
  const tex = await fs.readFile(path.join(workspace, 'notes', '中文.tex'), 'utf8')
  expect(tex).toContain('\\documentclass[zihao=-4,a4paper]{ctexart}')
  expect(tex).toContain('绝对值 & $|x|$ \\\\')
  // The choice in the settings stays as it was.
  expect((await storedSettings()).texExportProfile ?? 'article').toBe('article')
})

test('keeps the chosen profile when Chinese is only in front matter or comments', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'hw2.md'), '---\ntags: [作业]\n---\n\n$F = ma$ %%记得检查%%\n')
  await treeItem('notes').click()
  await treeItem('hw2.md').click()
  await expect(editor('notes/hw2.md')).toBeVisible()
  await menuCommand('export-tex')
  await expect(page.locator('.app-toast')).toHaveText('Exported hw2.tex.')
  const tex = await fs.readFile(path.join(workspace, 'notes', 'hw2.tex'), 'utf8')
  expect(tex).toContain('with the export profile "Article".')
})

test('exports a note to LaTeX and builds the PDF beside it', async () => {
  test.setTimeout(240_000)
  await fs.writeFile(path.join(workspace, 'notes', 'hw3.md'), '# Problem 3\n\n$E = mc^2$\n')
  await treeItem('notes').click()
  await treeItem('hw3.md').click()
  await expect(editor('notes/hw3.md').locator('.cm-content')).toContainText('Problem 3')
  if (buildTool) {
    await page.evaluate((texTool) => window.stemma.settings.update({ texTool }), buildTool)
    await expect.poll(async () => (await storedSettings()).texTool).toBe(buildTool)
  } else {
    // A build tool that is not there: the build says so in the panel below.
    await page.evaluate(() => window.stemma.settings.update({ texTool: 'latexmk', texCommand: 'no-such-latexmk' }))
    await expect.poll(async () => (await storedSettings()).texCommand).toBe('no-such-latexmk')
  }

  await menuCommand('export-tex-build')
  await expect(page.locator('.app-toast')).toHaveText('Exported hw3.tex. Building the PDF…')
  expect(await fs.readFile(path.join(workspace, 'notes', 'hw3.tex'), 'utf8')).toContain('\\section{Problem 3}')
  // The LaTeX is built, not opened.
  await expect(editor('notes/hw3.tex')).toHaveCount(0)
  if (!buildTool) {
    await expect(page.getByText('Could not find no-such-latexmk to build LaTeX.')).toBeVisible({ timeout: 30_000 })
    return
  }
  // The PDF opens beside the note.
  await expect(page.locator('.pdf-panel[data-path="notes/hw3.pdf"] .textLayer').first()).toContainText('Problem', {
    timeout: 180_000
  })
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(editor('notes/hw3.md')).toBeVisible()
})
