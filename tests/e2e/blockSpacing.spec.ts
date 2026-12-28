import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')

// Pictures drawn in place of a block, each with the class of what it draws.
const blocks: [string, string, string][] = [
  ['a plot', '.cm-plot-figure > svg', '```plot\ny = x^2\n```'],
  ['a commutative diagram', '.cm-diagram .diagram-node', '```tikzcd\nA \\arrow[r] & B\n```'],
  ['an ICE table', '.cm-chem-block table', '```ice\nCH3COOH(aq) <=> H+(aq) + CH3COO-(aq)\nI: 0.10, 0, 0\nKa = 1.8e-5\n```'],
  ['a structure', '.cm-smiles img', '```smiles\nCCO ethanol\n```'],
  ['numbered math', '.cm-math-display .katex-tag', '$$\n\\begin{align}\nx &= 1\n\\end{align}\n$$']
]

/** The blocks of the editor with a margin above or below, which the editor leaves out of where it thinks lines are. */
function withMargins(): Promise<string[]> {
  return panel()
    .locator('.cm-content')
    .evaluate((content) =>
      Array.from(content.children)
        .filter((child) => {
          const style = getComputedStyle(child)
          return style.marginTop !== '0px' || style.marginBottom !== '0px'
        })
        .map((child) => child.className)
    )
}

for (const [name, drawn, source] of blocks) {
  test(`the up arrow goes one line at a time below ${name}`, async () => {
    await fs.writeFile(path.join(workspace, 'work.md'), `Top\n\n${source}\n\n\n\n\nlast line`)
    await treeItem('work.md').click()
    await panel().getByText('last line').click()
    await page.keyboard.press(`${modifier}+End`)
    await expect(panel().locator(drawn).first()).toBeVisible()
    expect(await withMargins()).toEqual([])
    const lines = source.split('\n').length
    const last = 2 + lines + 5
    const status = page.locator('.status-bar')
    await expect(status).toContainText(`Ln ${last},`)
    // Over the empty lines one by one, not straight above the picture.
    for (let line = last - 1; line > last - 5; line--) {
      await page.keyboard.press('ArrowUp')
      await expect(status).toContainText(`Ln ${line},`)
    }
    // Over the picture, to the line above it.
    await page.keyboard.press('ArrowUp')
    await expect(status).toContainText('Ln 2,')
    // With the source open, the picture drawn below it has no margins either.
    await page.keyboard.press('ArrowRight')
    await expect(status).toContainText('Ln 3,')
    await expect(panel().locator('.cm-plot-preview, .cm-diagram-preview, .cm-chem-block-below, .cm-smiles-below, .cm-math-preview')).toHaveCount(1)
    expect(await withMargins()).toEqual([])
  })
}
