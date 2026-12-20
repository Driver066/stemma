import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { app, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')

async function openNote(text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'work.md'), text)
  await treeItem('work.md').click()
  // On the first line: a click on a plot would keep a point on it.
  await panel().locator('.cm-content').click({ position: { x: 4, y: 4 } })
  await page.keyboard.press(`${modifier}+End`)
}

/** A Python with SymPy, by its full path; the one found from a login shell may not have it. */
function sympyPython(): string {
  for (const command of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import sympy, sys; print(sys.executable)'], { encoding: 'utf8', timeout: 30000 }).trim()
    } catch {
      // Not this one.
    }
  }
  throw new Error('This test needs a Python with SymPy: python -m pip install sympy')
}

function command(name: string): Promise<void> {
  return app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

test('draws a plot block in place, and a slider writes its value into it', async () => {
  await openNote('Plot\n\n```plot\ny = a\\sin x\nx^2 + y^2 = 4\na = 2\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  await expect(plot.locator('svg path[stroke="#2f7fe0"]')).toHaveCount(1)
  await expect(plot.locator('svg path[stroke="#e5484d"]')).toHaveCount(1)
  await expect(plot.locator('.cm-plot-legend-item')).toHaveCount(2)
  const slider = plot.locator('input[type=range]')
  await expect(slider).toHaveValue('2')
  // As a person lets go of the slider: its value changes, then is set.
  await slider.evaluate((input: HTMLInputElement) => {
    input.value = '3.5'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect.poll(() => readFile('work.md')).toBe('Plot\n\n```plot\ny = a\\sin x\nx^2 + y^2 = 4\na = 3.5\n```\n\nlast line')
})

test('tells what a line of a plot is missing, and adds a slider for it', async () => {
  await openNote('Plot\n\n```plot\ny = k x\n```\n\nlast line')
  const plot = panel().locator('.cm-plot')
  await expect(plot.locator('.cm-plot-problem')).toContainText('Line 1: k has no value.')
  await plot.getByRole('button', { name: 'Add a slider for k' }).click()
  await expect.poll(() => readFile('work.md')).toBe('Plot\n\n```plot\ny = k x\nk = 1\n```\n\nlast line')
  await expect(panel().locator('.cm-plot input[type=range]')).toHaveCount(1)
})

test('plots the formula at the cursor', async () => {
  await openNote('Work\n\n$$\nv = v_0 - g t\n$$\n\nlast line')
  await panel().locator('.cm-math-display').first().click()
  await command('plot-math')
  await expect.poll(() => readFile('work.md')).toBe(
    'Work\n\n$$\nv = v_0 - g t\n$$\n\n```plot\nv = v_0 - g t\nv_{0} = 1\ng = 1\nt \\in [0, 10]\n```\n\nlast line'
  )
  await expect(panel().locator('.cm-plot svg')).toHaveCount(1)
})

test('colors the plane by a complex function, and draws where it takes a grid', async () => {
  await openNote('Plot\n\n```plot\nw = \\frac{z - 1}{z + 1}\n```\n\n```plot\nw = z^2, \\quad \\text{grid}\n```\n\nlast line')
  const plots = panel().locator('.cm-plot:not(.cm-plot-preview)')
  await expect(plots).toHaveCount(2)
  const picture = plots.first().locator('svg image')
  await expect(picture).toHaveAttribute('href', /^data:image\/png;base64,/)
  // The picture loads: it has a size of its own.
  await expect.poll(() => picture.evaluate((image: SVGImageElement) => image.getBBox().width)).toBeGreaterThan(100)
  await expect(plots.nth(1).locator('svg path[stroke-width="1.2"]')).toHaveCount(2)
  await expect(plots.nth(1).locator('svg text', { hasText: 'Re w' })).toHaveCount(1)
})

test('uses the values the note gave before a plot, and draws plots in callouts', async () => {
  await openNote('# Fall\n\n$g = 9.8$\n\n```plot\ny = g x^2 / 2\n```\n\n> [!note]\n> ```plot\n> y = k x\n> ```\n\nlast line')
  const plots = panel().locator('.cm-plot')
  await expect(plots).toHaveCount(2)
  await expect(plots.nth(0).locator('.cm-plot-from-note')).toContainText('Values from the note:')
  await expect(plots.nth(0).locator('input[type=range]')).toHaveCount(0)
  // The one in the callout is drawn there, and a slider added for it goes inside the callout.
  await expect(plots.nth(1).locator('.cm-plot-problem')).toContainText('k has no value.')
  await plots.nth(1).getByRole('button', { name: 'Add a slider for k' }).click()
  await expect.poll(() => readFile('work.md')).toContain('> ```plot\n> y = k x\n> k = 1\n> ```')
  await expect(panel().locator('.cm-plot svg')).toHaveCount(2)
})

test('plots a formula with sliders only for what the note gave no value', async () => {
  await openNote('Work\n\n$g = 9.8$\n\n$$\nv = v_0 - g t\n$$\n\nlast line')
  await panel().locator('.cm-math-display').first().click()
  await command('plot-math')
  await expect.poll(() => readFile('work.md')).toBe(
    'Work\n\n$g = 9.8$\n\n$$\nv = v_0 - g t\n$$\n\n```plot\nv = v_0 - g t\nv_{0} = 1\nt \\in [0, 10]\n```\n\nlast line'
  )
})

test('shows the point of a line under the pointer, snaps to where lines meet, and keeps a point on a click', async () => {
  const python = sympyPython()
  await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), python)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(python)
  await openNote('Plot\n\n```plot\ny = \\sin x\ny = \\cos x\nx \\in [0, 3]\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  const svg = plot.locator('svg')
  await expect(svg).toHaveCount(1)
  await plot.scrollIntoViewIfNeeded()
  const box = (await svg.boundingBox())!
  const label = plot.locator('.cm-plot-label')
  // Down the plot at x = π/4, where the two meet, until the pointer is on them.
  for (let y = box.y + 4; y < box.y + box.height && !(await label.filter({ hasText: 'Intersection' }).count()); y += 5) {
    await page.mouse.move(box.x + (Math.PI / 4 / 3) * box.width, y)
    await page.waitForTimeout(20)
  }
  await expect(label).toContainText('Intersection')
  // The marks of the line: where it meets the other, its top, where it crosses the axes.
  await expect(plot.locator('.cm-plot-mark')).not.toHaveCount(0)
  // SymPy gives it exactly: π/4.
  await expect(label.locator('.katex')).toHaveCount(1, { timeout: 20_000 })
  await expect(label).toContainText('≈ (0.7854, 0.7071)')
  // The root sign of √2/2 is an SVG of KaTeX's: drawn its own size, not as wide as the plot's picture.
  const root = (await label.locator('.katex svg').first().boundingBox())!
  expect(root.height).toBeGreaterThan(5)
  await page.mouse.down()
  await page.mouse.up()
  await expect(plot.locator('.cm-plot-label-pinned')).toHaveCount(1)
  // Zooming keeps it.
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -40)
  await page.keyboard.up('Control')
  await expect(plot.locator('.cm-plot-reset')).toBeVisible()
  // The reset button is on one line with the buttons beside it.
  const reset = (await plot.locator('.cm-plot-reset').boundingBox())!
  const copy = (await plot.locator('.cm-plot-copy').boundingBox())!
  expect(Math.abs(copy.y - reset.y)).toBeLessThan(1)
  expect(copy.x + copy.width).toBeLessThan(reset.x)
  await expect(plot.locator('.cm-plot-label-pinned')).toHaveCount(1)
  // A hand that moves a little while pressing + still adds the point.
  const add = (await plot.locator('.cm-plot-label-add').boundingBox())!
  await page.mouse.move(add.x + add.width / 2, add.y + add.height / 2)
  await page.mouse.down()
  await page.mouse.move(add.x + add.width / 2 + 1, add.y + add.height / 2 + 1)
  await page.waitForTimeout(100)
  await page.mouse.up()
  await expect.poll(() => readFile('work.md')).toBe(
    'Plot\n\n```plot\ny = \\sin x\ny = \\cos x\nx \\in [0, 3]\nA = (\\frac{\\pi}{4}, \\frac{\\sqrt{2}}{2})\n```\n\nlast line'
  )
})

test('keeps a point on one of two blocks that draw the same plot, not on both', async () => {
  const block = '```plot\ny = x\nx \\in [0, 3]\n```'
  await openNote(`Plot\n\n${block}\n\nand again\n\n${block}\n\nlast line`)
  const plots = panel().locator('.cm-plot:not(.cm-plot-preview)')
  await expect(plots).toHaveCount(2)
  const first = plots.first()
  await first.scrollIntoViewIfNeeded()
  const box = (await first.locator('svg').boundingBox())!
  const label = first.locator('.cm-plot-label')
  // Across the middle of the plot until the pointer is on the line.
  for (let y = box.y + 4; y < box.y + box.height && !(await label.count()); y += 5) {
    await page.mouse.move(box.x + box.width / 2, y)
    await page.waitForTimeout(20)
  }
  await expect(label).not.toHaveCount(0)
  await page.mouse.down()
  await page.mouse.up()
  await expect(first.locator('.cm-plot-label-pinned')).toHaveCount(1)
  // Zooming the other one draws it again, still without the point.
  const second = plots.nth(1)
  await second.scrollIntoViewIfNeeded()
  const other = (await second.locator('svg').boundingBox())!
  await page.mouse.move(other.x + other.width / 2, other.y + 6)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -40)
  await page.keyboard.up('Control')
  await expect(second.locator('.cm-plot-reset')).toBeVisible()
  await expect(second.locator('.cm-plot-label-pinned')).toHaveCount(0)
  await expect(first.locator('.cm-plot-label-pinned')).toHaveCount(1)
})

test('drags a point whose coordinates are sliders, and writes them into the block when let go', async () => {
  await openNote('Plot\n\n```plot\nA = (a, b)\ny = b\na = 1, \\quad -3 \\le a \\le 3\nb = 1, \\quad -3 \\le b \\le 3\nx \\in [-3, 3]\ny \\in [-3, 3]\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  const svg = plot.locator('svg')
  await expect(svg).toHaveCount(1)
  // Center the drawing itself. With the new toolbar and readouts the whole
  // widget can be taller than the editor and leave (1, 1) outside the viewport.
  await svg.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = (await svg.boundingBox())!
  const at = (x: number, y: number): [number, number] => [box.x + ((x + 3) / 6) * box.width, box.y + ((3 - y) / 6) * box.height]
  await page.mouse.move(...at(1, 1))
  await expect(plot.locator('.cm-plot-figure')).toHaveClass(/cm-plot-grab/)
  await page.mouse.down()
  await page.mouse.move(...at(1.5, 0), { steps: 4 })
  await page.mouse.move(...at(2, -1), { steps: 4 })
  // The sliders follow, and the picture with them; the block waits for the release.
  await expect(plot.locator('.cm-plot-slider-value')).toHaveText(['2', '-1'])
  expect(await readFile('work.md')).toContain('a = 1, ')
  await page.mouse.up()
  await expect
    .poll(() => readFile('work.md'))
    .toBe('Plot\n\n```plot\nA = (a, b)\ny = b\na = 2, \\quad -3 \\le a \\le 3\nb = -1, \\quad -3 \\le b \\le 3\nx \\in [-3, 3]\ny \\in [-3, 3]\n```\n\nlast line')
})

test('keeps the picture still while a point is dragged in a plot that sets no ranges', async () => {
  await openNote('Plot\n\n```plot\nA = (a, b)\na = 1, \\quad -5 \\le a \\le 5\nb = 1, \\quad -5 \\le b \\le 5\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  const dot = plot.locator('svg circle[r="4"]')
  await expect(dot).toHaveCount(1)
  await plot.scrollIntoViewIfNeeded()
  const centre = async (): Promise<[number, number]> => {
    const box = (await dot.boundingBox())!
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  const [x0, y0] = await centre()
  await page.mouse.move(x0, y0)
  await expect(plot.locator('.cm-plot-figure')).toHaveClass(/cm-plot-grab/)
  await page.mouse.down()
  await page.mouse.move(x0 + 30, y0 + 20, { steps: 4 })
  await page.mouse.move(x0 + 60, y0 + 40, { steps: 4 })
  // The point follows the pointer, rather than the picture following the point.
  await expect.poll(async () => (await centre())[0] - x0).toBeGreaterThan(45)
  expect((await centre())[1] - y0).toBeGreaterThan(25)
  await page.mouse.up()
  await expect.poll(() => readFile('work.md')).not.toContain('a = 1, ')
  // And it stays where it was let go.
  await expect.poll(async () => (await centre())[0] - x0).toBeGreaterThan(45)
  await expect(plot.locator('.cm-plot-reset')).toBeVisible()
})

test('gives the value of an area anew while its slider moves', async () => {
  await openNote('Plot\n\n```plot\nb = 1, \\quad 0 \\le b \\le 3\n\\int_0^b x^2 \\, dx\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  const legend = plot.locator('.cm-plot-legend-item')
  await expect(legend).toHaveCount(1)
  await expect(legend).toContainText('0.33333')
  // Only an input, as while the slider is held: the block is not written yet.
  await plot.locator('input[type=range]').evaluate((input: HTMLInputElement) => {
    input.value = '3'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await expect(legend).toContainText('9')
  await expect(legend).not.toContainText('0.33333')
})

test('writes a slider once when both coordinates of the dragged point are it', async () => {
  await openNote('Plot\n\n```plot\nA = (a, a)\na = 1, \\quad -3 \\le a \\le 3\nx \\in [-3, 3]\ny \\in [-3, 3]\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  const svg = plot.locator('svg')
  await expect(svg).toHaveCount(1)
  // Center the drawing itself. With the new toolbar and readouts the whole
  // widget can be taller than the editor and leave (1, 1) outside the viewport.
  await svg.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = (await svg.boundingBox())!
  const at = (x: number, y: number): [number, number] => [box.x + ((x + 3) / 6) * box.width, box.y + ((3 - y) / 6) * box.height]
  await page.mouse.move(...at(1, 1))
  await expect(plot.locator('.cm-plot-figure')).toHaveClass(/cm-plot-grab/)
  await page.mouse.down()
  await page.mouse.move(...at(2, 2), { steps: 6 })
  await expect(plot.locator('.cm-plot-slider-value')).toHaveText(['2'])
  await page.mouse.up()
  await expect
    .poll(() => readFile('work.md'))
    .toBe('Plot\n\n```plot\nA = (a, a)\na = 2, \\quad -3 \\le a \\le 3\nx \\in [-3, 3]\ny \\in [-3, 3]\n```\n\nlast line')
})

test('copies a plot as Wolfram Language, and exports the note as a Mathematica notebook', async () => {
  await openNote('# Homework\n\n```plot\ny = a\\sin x\na = 2\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  await expect(plot.locator('svg')).toHaveCount(1)
  await plot.hover()
  await plot.locator('.cm-plot-copy').click()
  await expect(plot.locator('.cm-plot-copy')).toHaveText('Copied')
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText())
  expect(copied).toContain('Plot[Evaluate[a*Sin[x]]')
  expect(copied).toContain('{{a, 2}, 0, 10}')
  await command('export-notebook')
  await expect.poll(() => fs.readFile(path.join(workspace, 'work.nb'), 'utf8').catch(() => '')).toContain('Cell["Homework", "Section"]')
  expect(await fs.readFile(path.join(workspace, 'work.nb'), 'utf8')).toContain('Manipulate[\\n  Show[')
})

test('draws a block in three dimensions on a canvas, which dragging turns and the pointer reads', async () => {
  await openNote('Plot\n\n```plot\nz = a(x^2 - y^2)\na = 1\nx \\in [-2, 2]\ny \\in [-2, 2]\n```\n\nlast line')
  const plot = panel().locator('.cm-plot:not(.cm-plot-preview)')
  const canvas = plot.locator('canvas.cm-plot-canvas')
  await expect(canvas).toHaveCount(1)
  await expect(plot.locator('svg')).toHaveCount(0)
  // Painted: something other than clear in the middle of it.
  const painted = (): Promise<number> =>
    canvas.evaluate((element: HTMLCanvasElement) => {
      const context = element.getContext('2d')!
      const { data } = context.getImageData(0, 0, element.width, element.height)
      let count = 0
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count++
      return count
    })
  await expect.poll(painted).toBeGreaterThan(10000)
  const box = (await canvas.boundingBox())!
  // The pointer over the surface says where on it it is.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(plot.locator('.cm-plot-readout')).toContainText(/x = .*, y = .*, z = /)
  // Dragging turns it, and the button to turn it back shows.
  const reset = plot.locator('.cm-plot-reset')
  await expect(reset).toBeHidden()
  const before = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2 + 20, { steps: 5 })
  await page.mouse.up()
  await expect(reset).toBeVisible()
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toBe(before)
  await reset.click()
  await expect(reset).toBeHidden()
  // See through: the surface paints fainter, and back.
  const see = plot.locator('.cm-plot-clear')
  await expect(see).toHaveAttribute('aria-pressed', 'false')
  const solid = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())
  await see.click()
  await expect(see).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).not.toBe(solid)
  await see.click()
  await expect(see).toHaveAttribute('aria-pressed', 'false')
  // A slider changes it, and is written into the block when let go.
  const slider = plot.locator('input[type=range]')
  await slider.evaluate((input: HTMLInputElement) => {
    input.value = '2'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expect.poll(() => readFile('work.md')).toBe('Plot\n\n```plot\nz = a(x^2 - y^2)\na = 2\nx \\in [-2, 2]\ny \\in [-2, 2]\n```\n\nlast line')
})
