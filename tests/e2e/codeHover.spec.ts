import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('keeps Details under the pointer with and without a diagnostic on the call', async () => {
  test.setTimeout(60000)
  const file = 'motion.py'
  await fs.writeFile(path.join(workspace, file), [
    '# pyright: strict',
    'def energy(mass: float, speed: float) -> float:',
    '    """Compute the kinetic energy.',
    '',
    '    Measure mass in kilograms and speed in metres per second.',
    '',
    '    The result is in joules.',
    '    """',
    '    return mass * speed ** 2 / 2',
    '\n'.repeat(12),
    'energy(2, 3)',
    'energy()',
    '\n'.repeat(25)
  ].join('\n'))
  await treeItem(file).click()
  const pane = editor(file)
  await expect(pane.locator('.cm-lintRange').filter({ hasText: 'energy()' })).toBeVisible({ timeout: 40000 })
  const tip = pane.locator('.cm-tooltip-hover')
  const toggle = tip.locator('.cm-hover-toggle')
  for (const [call, side] of [['energy(2, 3)', 'below'], ['energy()', 'above'], ['energy(2, 3)', 'above']]) {
    const name = pane.locator('.cm-line', { hasText: call }).getByText('energy', { exact: true })
    await name.evaluate((el, side) => {
      const target = side === 'above' ? window.innerHeight - 140 : 200
      el.closest('.cm-scroller')!.scrollTop += el.getBoundingClientRect().top - target
    }, side)
    await name.hover()
    await expect(toggle).toBeInViewport()
    await expect(tip.locator('.cm-code-definition-link')).toBeVisible()
    await expect(tip.locator('.check-card')).toHaveCount(call === 'energy()' ? 1 : 0)
    await expect(tip).toHaveClass(new RegExp('cm-tooltip-' + side))
    await toggle.hover()
    const box = (await toggle.boundingBox())!
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.click(x, y)
    await expect(tip.locator('.cm-hover-details')).toContainText('joules')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(tip).toHaveClass(new RegExp('cm-tooltip-' + side))
    await page.mouse.move(x + 1, y)
    await page.mouse.click(x, y)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await page.mouse.move(5, 5)
    await expect(tip).toHaveCount(0)
  }
})

test('keeps the hover in its split pane, highlights the name and dismisses it with Escape', async () => {
  test.setTimeout(60000)
  const file = 'energy.py'
  await fs.writeFile(path.join(workspace, file), [
    'def energy(x: float) -> float:',
    '    """Compute the energy of a particle moving in a constant field."""',
    '    return 2 * x',
    '',
    'print("energy for this sample =", energy(3))'
  ].join('\n'))
  await treeItem(file).click({ modifiers: [modifier] })
  await treeItem('README.md').click({ modifiers: [modifier] })
  await chooseFromNextMenu('Split Right')
  await page.locator('.dv-tab', { hasText: 'README.md' }).click({ button: 'right' })
  const pane = editor(file)
  const call = pane.locator('.cm-line').last().getByText('energy', { exact: true })
  const card = pane.locator('.cm-lsp-hover-tooltip')
  await expect(async () => {
    await page.mouse.move(0, 0)
    await call.hover()
    await expect(card).toContainText('constant field', { timeout: 3000 })
  }).toPass({ timeout: 40000 })
  await expect(pane.locator('.cm-code-hover-name')).toHaveText('energy')
  await expect(card.locator('.cm-code-definition-link')).toBeVisible()
  await expect.poll(() => card.evaluate((el) => {
    const pane = el.closest('.cm-editor')!.getBoundingClientRect()
    const tip = el.getBoundingClientRect()
    return tip.left >= pane.left && tip.right <= pane.right
  })).toBe(true)
  // Escape in a different editor belongs to that editor.
  await editor('README.md').locator('.cm-content').first().focus()
  await page.keyboard.press('Escape')
  await expect(card).toBeVisible()
  await card.hover()
  // A press in the inactive pane must not steal the selection for its editor.
  const text = card.locator('p').first()
  const box = await text.boundingBox()
  if (!box) throw new Error('No documentation paragraph')
  await page.mouse.move(box.x + 1, box.y + 6)
  await page.mouse.down()
  await page.mouse.move(box.x + 90, box.y + 6, { steps: 5 })
  await page.mouse.up()
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('Compute')
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(pane.locator('.cm-code-hover-name')).toHaveCount(0)
})
