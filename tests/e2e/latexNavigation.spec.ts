import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function open(name: string, text: string) {
  await fs.writeFile(path.join(workspace, name), text)
  await treeItem(name).click()
  const panel = editor(name)
  await expect(panel.locator('.cm-lineWrapping')).toBeVisible()
  await panel.locator('.editor-body').evaluate(el => { el.style.width = '790px' })
  return panel
}

async function go(pos: string) {
  await page.locator('.status-position').click()
  await page.locator('.command-prompt').waitFor()
  await page.keyboard.type(pos)
  await page.keyboard.press('Enter')
}

test('the sandbox formula uses code decorations, folds and real source lines, also in a narrow split', async () => {
  await page.evaluate(() => window.stemma.settings.update({
    colorTheme: 'blueprint', theme: 'light', latexColors: { light: { 'latex-comment': '#123456' }, dark: {} }
  }))
  const text = await fs.readFile('sandbox/en/E Reading and writing/11 LaTeX/example.tex', 'utf8')
  const panel = await open('example.tex', text)
  const nav = panel.locator('.code-trail')
  await expect(panel.locator('.format-bar')).toBeVisible()
  await expect(panel.locator('.latex-comment').first()).toHaveCSS('color', 'rgb(18, 52, 86)')
  await go('17:3')
  await expect(panel.locator('.cm-activeLine.code-in-scope')).toContainText('h =')
  await expect(panel.locator('.code-scope')).toHaveText('equation')
  await expect(panel.locator('.cm-lineNumbers .cm-activeLineGutter')).toHaveText('17')
  await expect(panel.locator('.cm-gutters')).not.toHaveCSS('border-right-style', 'none')
  const ruler = () => panel.locator('.cm-content').evaluate(el => getComputedStyle(el, '::before').backgroundImage)
  expect(await ruler()).toContain('repeating-linear-gradient')
  const equation = nav.locator('button[data-line="16"]')
  await expect(equation).toHaveAttribute('aria-current', 'location')
  await expect(equation).toHaveAttribute('title', /equation/)
  await equation.click()
  await expect(page.locator('.status-position')).toHaveText('Ln 16, Col 1')
  await expect(panel.locator('.cm-activeLine.code-definition')).not.toHaveCSS('background-image', 'none')
  const arrow = panel.locator('.cm-foldGutter span:visible')
  await arrow.nth(1).click()
  await expect(panel.locator('.cm-foldPlaceholder')).toHaveCount(1)
  await expect(panel.locator('.cm-content')).not.toContainText('h =')
  await arrow.nth(1).click()
  await expect(panel.locator('.cm-content')).toContainText('h =')
  await go('20:2')
  await expect(nav.locator('button[aria-current]')).toHaveText('13')
  await arrow.first().click()
  await expect(panel.locator('.cm-content')).not.toContainText('equation')
  await equation.click()
  await expect(panel.locator('.cm-foldPlaceholder')).toHaveCount(0)
  await expect(panel.locator('.cm-activeLine')).toContainText('\\begin{equation}')
  await page.evaluate(() => window.stemma.settings.update({ themeCode: false }))
  await expect.poll(ruler).toBe('none')
  await expect(nav).toBeVisible()
  await panel.locator('.editor-body').evaluate(el => { el.style.width = '420px' })
  await expect(nav).toBeHidden()
  await expect(panel.locator('.format-bar')).toBeVisible()
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true, themeCode: true }))
  await expect(panel.locator('.code-context, .code-trail')).toHaveCount(0)
  await expect(panel.locator('.cm-foldGutter')).toBeVisible()
  expect(await readFile('example.tex')).toBe(text)
})

test('a scrolled LaTeX heading path shares one header with the navigation button', async () => {
  const text = '\\section{Forces}\n\\subsection{Friction}\n' + 'A paragraph about friction and dynamics.\n'.repeat(480)
  const panel = await open('paper.ltx', text)
  await expect(panel.locator('.cm-foldGutter span:visible')).toHaveCount(2)
  await go('98:1')
  const crumbs = panel.locator('.code-context .cm-heading-path-crumb')
  await expect(crumbs).toHaveText(['Forces', 'Friction'])
  await expect(panel.locator('.code-scope')).toBeHidden()
  await expect(panel.locator('.code-navigation-toggle')).toBeVisible()
  await crumbs.last().click()
  await expect(page.locator('.status-position')).toHaveText('Ln 2, Col 1')
  await page.evaluate(() => window.stemma.settings.update({ headingPath: false }))
  await expect(panel.locator('.cm-heading-path')).toHaveCount(0)
  await expect(panel.locator('.code-scope')).toHaveText('Friction')
  await expect(panel.locator('.code-trail')).toBeVisible()
})

test('BibTeX entries can be folded and selected by citation key', async () => {
  const text = '@book{first,\n  title = {{The} book}\n}\n@article{second,\n  title = "An article"\n}'
  const panel = await open('references.bib', text)
  const nav = panel.locator('.code-trail')
  await nav.getByRole('button', { name: /second/ }).click()
  await expect(page.locator('.status-position')).toHaveText('Ln 4, Col 1')
  await expect(panel.locator('.code-scope')).toHaveText('second')
  await panel.locator('.cm-foldGutter span:visible').last().click()
  await expect(panel.locator('.cm-foldPlaceholder')).toHaveCount(1)
  await expect(panel.locator('.cm-content')).not.toContainText('An article')
  expect(await readFile('references.bib')).toBe(text)
})
