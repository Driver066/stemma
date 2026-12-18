import { expect, test } from '@playwright/test'
import { gunzipSync } from 'node:zlib'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, installed, modifier, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const hasLatexmk = installed('latexmk')
const hasTectonic = installed('tectonic')

/** The start of the SyncTeX file of a build, to show when a check of it fails. */
async function synctexOf(stem: string): Promise<string> {
  const base = path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'latex-build')
  for (const dir of await fs.readdir(base).catch(() => [])) {
    const data = await fs.readFile(path.join(base, dir, `${stem}.synctex.gz`)).catch(() => null)
    if (data) return gunzipSync(data).toString('utf8').split('\n').slice(0, 80).join('\n')
  }
  return 'no SyncTeX file'
}

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

const MAIN = [
  '\\documentclass{article}',
  '\\begin{document}',
  'Kinetic energy $E = \\frac{1}{2} m v^2$.',
  '',
  '\\input{parts/second}',
  '\\foo',
  '\\end{document}',
  ''
].join('\n')

const panel = () => page.locator('.output-panel')
const pdf = (file: string) => page.locator(`.pdf-panel[data-path="${file}"]`)

/** Opens a file from the tree, opening the folders on its way. */
async function openTex(relPath: string): Promise<void> {
  const parts = relPath.split('/')
  for (const name of parts) await treeItem(name).click()
  await expect(editor(relPath).locator('.cm-content')).not.toBeEmpty()
}

async function useTool(tool: 'latexmk' | 'tectonic'): Promise<void> {
  await page.evaluate((texTool) => window.stemma.settings.update({ texTool }), tool)
  await expect.poll(async () => (await storedSettings()).texTool).toBe(tool)
}

for (const tool of ['latexmk', 'tectonic'] as const) {
  test(`builds a document with ${tool}, shows the PDF beside it, and leads to its mistakes`, async () => {
    test.skip(tool === 'latexmk' ? !hasLatexmk : !hasTectonic, `${tool} is not installed`)
    test.setTimeout(240_000)
    await useTool(tool)
    await write('paper/main.tex', MAIN)
    await write('paper/parts/second.tex', 'Momentum $p = m v$.\n')
    await openTex('paper/main.tex')

    await page.keyboard.press(`${modifier}+Enter`)
    // The PDF opens in a split beside the document, and the document keeps the keyboard.
    await expect(pdf('paper/main.pdf').locator('.textLayer').first()).toContainText('Kinetic energy', {
      timeout: 180_000
    })
    await expect(page.locator('.dv-groupview')).toHaveCount(2)
    await expect(pdf('paper/main.pdf').locator('.textLayer').first()).toContainText('Momentum')

    // The unknown command is an error that leads to its line, listed once,
    // though Tectonic prints what its log says too.
    const problem = panel().locator('.latex-problem[data-severity="error"]')
    await expect(problem).toHaveText([/^(?=[\s\S]*main\.tex:6)(?=[\s\S]*\\foo)/])
    await expect(panel().locator('.output-status')).toHaveText('Errors: 1')
    await expect(page.locator('.tex-status')).toHaveText('Errors: 1')
    const source = editor('paper/main.tex')
    await expect(source.locator('.cm-lintRange-error')).toHaveCount(1)
    await problem.locator('button').click()
    await expect(page.locator('.status-bar')).toContainText('Ln 6')

    // Fixing it and saving builds again by itself, and the PDF follows.
    await page.keyboard.press('End')
    await page.keyboard.press('Shift+Home')
    await page.keyboard.type('Work done $W = F d$.')
    await expect(pdf('paper/main.pdf').locator('.textLayer').first()).toContainText('Work done', { timeout: 120_000 })
    await expect(panel().locator('.output-status')).toHaveText(/Built in/)
    await expect(page.locator('.tex-status')).toHaveCount(0)
    await expect(source.locator('.cm-lintRange-error')).toHaveCount(0)
    expect((await fs.stat(path.join(workspace, 'paper', 'main.pdf'))).size).toBeGreaterThan(1000)
    // The files a build makes along the way stay out of the folder.
    expect((await fs.readdir(path.join(workspace, 'paper'))).sort()).toEqual(['main.pdf', 'main.tex', 'parts'])
  })
}

test('builds the document a part names as its root', async () => {
  test.skip(!hasLatexmk, 'latexmk is not installed')
  test.setTimeout(120_000)
  await write('paper/main.tex', MAIN.replace('\\foo\n', ''))
  await write('paper/parts/second.tex', '% !TeX root = ../main.tex\nMomentum $p = m v$.\n')
  await openTex('paper/parts/second.tex')
  await page.locator('.build-button').click()
  await expect(pdf('paper/main.pdf').locator('.textLayer').first()).toContainText('Momentum', { timeout: 90_000 })

  // With the PDF gone and nothing changed, latexmk finds its own copy up to
  // date; building again still brings the PDF back.
  await fs.rm(path.join(workspace, 'paper', 'main.pdf'))
  await expect(treeItem('main.pdf')).toHaveCount(0)
  await page.locator('.build-button').click()
  await expect(pdf('paper/main.pdf').locator('.textLayer').first()).toContainText('Momentum', { timeout: 90_000 })
  await expect(page.locator('.tex-status')).toHaveCount(0)
})

test('says when the build tool cannot be found', async () => {
  await page.evaluate(() => window.stemma.settings.update({ texCommand: '/no/such/latexmk' }))
  await expect.poll(async () => (await storedSettings()).texCommand).toBe('/no/such/latexmk')
  await write('a.tex', '\\documentclass{article}\\begin{document}x\\end{document}\n')
  await openTex('a.tex')
  await page.locator('.build-button').click()
  await expect(panel().locator('.latex-view')).toContainText('Could not find /no/such/latexmk to build LaTeX', {
    timeout: 10000
  })
  await expect(page.locator('.tex-status')).toHaveText('The build failed')
})

test('shows the LaTeX settings and the tool it finds', async () => {
  await page.locator('.title-bar').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'LaTeX', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Build with' })).toHaveValue('latexmk')
  await expect(page.getByRole('combobox', { name: 'TeX engine' })).toHaveValue('pdflatex')
  await expect(page.locator('.settings-tool')).toHaveAttribute('data-found', String(hasLatexmk), { timeout: 10000 })
  await page.getByRole('combobox', { name: 'Build with' }).selectOption('tectonic')
  await expect(page.getByRole('combobox', { name: 'TeX engine' })).toHaveCount(0)
  await expect.poll(async () => (await storedSettings()).texTool).toBe('tectonic')
})

test('goes from a line of the source to the PDF and back', async () => {
  // Exercise both SyncTeX writers across the CI matrix.
  const tool = hasTectonic && (!hasLatexmk || process.platform !== 'linux') ? 'tectonic' : 'latexmk'
  test.skip(!hasLatexmk && !hasTectonic, 'no LaTeX build tool is installed')
  test.setTimeout(240_000)
  await useTool(tool)
  await write('paper/main.tex', MAIN.replace('\\foo\n', ''))
  await write('paper/parts/second.tex', 'Momentum $p = m v$.\n')
  await openTex('paper/main.tex')
  await page.keyboard.press(`${modifier}+Enter`)
  const viewer = pdf('paper/main.pdf')
  await expect(viewer.locator('.textLayer').first()).toContainText('Momentum', { timeout: 180_000 })
  await expect(page.locator('.sync-button')).toBeVisible()

  // From the line under the cursor to the words it made, marked for a moment.
  await editor('paper/main.tex').locator('.cm-line', { hasText: 'Kinetic' }).click()
  await page.keyboard.press(`${modifier}+Alt+j`)
  await expect(viewer.locator('.sync-mark').first()).toBeVisible()
  // The mark covers the words of that line.
  const mark = (await viewer.locator('.sync-mark').first().boundingBox())!
  const words = (await viewer.locator('.textLayer span', { hasText: 'Kinetic' }).first().boundingBox())!
  expect(Math.abs(mark.y + mark.height / 2 - (words.y + words.height / 2))).toBeLessThan(words.height)
  expect(mark.x, await synctexOf('main')).toBeLessThanOrEqual(words.x + 2)
  await expect(viewer.locator('.sync-mark')).toHaveCount(0, { timeout: 10000 })
  await page.locator('.sync-button').click()
  await expect(viewer.locator('.sync-mark').first()).toBeVisible()

  // From a word on the page to its line, in the file that the document inputs too.
  await viewer.locator('.textLayer span', { hasText: 'Momentum' }).first().click({ modifiers: [modifier] })
  await expect(editor('paper/parts/second.tex')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 1')
  await viewer.locator('.textLayer span', { hasText: 'Kinetic' }).first().click({ modifiers: [modifier] })
  await expect(editor('paper/main.tex')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 3')

  // A PDF hidden behind another tab of its group comes to the front.
  await write('notes.md', 'Notes\n')
  await viewer.locator('.textLayer').first().click()
  await treeItem('notes.md').click()
  await expect(viewer).toBeHidden()
  await page.locator('.dv-tab', { hasText: 'main.tex' }).click()
  await page.locator('.sync-button').click()
  await expect(viewer.locator('.sync-mark').first()).toBeVisible()
  await expect(editor('paper/main.tex')).toBeVisible()
})

test('LaTeX colors update the preview and open file, independently for each look', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', colorTheme: 'glacier' }))
  await write('colors.tex', '\\section{Motion}\n\\begin{equation}\nh = \\frac{1}{2} \\label{eq:h}\n\\end{equation}\nSee \\eqref{eq:h}.')
  await openTex('colors.tex')
  const source = editor('colors.tex')
  const frac = source.locator('.latex-math-command')
  await expect(frac).toHaveCSS('color', 'rgb(120, 214, 176)')
  await expect(source.locator('.latex-title')).toHaveCSS('font-weight', '700')
  await expect(source.locator('.latex-reference')).toHaveText(['eq:h', 'eq:h'])
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'settings'))
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click()
  const group = page.locator('.settings-group').filter({ hasText: 'LaTeX syntax highlighting' })
  const picker = group.getByLabel('Math commands', { exact: true })
  await expect(picker).toHaveValue('#78d6b0')
  await picker.fill('#ff1234')
  await expect(group.locator('.latex-math-command').first()).toHaveCSS('color', 'rgb(255, 18, 52)')
  await expect.poll(async () => (await storedSettings()).latexColors).toEqual({ light: {}, dark: { 'latex-math-command': '#ff1234' } })
  await group.locator('label', { hasText: 'Light' }).click()
  await expect(picker).toHaveValue('#08704e')
  await page.locator('.dv-tab', { hasText: 'colors.tex' }).click()
  await expect(frac).toHaveCSS('color', 'rgb(255, 18, 52)')
  await page.locator('.dv-tab', { hasText: 'Settings' }).click()
  await group.locator('label', { hasText: 'Dark' }).click()
  await group.getByRole('button', { name: 'Follow the theme', exact: true }).click()
  await expect(picker).toHaveValue('#78d6b0')
  await expect.poll(async () => (await storedSettings()).latexColors).toEqual({ light: {}, dark: {} })
})
