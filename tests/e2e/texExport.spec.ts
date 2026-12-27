import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Settings } from '../../src/shared/settings'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'
import { app, editor, installed, modifier, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

// Keep testing exports with Tectonic on macOS and Windows even with both tools installed.
const tools = process.platform === 'linux' ? (['latexmk', 'tectonic'] as const) : (['tectonic', 'latexmk'] as const)
const buildTool: Settings['texTool'] | null = tools.find(installed) ?? null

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

test('exports plots as pictures beside the LaTeX, or as TikZ', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'fall.md'), '$g = 9.8$ and $v := 2$\n\n```plot\ny = g x^2 / 2\n```\n')
  // A picture of that name that no export made is left alone.
  await fs.writeFile(path.join(workspace, 'notes', 'fall-plot-1.png'), Buffer.from(PNG, 'base64'))
  await treeItem('notes').click()
  await treeItem('fall.md').click()
  await menuCommand('export-tex')
  await expect(page.locator('.app-toast')).toHaveText('Exported fall.tex.')
  const tex = await fs.readFile(path.join(workspace, 'notes', 'fall.tex'), 'utf8')
  expect(tex).toContain('\\includegraphics[width=0.8\\linewidth]{fall-plot-1-2.png}')
  expect((await fs.readFile(path.join(workspace, 'notes', 'fall-plot-1.png'))).toString('base64')).toBe(PNG)
  expect(tex).toContain('$g = 9.8$')
  expect(tex).toContain('$v \\coloneqq 2$')
  expect(tex).toContain('\\usepackage{mathtools}')
  const picture = await fs.readFile(path.join(workspace, 'notes', 'fall-plot-1-2.png'))
  expect(picture.subarray(1, 4).toString()).toBe('PNG')

  const profiles = DEFAULT_TEX_PROFILES.map((profile) => ({ ...profile, plots: 'tikz' as const }))
  await page.evaluate((texExportProfiles) => window.stemma.settings.update({ texExportProfiles }), profiles)
  await expect.poll(async () => ((await storedSettings()).texExportProfiles as { plots?: string }[] | undefined)?.[0]?.plots).toBe('tikz')
  // The window hears of the new settings a moment after they are stored: an export before then still makes pictures.
  await expect
    .poll(async () => {
      await menuCommand('export-tex')
      return fs.readFile(path.join(workspace, 'notes', 'fall.tex'), 'utf8')
    })
    .toContain('\\begin{tikzpicture}')
})

test('replaces the plot pictures of an earlier export', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'wave.md'), '```plot\ny = \\sin x\n```\n')
  await treeItem('notes').click()
  await treeItem('wave.md').click()
  await menuCommand('export-tex')
  await expect.poll(() => fs.readFile(path.join(workspace, 'notes', 'wave.tex'), 'utf8').catch(() => '')).toContain('{wave-plot-1.png}')
  const first = (await fs.stat(path.join(workspace, 'notes', 'wave-plot-1.png'))).mtimeMs
  await fs.writeFile(path.join(workspace, 'notes', 'wave.md'), '```plot\ny = \\cos x\n```\n')
  await menuCommand('export-tex')
  await expect.poll(async () => (await fs.stat(path.join(workspace, 'notes', 'wave-plot-1.png'))).mtimeMs).toBeGreaterThan(first)
  expect(await fs.readFile(path.join(workspace, 'notes', 'wave.tex'), 'utf8')).toContain('{wave-plot-1.png}')
  await expect(fs.stat(path.join(workspace, 'notes', 'wave-plot-1-2.png'))).rejects.toThrow()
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
  await fs.writeFile(path.join(workspace, 'notes', 'hw3.md'), '# Problem 3\n\n==Energy== $E = mc^2$\n')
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
  const panel = page.locator('.pdf-panel[data-path="notes/hw3.pdf"]')
  await expect(panel.locator('.textLayer').first()).toContainText('Problem', { timeout: 180_000 })
  // Check the rendered page. A no-op \hl still puts "Energy" in the text layer.
  const yellowPixels = () => panel.locator('.canvasWrapper canvas').first().evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 235 && data[i + 1] > 220 && data[i + 2] < 190) count++
    }
    return count
  })
  await expect.poll(yellowPixels, { timeout: 10_000 }).toBeGreaterThan(30)
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(editor('notes/hw3.md')).toBeVisible()
})

/** A PDF of one empty page. */
const EMPTY_PDF = [
  '%PDF-1.4',
  '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
  '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
  '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj',
  'trailer << /Root 1 0 R >>',
  '%%EOF',
  ''
].join('\n')

test('opens the PDF beside the note when a failed build had another queued behind it', async () => {
  // The stand-in for latexmk is a script, which Windows does not run by itself.
  test.skip(process.platform === 'win32')
  // Tool discovery can spend five seconds probing --version alone on a busy
  // runner. Allow for startup separately from the two-second overlap below.
  test.setTimeout(75_000)
  // It fails slowly the first time, without a PDF, and writes one the second.
  const tools = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-fake-tex-'))
  const fake = path.join(tools, 'fake-latexmk')
  await fs.writeFile(
    fake,
    [
      '#!/usr/bin/env node',
      "const fs = require('fs'), path = require('path')",
      "if (process.argv.includes('--version')) { console.log('Latexmk, fake'); process.exit(0) }",
      `const count = path.join(${JSON.stringify(tools)}, 'count')`,
      "const runs = fs.existsSync(count) ? Number(fs.readFileSync(count, 'utf8')) + 1 : 1",
      'fs.writeFileSync(count, String(runs))',
      "if (runs === 1) setTimeout(() => process.exit(1), 2000)",
      'else {',
      "  const outDir = process.argv.find((arg) => arg.startsWith('-outdir=')).slice('-outdir='.length)",
      "  const file = process.argv[process.argv.length - 1].replace(/\\.tex$/, '.pdf')",
      `  fs.writeFileSync(path.join(outDir, file), ${JSON.stringify(EMPTY_PDF)})`,
      '}',
      ''
    ].join('\n'),
    { mode: 0o755 }
  )
  await page.evaluate((texCommand) => window.stemma.settings.update({ texTool: 'latexmk', texCommand }), fake)
  await expect.poll(async () => (await storedSettings()).texCommand).toBe(fake)

  await fs.writeFile(path.join(workspace, 'notes', 'hw4.md'), '# Problem 4\n')
  await treeItem('notes').click()
  await treeItem('hw4.md').click()
  await expect(editor('notes/hw4.md').locator('.cm-content')).toContainText('Problem 4')
  await menuCommand('export-tex-build')
  await expect.poll(
    () => fs.readFile(path.join(tools, 'count'), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error
      return ''
    }),
    { timeout: 20_000, intervals: [50, 100, 200], message: 'The first latexmk process has started' }
  ).toBe('1')
  // Asked again while the first build runs: this one waits for it.
  await menuCommand('export-tex-build')
  await expect(page.locator('.pdf-panel[data-path="notes/hw4.pdf"]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(editor('notes/hw4.md')).toBeVisible()
})

test('compares a hand-edited export and protects both its source and plot on cancel or copy', async () => {
  const file = (ext: string) => path.join(workspace, 'motion' + ext)
  await fs.writeFile(file('.md'), 'Initial words.\n\n```plot\ny = x\n```\n')
  await treeItem('motion.md').click()
  await menuCommand('export-tex')
  const tex = editor('motion.tex').locator('.cm-content')
  // CodeMirror may only render the preamble in a short window. Bring the body into view.
  await tex.click()
  await page.keyboard.press(modifier + '+End')
  await expect(tex).toContainText('Initial words.')
  const original = (await fs.readFile(file('.tex'), 'utf8')).replace('Initial words.', 'Instructor comments.')
  await fs.writeFile(file('.tex'), original)
  await expect(tex).toContainText('Instructor comments.')
  const image = await fs.stat(file('-plot-1.png'))
  await editor('motion.md').getByText('Initial words.').click()
  await menuCommand('export-tex')
  const dialog = page.locator('.version-dialog')
  await dialog.getByRole('button', { name: /Compare changes/ }).click()
  await expect(dialog.locator('[data-kind=removed]')).toContainText('Instructor comments.')
  await expect(dialog.locator('[data-kind=added]')).toContainText('Initial words.')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect((await fs.stat(file('-plot-1.png'))).mtimeMs).toBe(image.mtimeMs)
  await menuCommand('export-tex')
  await dialog.getByRole('button', { name: 'Save as new file' }).click()
  await expect(editor('motion-2.tex')).toBeVisible()
  expect(await fs.readFile(file('.tex'), 'utf8')).toBe(original)
  expect(await fs.readFile(file('-2.tex'), 'utf8')).toContain('{motion-2-plot-1.png}')
  expect((await fs.stat(file('-plot-1.png'))).mtimeMs).toBe(image.mtimeMs)
})

test('rechecks a reviewed export before overwrite and protects unsaved edits', async () => {
  const file = path.join(workspace, 'README.tex')
  await treeItem('README.md').click()
  await menuCommand('export-tex')
  await expect(editor('README.tex')).toBeVisible()
  const original = await fs.readFile(file, 'utf8')
  await fs.writeFile(file, original + '% changed\n')
  await editor('README.md').locator('.cm-content').click()
  await menuCommand('export-tex')
  const dialog = page.locator('.version-dialog')
  await dialog.getByRole('button', { name: 'Overwrite…' }).click()
  await fs.writeFile(file, original + '% another change\n')
  await dialog.getByRole('button', { name: 'Confirm overwrite' }).click()
  await expect(page.locator('.app-notice')).toContainText('changed again')
  expect(await fs.readFile(file, 'utf8')).toContain('another change')
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  const tex = editor('README.tex').locator('.cm-content')
  await tex.click()
  await page.keyboard.press(modifier + '+End')
  // Wait for the file watcher to deliver the second external edit. Typing
  // against the previous version would correctly put the editor in conflict.
  await expect(tex).toContainText('% another change')
  await page.keyboard.press(modifier + '+End')
  await page.keyboard.type('unsaved')
  await editor('README.md').locator('.cm-content').click()
  await menuCommand('export-tex')
  await expect(dialog).toContainText('unsaved edits')
  await expect(dialog.getByRole('button', { name: 'Overwrite…' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save as new file' }).click()
  await expect(editor('README-2.tex')).toBeVisible()
  await treeItem('README.tex').click()
  await expect(editor('README.tex').locator('.cm-content')).toContainText('unsaved')
  await menuCommand('save')
  await expect(editor('README.tex')).toHaveAttribute('data-save-state', 'saved')
  expect(await fs.readFile(file, 'utf8')).toBe(original + '% another change\nunsaved')
})

test('a header alone cannot authorize overwriting an older LaTeX export', async () => {
  const target = path.join(workspace, 'README.tex')
  const previous = '% Made by Stemma from README.md with the export profile "Article".\nHand-edited content.\n'
  await fs.writeFile(target, previous)
  await treeItem('README.md').click()
  await menuCommand('export-tex')
  const dialog = page.locator('.version-dialog')
  await expect(dialog).toBeVisible()
  expect(await fs.readFile(target, 'utf8')).toBe(previous)
  await dialog.getByRole('button', { name: 'Overwrite…' }).click()
  expect(await fs.readFile(target, 'utf8')).toBe(previous)
  await dialog.getByRole('button', { name: 'Confirm overwrite' }).click()
  await expect(editor('README.tex')).toBeVisible()
  expect(await fs.readFile(target, 'utf8')).toContain('Coursework')
})
