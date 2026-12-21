import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, storedSettings, sympyPython, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')

const python = sympyPython()

async function openNote(text: string): Promise<void> {
  await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), python)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(python)
  await fs.writeFile(path.join(workspace, 'work.md'), text)
  await treeItem('work.md').click()
  await panel().locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
}

function command(name: string): Promise<void> {
  return app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

test('simplifies the math before the cursor with SymPy', async () => {
  await openNote('Work\n\n$\\cosh^2 x - \\sinh^2 x$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-simplify')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$\\cosh^2 x - \\sinh^2 x = 1$')
})

test('solves the equations of a formula for the unknowns chosen', async () => {
  await openNote('Work\n\n$$\nT - m g = m a, \\quad M g - T = M a\n$$\n\nlast line')
  // Into the formula, which shows its source then.
  await panel().locator('.cm-math-display').first().click()
  await command('symbolic-solve')
  const picker = page.locator('.symbol-picker')
  await expect(picker).toBeVisible()
  await picker.getByRole('button', { name: 'a', exact: true }).click()
  await picker.getByRole('button', { name: 'T', exact: true }).click()
  await picker.getByRole('button', { name: 'Work Out' }).click()
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe(
    'Work\n\n$$\nT - m g = m a, \\quad M g - T = M a\n$$\n\n$$\n\\Rightarrow\\quad T = \\frac{2 M g m}{M + m},\\quad a = \\frac{g \\left(M - m\\right)}{M + m}\n$$\n\nlast line'
  )
})

test('writes a Laurent series about the point given', async () => {
  await openNote('Work\n\n$\\frac{1}{z(z - 1)}$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-series')
  const picker = page.locator('.symbol-picker')
  await expect(picker).toBeVisible()
  await picker.getByRole('textbox').fill('1')
  await picker.getByRole('button', { name: 'Work Out' }).click()
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe(
      'Work\n\n$\\frac{1}{z(z - 1)} = \\frac{1}{z - 1} - 1 + \\left(z - 1\\right) - \\left(z - 1\\right)^{2} + O\\left(\\left(z - 1\\right)^{3}\\right)$'
    )
})

test('works out a residue', async () => {
  await openNote('Work\n\n$\\operatorname{Res}_{z = i} \\frac{1}{z^2 + 1}$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-simplify')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$\\operatorname{Res}_{z = i} \\frac{1}{z^2 + 1} = - \\frac{i}{2}$')
})

test('factors modulo a prime', async () => {
  await openNote('Work\n\n$x^4 + 1 \\pmod{3}$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-factor')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$x^4 + 1 \\equiv \\left(x^{2} + x + 2\\right) \\left(x^{2} + 2 x + 2\\right) \\pmod{3}$')
})

test('solves congruences by the Chinese remainder theorem', async () => {
  await openNote('Work\n\n$$\nx \\equiv 2 \\pmod{3}, \\quad x \\equiv 3 \\pmod{5}\n$$\n\nlast line')
  await panel().locator('.cm-math-display').first().click()
  await command('symbolic-solve')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$$\nx \\equiv 2 \\pmod{3}, \\quad x \\equiv 3 \\pmod{5}\n$$\n\n$$\n\\Rightarrow\\quad x \\equiv 8 \\pmod{15}\n$$\n\nlast line')
})

test('finds the Galois group of a polynomial', async () => {
  await openNote('Work\n\n$x^4 - 2$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-galois')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$x^4 - 2,\\quad \\operatorname{Gal}\\left(x^4 - 2\\right) \\cong D_{8},\\quad \\left|\\operatorname{Gal}\\left(x^4 - 2\\right)\\right| = 8$')
})

test('writes the Cayley table of a group below its formula', async () => {
  await openNote('Work\n\n$G = \\mathbb{Z}_3$\n\nlast line')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await command('cayley-table')
  await expect
    .poll(() => readFile('work.md'))
    .toBe('Work\n\n$G = \\mathbb{Z}_3$\n\n| $+$ | $0$ | $1$ | $2$ |\n| --- | --- | --- | --- |\n| $0$ | $0$ | $1$ | $2$ |\n| $1$ | $1$ | $2$ | $0$ |\n| $2$ | $2$ | $0$ | $1$ |\n\nlast line')
})

// Use a fresh note for each command so an external rewrite of the open file
// cannot reload the editor while the second calculation is running.
const lagrangian = 'Pendulum\n\n$$\nL = \\frac12 m l^2\\dot\\theta^2 + m g l\\cos\\theta\n$$'
const last = '\n\nlast line'

test('writes the equations of motion from a Lagrangian', async () => {
  await openNote(lagrangian + last)
  await panel().locator('.cm-math-display').first().click()
  // One coordinate: nothing to choose.
  await command('symbolic-lagrange')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe(lagrangian + '\n\n$$\n\\Rightarrow\\quad \\ddot{\\theta} = - \\frac{g \\sin \\theta}{l}\n$$' + last)
})

test('writes the Hamiltonian and its equations from a Lagrangian', async () => {
  await openNote(lagrangian + last)
  await panel().locator('.cm-math-display').first().click()
  await command('symbolic-hamilton')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe(
    lagrangian +
      '\n\n$$\n\\Rightarrow\\quad p_{\\theta} = l^{2} m \\dot{\\theta},\\quad H = - g l m \\cos \\theta + \\frac{p_{\\theta}^{2}}{2 l^{2} m}\n$$\n\n$$\n' +
      '\\dot{\\theta} = \\frac{\\partial H}{\\partial p_{\\theta}} = \\frac{p_{\\theta}}{l^{2} m},\\quad \\dot{p}_{\\theta} = -\\frac{\\partial H}{\\partial \\theta} = - g l m \\sin \\theta\n$$' +
      last
  )
})

test('expands the math before the cursor in series', async () => {
  await openNote('Work\n\n$\\cos x$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-series')
  // The point is asked for, 0 unless another is written.
  const picker = page.locator('.symbol-picker')
  await expect(picker).toBeVisible()
  await picker.getByRole('button', { name: 'Work Out' }).click()
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$\\cos x = 1 - \\frac{x^{2}}{2} + \\frac{x^{4}}{24} + O\\left(x^{5}\\right)$')
})

test('works out a definite integral between the bounds given', async () => {
  await openNote('Work\n\n$x^2 + 1$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-definite')
  const picker = page.locator('.symbol-picker')
  await expect(picker).toBeVisible()
  // The variable is chosen already: the lower bound has the focus.
  await page.keyboard.type('0')
  await picker.getByRole('textbox', { name: 'To' }).fill('3')
  await page.keyboard.press('Enter')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$x^2 + 1,\\quad \\int_{0}^{3} \\left(x^2 + 1\\right)\\,dx = 12$')
})

test('works out an integral that is written instead of integrating it again', async () => {
  await openNote('Work\n\n$\\int_0^\\infty e^{-x}\\, dx$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-integrate')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$\\int_0^\\infty e^{-x}\\, dx = 1$')
})

test('works on what is selected in a formula, and writes after it what is part of a side', async () => {
  await openNote('Work\n\n$y = (a + b)^2 + c$')
  await page.keyboard.press('ArrowLeft')
  // Select (a + b)^2, from its end back to its start.
  for (let step = 0; step < 4; step++) await page.keyboard.press('ArrowLeft')
  for (let step = 0; step < 9; step++) await page.keyboard.press('Shift+ArrowLeft')
  await command('symbolic-expand')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$y = (a + b)^2 + c \\quad\\Rightarrow\\quad (a + b)^2 = a^{2} + 2 a b + b^{2}$')
})

test('writes after the formula what is worked out of the last part of a side', async () => {
  await openNote('Work\n\n$c + (a + b)^2$')
  await page.keyboard.press('ArrowLeft')
  for (let step = 0; step < 9; step++) await page.keyboard.press('Shift+ArrowLeft')
  await command('symbolic-expand')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$c + (a + b)^2 \\quad\\Rightarrow\\quad (a + b)^2 = a^{2} + 2 a b + b^{2}$')
})

test('puts \\approx in place of the = before an integral worked out numerically', async () => {
  await openNote('Work\n\n$\\int_0^1 x^x\\,dx =$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-integrate')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toMatch(/^Work\n\n\$\\int_0\^1 x\^x\\,dx \\approx 0\.78343051\d*\$$/)
})

test('works out a matrix named before, and writes its inverse after it', async () => {
  // A^{-1} after A = … is the inverse of that matrix, not 1/A.
  await openNote('Work\n\n$A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}, A^{-1} = $')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-simplify')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}, A^{-1} = \\frac{1}{3} \\begin{pmatrix}2 & -1\\\\-1 & 2\\end{pmatrix}$')
})

test('writes the kernel of the matrix before the cursor after it', async () => {
  await openNote('Work\n\n$B = \\begin{pmatrix} 1 & 2 & 3 \\\\ 4 & 5 & 6 \\end{pmatrix}$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-nullspace')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe(
      'Work\n\n$B = \\begin{pmatrix} 1 & 2 & 3 \\\\ 4 & 5 & 6 \\end{pmatrix},\\quad \\ker B = \\operatorname{span}\\left\\{\\begin{pmatrix}1\\\\-2\\\\1\\end{pmatrix}\\right\\}$'
    )
})

test('works out with one key what numbers cannot, after its =, with the matrix named above it', async () => {
  // Edison's: the determinant of a matrix named on the line above, in the same block.
  await openNote('Work\n\n$$\nA = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix},\n\\qquad \\det A =\n$$')
  // From after the closing dollars to the end of the line above them.
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await command('evaluate-math')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$$\nA = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix},\n\\qquad \\det A = -2\n$$')
})

test('works out math with symbols that have no value with the symbols, and says so', async () => {
  await openNote('Work\n\n$(x + 1)^2 - x^2 =$')
  await page.keyboard.press('ArrowLeft')
  await command('evaluate-math')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$(x + 1)^2 - x^2 = 2 x + 1$')
  await expect(page.locator('.app-notice')).toContainText('x has no value')
})

test('gives an exact value when there is one, and every solution of an equation', async () => {
  await openNote('Work\n\n$\\arctan 1 =$')
  await page.keyboard.press('ArrowLeft')
  await command('evaluate-math')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$\\arctan 1 = \\frac{\\pi}{4}$')

  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$x^2 - 5x + 6 = 0$')
  await page.keyboard.press('ArrowLeft')
  await command('evaluate-math')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$\\arctan 1 = \\frac{\\pi}{4}$\n\n$x^2 - 5x + 6 = 0 \\quad\\Rightarrow\\quad x = 2 \\quad\\text{or}\\quad x = 3$')
})

test('works out a sum to infinity and a function defined above', async () => {
  await openNote('Work\n\n$\\sum_{k=1}^{\\infty} \\frac{1}{k^2} =$')
  await page.keyboard.press('ArrowLeft')
  await command('evaluate-math')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$\\sum_{k=1}^{\\infty} \\frac{1}{k^2} = \\frac{\\pi^{2}}{6}$')

  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$f(x) = x^2 + 1$\n\n$f(3) =$')
  await page.keyboard.press('ArrowLeft')
  await command('evaluate-math')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe('Work\n\n$\\sum_{k=1}^{\\infty} \\frac{1}{k^2} = \\frac{\\pi^{2}}{6}$\n\n$f(x) = x^2 + 1$\n\n$f(3) = 10$')

  // Its derivative at a point, though x has a value: f is put in by SymPy, not taken as a number.
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type("\n\n$x = 5$\n\n$f'(3) =$")
  await page.keyboard.press('ArrowLeft')
  await command('evaluate-math')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toMatch(/\$x = 5\$\n\n\$f'\(3\) = 6\$$/)
})

test('solves for both function inputs when a positivity assumption is in a previous section', async () => {
  const note = '## First\n\n$x > 0$\n\n## Second\n\n$f(x) = x^2 + 1$\n\n$f(3) = 10$\n\n$f(x) = 10 \\implies x ='
  await openNote(note + '$')
  await page.keyboard.press('ArrowLeft')
  await command('evaluate-math')
  await expect.poll(() => readFile('work.md')).toBe(note + ' -3 \\quad\\text{or}\\quad x = 3$')
})

test('puts in what symbols are defined as, with their derivatives by time', async () => {
  // Edison's: the speed in cylindrical coordinates, the coordinates defined above.
  const above = 'Coordinates:\n\n$$\nx = r\\cos\\theta, \\quad y = r\\sin\\theta, \\quad z = \\alpha r\n$$\n\n'
  await openNote(`${above}$$\nv^{2} = \\dot{x}^{2} + \\dot{y}^{2} + \\dot{z}^{2} =\n$$`)
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await command('evaluate-math')
  await expect
    .poll(() => readFile('work.md'), { timeout: 30_000 })
    .toBe(`${above}$$\nv^{2} = \\dot{x}^{2} + \\dot{y}^{2} + \\dot{z}^{2} = \\alpha^{2} \\dot{r}^{2} + r^{2} \\dot{\\theta}^{2} + \\dot{r}^{2}\n$$`)
})

test('analyzes a rational function before cancellation and keeps its hole in the note', async () => {
  await openNote('Work\n\n$f(x)=\\frac{x^2-1}{x-1}$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-analyze')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toContain('\\operatorname{Holes}')
  const note = await readFile('work.md')
  expect(note).toContain('\\frac{x^2-1}{x-1}')
  expect(note).toContain('(1, 2)')
  expect(note).toContain('\\operatorname{Range}')
  expect(note).toContain('\\setminus')
})
