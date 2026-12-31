import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const cell = (id: string) => page.locator(`.nb-cell[data-cell="${id}"]`)
const markdown = (id: string, source: string) => ({ id, cell_type: 'markdown', metadata: {}, source })

async function openNotebook(...cells: object[]): Promise<void> {
  const notebook = { nbformat: 4, nbformat_minor: 5, cells, metadata: {} }
  await fs.writeFile(path.join(workspace, 'work.ipynb'), JSON.stringify(notebook))
  await treeItem('work.ipynb').click()
  await expect(page.locator('.notebook-panel')).toBeVisible()
}

test('keeps centered blocks and missing reference styling in the notebook window', async () => {
  await openNotebook(markdown('example', '<center>\nSee \\eqref{missing}\n</center>'))
  const centered = cell('example').locator('.note-center')
  await expect(centered).toHaveCSS('text-align', 'center')
  await expect(centered.locator('.equation-ref-missing')).toHaveCSS('color', 'rgb(198, 40, 40)')
})

test('renumbers references across Markdown cells on reorder and while editing, ignoring other cell kinds', async () => {
  await openNotebook(
    markdown('one', 'First law\n\n$$x = 1 \\label{x}$$'),
    markdown('two', 'Second law\n\n$$y = 2 \\label{y}$$'),
    { id: 'raw', cell_type: 'raw', metadata: {}, source: '$$z = 3 \\label{z}$$' },
    { id: 'code', cell_type: 'code', metadata: {}, execution_count: null, source: '# $$z = 3 \\label{z}$$', outputs: [] },
    markdown('refs', 'See \\eqref{x}, \\eqref{y} and \\eqref{z}.\n\nEnd')
  )
  const refs = cell('refs')
  const numbers = refs.locator('.nb-markdown .equation-ref')
  await expect(numbers).toHaveText(['(1)', '(2)', '(??)'])
  await cell('two').hover()
  await cell('two').getByRole('button', { name: 'Move cell up' }).click()
  await expect(numbers).toHaveText(['(2)', '(1)', '(??)'])
  await expect(cell('one').locator('.katex-tag')).toHaveText('(2)')
  await cell('two').getByText('Second law').dblclick()
  await cell('two').locator('.cm-line').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.insertText('$$a \\label{a}$$\n\n')
  await expect(numbers).toHaveText(['(3)', '(2)', '(??)'])
  await refs.getByText('End').dblclick()
  await expect(refs.locator('.cm-equation-ref')).toHaveText(['(3)', '(2)', '(??)'])
  await page.keyboard.press('Escape')
  await numbers.first().press('Enter')
  await expect(cell('one')).toHaveAttribute('data-selected', 'true')
})

test('suggests labels from other cells and follows a forward reference after changing numbering', async () => {
  await openNotebook(
    markdown('refs', 'See \\eqref{eq:mass}.\n\nEnd'),
    markdown('law', '$$x=1$$\n\n$$F=ma \\label{eq:mass}$$')
  )
  const refs = cell('refs')
  await refs.getByText('End').dblclick()
  const reference = refs.locator('.cm-equation-ref')
  await expect(reference).toHaveText('(1)')
  await page.evaluate(() => window.stemma.settings.update({ equationNumbers: 'all' }))
  await expect(reference).toHaveText('(2)')
  await expect(cell('law').locator('.katex-tag')).toHaveText(['(1)', '(2)'])
  await page.keyboard.press('End')
  await page.keyboard.type(' \\eqref{')
  await page.keyboard.press('Control+Space')
  await expect(refs.getByRole('option')).toHaveText([/eq:mass\s*\(2\)/])
  await page.keyboard.press('Escape')
  await reference.click()
  await expect(cell('law')).toHaveAttribute('data-selected', 'true')
})

test('uses values from the same Markdown cell for a plot and lays out diagram arrows on expanding an answer', async () => {
  await openNotebook(
    markdown('fall', '$g = 9.8$\n\n~~~plot\ny = g x^2 / 2\n~~~'),
    markdown('other', '~~~plot\ny = g x^2 / 2\n~~~'),
    markdown('proof', '> [!note]- Hint\n> ~~~tikzcd\n> A \\arrow[r, "f"] & B\n> ~~~\n\n> [!note]+ Second\n> Visible')
  )
  await expect(cell('fall').locator('figure.plot .cm-plot-figure > svg')).toBeVisible()
  const plot = cell('fall').locator('figure.plot')
  await expect(plot.locator('.cm-plot-from-note')).toContainText('9.8')
  const fits = await plot.evaluate((element) => {
    element.style.width = '260px'
    return element.scrollWidth <= element.clientWidth
  })
  expect(fits).toBe(true)
  await expect(cell('other').locator('pre code')).toContainText('y = g x')
  await expect(cell('other').locator('.nb-science-warning')).toContainText('g has no value.')
  const answer = cell('proof')
  const toggle = answer.locator('summary').first()
  await expect(answer.locator('.diagram')).toBeHidden()
  await expect(answer.getByText('Visible')).toBeVisible()
  await toggle.press('Enter')
  await expect(answer.locator('.diagram')).toBeVisible()
  await expect(answer.locator('svg.diagram-arrows path')).toHaveCount(2)
  await toggle.press('Space')
  await expect(answer.locator('.diagram')).toBeHidden()
  await expect(answer.getByText('Visible')).toBeVisible()
  await expect(answer.locator('.nb-editor')).toHaveCount(0)
})

test('warns only on the later duplicate and clears it when its label changes', async () => {
  await openNotebook(
    markdown('first', '$$a \\label{energy}$$'),
    markdown('again', 'Second law\n\n$$b \\label{energy}$$'),
    markdown('refs', 'See \\eqref{energy}.')
  )
  const warning = '.nb-science-warning'
  await expect(cell('again').locator(warning)).toContainText('already has the label “energy”')
  await expect(cell('first').locator(warning)).toHaveCount(0)
  await expect(cell('refs').locator('.equation-ref')).toHaveText('(1)')
  await cell('again').getByText('Second law').dblclick()
  await expect(cell('again').locator('.nb-editor ' + warning)).toContainText('already has the label “energy”')
  await cell('again').locator('.cm-math-display').first().click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.insertText('2')
  await expect(cell('again').locator(warning)).toHaveCount(0)
})

test('a live plot can be inspected before editing the cell and opens its own source', async () => {
  await openNotebook(markdown('plot', 'Start\n\n```plot\ny = x^2\n```\n\nEnd'))
  const sample = cell('plot')
  const picture = sample.locator('.nb-markdown .cm-plot-figure')
  await expect(picture).toBeVisible()
  const height = () => sample.locator('.nb-body').evaluate((el) => el.getBoundingClientRect().height)
  const before = await height()
  await picture.click()
  await expect(sample.locator('.nb-editor')).toHaveCount(0)
  await sample.getByText('End', { exact: true }).click()
  await expect(sample.locator('.nb-editor .cm-plot-figure')).toBeVisible()
  expect(Math.abs(await height() - before)).toBeLessThanOrEqual(2)
  await page.keyboard.press('Escape')
  await sample.locator('.nb-markdown .cm-plot-edit').click()
  await expect(sample.locator('.nb-editor .cm-code-line', { hasText: 'y = x^2' })).toBeVisible()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})
