import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('macros.md')

async function openSettings(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'Math' }).click()
}

test('typesets and checks math with commands of your own', async () => {
  await fs.writeFile(
    path.join(workspace, 'macros.md'),
    ['$\\Hom(V, W)$ and $\\abs{x}$', '', '$y = \\sq{x} + 1 = x^{2} + 2$', '', 'last line'].join('\n')
  )
  await treeItem('macros.md').click()
  await panel().getByText('last line').click()
  // Unknown to KaTeX at first, so shown as written.
  const hom = panel().locator('.cm-math-inline .katex-html').first()
  await expect(hom).toContainText('\\Hom')
  // The note is checked once before the commands are given: they must make it checked again.
  await page.waitForTimeout(1500)

  await openSettings()
  const box = page.getByRole('textbox', { name: 'Your own math commands' })
  await box.fill('\\DeclareMathOperator{\\Hom}{Hom}\n\\newcommand{\\abs}[1]{\\left|#1\\right|}\n\\newcommand{\\sq}[1]{#1^{2}}\n\\newcommand{\\bad}')
  await expect(page.locator('.settings-macro-errors')).toContainText('\\newcommand{\\bad}')
  await expect.poll(async () => (await storedSettings()).mathMacros).toContain('\\Hom')

  await page.getByRole('tab', { name: 'macros.md' }).click()
  await panel().getByText('last line').click()
  await expect(hom).not.toContainText('\\Hom')
  await expect(hom).toContainText('Hom')
  await expect(panel().locator('.cm-math-inline .katex-html').nth(1)).not.toContainText('\\abs')
  // The step with \sq is checked with what it stands for.
  await expect(panel().locator('.cm-math-flagged')).toHaveCount(1)
})

test('says why a step was not checked', async () => {
  await fs.writeFile(
    path.join(workspace, 'macros.md'),
    ['$\\operatorname{ord}(g^{2}) + 1 = \\operatorname{ord}(g) + 1 = 3$', '', 'last line'].join('\n')
  )
  await treeItem('macros.md').click()
  await panel().getByText('last line').click()
  // The cursor in the formula shows its source.
  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press('ArrowRight')
  const skipped = panel().locator('.cm-lintRange-info').first()
  await expect(skipped).toBeAttached()
  await skipped.hover()
  await expect(page.locator('.cm-tooltip-lint')).toContainText('Not checked: the two sides use different symbols')
  await expect(panel().locator('.cm-math-flagged')).toHaveCount(0)
})
