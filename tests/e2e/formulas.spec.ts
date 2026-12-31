import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseSettingsCategory, editor, modifier, page, showPanel, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')
const content = () => panel().locator('.cm-content')
const library = () => page.locator('.formula-panel')
const search = () => library().getByRole('searchbox')
const result = (id: string) => library().locator(`[data-formula="${id}"]`)
const saved = async (): Promise<string | null> => {
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  return readFile('work.md')
}

/** Opens a note and puts the cursor at the end of its last line. */
async function openNote(text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'work.md'), text)
  await treeItem('work.md').click()
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
}

async function showLibrary(): Promise<void> {
  await showPanel('formulas')
  await expect(search()).toBeVisible()
}

test('finds formulas by name, alias, pinyin initials and the formula itself', async () => {
  await showLibrary()
  for (const query of ["newton's second", 'F=ma', '牛顿第二', 'nddedl']) {
    await search().fill(query)
    await expect(library().locator('.formula-item').first()).toHaveAttribute(
      'data-formula',
      'physics-1/newton-second-law'
    )
  }
  await search().fill('nothing like this')
  await expect(library()).toContainText('No formula matches.')

  // A pack can be chosen on its own.
  await search().fill('')
  await library().getByRole('combobox').selectOption({ label: 'Calculus II' })
  await expect(result('calculus-2/taylor-series')).toBeVisible()
  await expect(result('physics-1/newton-second-law')).toHaveCount(0)
})

test('inserts a formula whose symbols Tab visits and typing replaces', async () => {
  await openNote('Work\n\nForce: ')
  await showLibrary()
  await search().fill('kinetic energy')
  await result('physics-1/kinetic-energy').getByRole('button', { name: /Insert/ }).click()

  // In the middle of a line the formula goes between single dollars, and its
  // first symbol is selected.
  await expect(content()).toContainText('Force: $K = \\frac{1}{2} m v^{2}$')
  await page.keyboard.type('E')
  await page.keyboard.press('Tab')
  await page.keyboard.type('2')
  await page.keyboard.press('Tab')
  await page.keyboard.type('3')
  // The last Tab leaves the formula.
  await page.keyboard.press('Tab')
  await page.keyboard.type(' done')
  expect(await saved()).toBe('Work\n\nForce: $E = \\frac{1}{2} 2 3^{2}$ done')
})

test('Escape skips the remaining symbols of a library formula and leaves the cursor after it', async () => {
  const exercise = '> [!exercise] Replace a symbol %%has U = 5 g h%% %%key leave-formula in work.md%%\n\n'
  await openNote(exercise)
  const badge = panel().locator('.cm-exercise-badge')
  await showLibrary()
  await search().fill('potential energy')
  const insert = result('physics-1/potential-energy').getByRole('button', { name: /Insert/ })
  await insert.click()
  await page.keyboard.press('Tab')
  await page.keyboard.type('5')
  await expect(content().locator('.cm-snippet-placeholder')).toHaveText(['g', 'h'])
  await expect(badge).toHaveText('○ To do')
  await page.keyboard.press('Escape')
  await expect(badge).toHaveText('✓ Done')
  await expect(content().locator('.cm-snippet-placeholder, .cm-snippet-stop')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await page.keyboard.type('Again: ')
  await insert.click()
  await page.keyboard.press('Escape')
  await page.keyboard.type(' done')
  expect(await saved()).toBe(exercise + '$$\nU = 5 g h\n$$\nAgain: $U = m g h$ done')
})

test('Escape dismisses an open completion list before leaving a library formula', async () => {
  await openNote('Work\n\nEnergy: ')
  await showLibrary()
  await search().fill('potential energy')
  await result('physics-1/potential-energy').getByRole('button', { name: /Insert/ }).click()
  await page.keyboard.type('\\alp')
  const list = panel().locator('.cm-tooltip-autocomplete')
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(content().locator('.cm-snippet-placeholder')).toHaveText(['m', 'g', 'h'])
  await page.keyboard.press('Escape')
  await page.keyboard.type(' done')
  expect(await saved()).toBe('Work\n\nEnergy: $\\alp = m g h$ done')
})

test('moves through the symbols with Tab in a LaTeX file too, and keeps a formula inside its quote', async () => {
  await fs.writeFile(path.join(workspace, 'work.tex'), 'Energy: ')
  await treeItem('work.tex').click()
  const tex = editor('work.tex').locator('.cm-content')
  await tex.click()
  await page.keyboard.press(`${modifier}+End`)
  await showLibrary()
  await search().fill('kinetic energy')
  await result('physics-1/kinetic-energy').getByRole('button', { name: /Insert/ }).click()
  await page.keyboard.type('E')
  await page.keyboard.press('Tab')
  await page.keyboard.type('2')
  await page.keyboard.press('Escape')
  await page.keyboard.type(' done')
  await expect(tex).toContainText('Energy: E = \\frac{1}{2} 2 v^{2} done')

  await page.getByRole('tab', { name: 'Files' }).click()
  await openNote('Work\n\n> ')
  await showLibrary()
  await result('physics-1/kinetic-energy').getByRole('button', { name: /Insert/ }).click()
  expect(await saved()).toBe('Work\n\n> $$\n> K = \\frac{1}{2} m v^{2}\n> $$')
})

test('puts a formula on lines of its own on an empty line, in the chosen vector notation', async () => {
  await openNote('Work\n\n')
  await showLibrary()
  await search().fill('lorentz force')
  await result('physics-2/magnetic-force').click()
  // The details show every form; clicking one inserts it.
  await result('physics-2/magnetic-force').getByRole('button', { name: 'Insert this form: Lorentz force' }).click()
  expect(await saved()).toBe('Work\n\n$$\n\\vec{F} = q (\\vec{E} + \\vec{v} \\times \\vec{B})\n$$')

  // Keep both sidebars open while changing the notation in a narrow pane.
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    window.setContentSize(1120, 720)
    window.webContents.send('menu:command', 'settings')
  })
  await chooseSettingsCategory('Math')
  await page.getByRole('radiogroup', { name: 'Vectors' }).getByText('Bold').click()
  await page.getByRole('tab', { name: 'work.md' }).click()
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('Enter')
  await result('physics-2/magnetic-force').getByRole('button', { name: 'Insert: Magnetic force' }).click()
  await expect(content()).toContainText('$\\mathbf{F} = q \\mathbf{v} \\times \\mathbf{B}$')
})

test('refreshes formulas on reopening the panel and retains its search', async () => {
  const file = path.join(workspace, 'work.md')
  await fs.writeFile(file, '> [!formula] Spring period\n> $$T = 1$$')
  await showLibrary()
  await search().fill('Spring')
  const own = result('note:work.md:1')
  await expect(own).toContainText('Spring period')
  await showPanel('constants')
  await expect(library()).toBeHidden()
  await fs.writeFile(file, '> [!formula] Spring energy\n> $$E = 2$$')
  // The old entry must not be offered while a fresh scan starts on reopen.
  await expect(own).toContainText('Spring energy')
  await showLibrary()
  await expect(search()).toHaveValue('Spring')
  await expect(own).toContainText('Spring energy')
})

test('lists the formulas marked in notes and opens their note', async () => {
  await fs.writeFile(
    path.join(workspace, 'notes', 'mine.md'),
    [
      '# My formulas',
      '',
      '> [!formula] Spring period',
      '> aliases: 弹簧周期',
      '> $$T = 2\\pi\\sqrt{m/k}$$',
      '> - $m$: mass [kg]',
      '> - $k$: spring constant [N/m]'
    ].join('\n')
  )
  await showLibrary()
  await library().getByRole('combobox').selectOption({ label: 'My notes (1)' })
  await search().fill('thzq')
  const own = result('note:notes/mine.md:3')
  await expect(own).toContainText('Spring period')
  await own.click()
  await expect(own.locator('.formula-symbols')).toContainText('spring constant')
  await own.getByRole('button', { name: 'Open the note' }).click()
  await expect(editor('notes/mine.md')).toBeVisible()
  // The note takes the focus once it has loaded, so the search is typed in
  // after that; typing sooner would lose the rest of the text to the note.
  await expect(editor('notes/mine.md').locator('.cm-content')).toBeFocused()

  // A formula added to a note shows up without reopening anything.
  await fs.appendFile(
    path.join(workspace, 'notes', 'mine.md'),
    '\n\n> [!formula] Pendulum period\n> $$T = 2\\pi\\sqrt{L/g}$$\n'
  )
  await search().fill('pendulum period')
  await expect(result('note:notes/mine.md:9')).toBeVisible({ timeout: 5000 })
})

test('opens the library from the menu with its search focused', async () => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'formulas')
  })
  await expect(search()).toBeFocused()
  await page.keyboard.type('chain rule')
  await page.keyboard.press('ArrowDown')
  await expect(result('calculus-1/chain-rule')).toHaveAttribute('aria-selected', 'true')
})

test('works out the symbol left empty and inserts the working', async () => {
  await openNote('Work\n\n')
  await showLibrary()
  await search().fill('kinetic energy')
  const item = result('physics-1/kinetic-energy')
  await item.click()
  await item.getByRole('button', { name: 'Calculate' }).click()
  await expect(item).toContainText('Units agree: kg·m²/s²')
  await item.getByRole('textbox', { name: 'Value of K' }).fill('9')
  await item.getByRole('textbox', { name: 'Value of m' }).fill('2')
  await expect(item.getByRole('status')).toContainText('v=3')
  await item.getByRole('button', { name: 'Insert the working' }).click()
  expect(await saved()).toBe(
    'Work\n\n$$\n9 = \\frac{1}{2} \\cdot 2 v^{2} \\quad\\Rightarrow\\quad v = 3\\,\\mathrm{m/s}\n$$'
  )
})

test('works out a cross product from components and says how a vector was read', async () => {
  await openNote('Work\n\n')
  await showLibrary()
  await search().fill('angular momentum')
  const item = result('physics-1/angular-momentum')
  await item.click()
  await item.getByRole('button', { name: 'Calculate' }).click()
  await item.getByRole('textbox', { name: 'Value of \\vec{r}' }).fill('1, 0')
  await item.getByRole('textbox', { name: 'Value of \\vec{p}' }).fill('0, 3')
  await expect(item.getByRole('combobox', { name: 'Dimensions' })).toContainText('Auto (2D)')
  await expect(item).toContainText('2D vector')
  await expect(item.getByRole('textbox', { name: 'Value of \\vec{L}' })).toHaveAttribute('placeholder', '0, 0, 3')
  await expect(item).toContainText('Units agree: kg·m²/s')

  // One number next to vectors with components holds up the calculation.
  await item.getByRole('textbox', { name: 'Value of \\vec{p}' }).fill('-2')
  await expect(item).toContainText('type its components, as the other vectors')
  await expect(item.getByRole('textbox', { name: 'Value of \\vec{L}' })).not.toHaveAttribute('placeholder', /,/)

  // Numbers only are components on a line.
  await item.getByRole('textbox', { name: 'Value of \\vec{r}' }).fill('1.5')
  await expect(item).toContainText('component on a line')
  await expect(item.getByRole('combobox', { name: 'Dimensions' })).toContainText('Auto (on a line)')
  // Two vectors on one line have no cross product.
  await expect(item.getByRole('textbox', { name: 'Value of \\vec{L}' })).toHaveAttribute('placeholder', '0')

  await item.getByRole('textbox', { name: 'Value of \\vec{r}' }).fill('1, 0')
  await item.getByRole('textbox', { name: 'Value of \\vec{p}' }).fill('0, 3, 0')
  await expect(item.getByRole('combobox', { name: 'Dimensions' })).toContainText('Auto (3D)')
  await item.getByRole('button', { name: 'Insert the working' }).click()
  expect(await saved()).toBe(
    'Work\n\n$$\n\\vec{L} = \\left(1, 0, 0\\right) \\times \\left(0, 3, 0\\right) \\quad\\Rightarrow\\quad \\vec{L} = \\left(0, 0, 3\\right)\\,\\mathrm{kg\\cdot m^{2}/s}\n$$'
  )
})

test('works out the math at the cursor with values given earlier in the note', async () => {
  // Dollars in code are examples, not values.
  await openNote('Given $m = 2$, $g = 9.81\\,\\mathrm{m/s^2}$ and $h = 3$.\n\n```\n$m = 100$\n```\n\nNot `$h = 7$`.\n\n$U = m g h =$')
  // The cursor is after the closing dollar; go back inside the formula.
  await page.keyboard.press('ArrowLeft')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  expect(await saved()).toBe(
    'Given $m = 2$, $g = 9.81\\,\\mathrm{m/s^2}$ and $h = 3$.\n\n```\n$m = 100$\n```\n\nNot `$h = 7$`.\n\n$U = m g h = 58.86$'
  )

  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$v^2 + 1$')
  await page.keyboard.press('ArrowLeft')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect(page.locator('.app-notice')).toContainText('v has no value')
})

test('reads values given before in the same formula, and a sum spaced out with \\quad as one', async () => {
  await openNote('$m = 2, \\quad m^2 + 2 \\quad + 3 =$')
  await page.keyboard.press('ArrowLeft')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect.poll(saved).toBe('$m = 2, \\quad m^2 + 2 \\quad + 3 = 9$')

  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\n\n$2 + \\quad 3 =$')
  await page.keyboard.press('ArrowLeft')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect.poll(saved).toBe('$m = 2, \\quad m^2 + 2 \\quad + 3 = 9$\n\n$2 + \\quad 3 = 5$')
})

test('takes the values of the section, or of the whole file when the settings say so', async () => {
  const evaluate = async (): Promise<void> => {
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
    })
  }
  const scope = async (choice: 'This section' | 'Whole file'): Promise<void> => {
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'settings')
    })
    await chooseSettingsCategory('Math')
    await page.getByRole('radiogroup', { name: 'Values to use' }).getByText(choice).click()
    await page.getByRole('tab', { name: 'work.md' }).click()
  }
  // Before the first heading counts everywhere; Problem 1's m does not count in Problem 2.
  await openNote('$g \\approx 9.8$\n\n## Problem 1\n\n$m = 2$\n\n## Problem 2\n\n$m g =$')
  await page.keyboard.press('ArrowLeft')
  await evaluate()
  // Without a value in this section, m is kept as a symbol, when SymPy is there; else only said.
  await expect(page.locator('.app-notice')).toContainText('m has no value in this section')
  if ((await saved()) !== '$g \\approx 9.8$\n\n## Problem 1\n\n$m = 2$\n\n## Problem 2\n\n$m g =$') {
    expect(await saved()).toBe('$g \\approx 9.8$\n\n## Problem 1\n\n$m = 2$\n\n## Problem 2\n\n$m g = 9.8 m$')
    await page.keyboard.press(`${modifier}+Z`)
    await expect.poll(saved).toBe('$g \\approx 9.8$\n\n## Problem 1\n\n$m = 2$\n\n## Problem 2\n\n$m g =$')
  }

  await scope('Whole file')
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('ArrowLeft')
  await evaluate()
  await expect.poll(saved).toBe('$g \\approx 9.8$\n\n## Problem 1\n\n$m = 2$\n\n## Problem 2\n\n$m g = 19.6$')
  await scope('This section')
})

test('works out math in a block whose closing dollars are not typed yet', async () => {
  await openNote('$m = 2$\n\n$$\nm + 1 =')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect.poll(saved).toBe('$m = 2$\n\n$$\nm + 1 = 3')
})

test('checks an equation with units in a quote, and says why math cannot be worked out', async () => {
  const note = '$3\\,\\mathrm{furlong} =$\n\n> [!formula]\n> $$\n> 2\\,\\mathrm{s} = 2\\,\\mathrm{s}\n> $$'
  await openNote(note)
  // From the end of the note to the end of the equation.
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect(page.locator('.app-notice')).toContainText('Both sides are equal: 2 s. Their units agree.')

  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect(page.locator('.app-notice')).toContainText('The unit “furlong” is not known')
  expect(await saved()).toBe(note)
})

test('inserts a theorem as a callout and lists the theorems of notes', async () => {
  await openNote('Notes\n\n')
  await showLibrary()
  await search().fill('liouville')
  const liouville = result('complex-analysis/liouville')
  await expect(liouville.locator('.formula-kind')).toHaveText('Theorem')
  await expect(liouville.locator('.formula-statement-short')).toContainText('A bounded entire function is constant.')
  await liouville.click()
  await liouville.getByRole('button', { name: 'Insert as a Theorem callout' }).click()
  expect(await saved()).toBe("Notes\n\n> [!theorem] Liouville's theorem\n> A bounded entire function is constant.")

  await fs.writeFile(
    path.join(workspace, 'notes', 'groups.md'),
    ['> [!theorem] Lagrange', '> If $H \\le G$, then $|H|$ divides $|G|$.', '', '> [!definition]', '> A group is abelian if $gh = hg$.'].join('\n')
  )
  // The theorem just inserted into work.md is one of them.
  await library().getByRole('combobox').selectOption({ label: 'My notes (3)' })
  await search().fill('')
  await expect(library().locator('.formula-item')).toHaveCount(3)
  await expect(result('note:notes/groups.md:1')).toContainText('Lagrange')
  await expect(result('note:notes/groups.md:4')).toContainText('A group is abelian')
})

test('shows the whole of a formula beside the list while Cmd or Ctrl is held over it', async () => {
  await showLibrary()
  await search().fill('kinetic energy')
  const item = result('physics-1/kinetic-energy')
  const peek = page.locator('.formula-peek')

  // Resting on it alone shows nothing, as for links.
  await item.hover()
  await page.waitForTimeout(600)
  await expect(peek).toHaveCount(0)

  await page.keyboard.down(modifier)
  await item.hover({ position: { x: 20, y: 10 } })
  await expect(peek).toBeVisible()
  await expect(peek).toHaveAttribute('data-formula', 'physics-1/kinetic-energy')
  await expect(peek.locator('.katex-display').first()).toBeVisible()
  await page.keyboard.up(modifier)
  // Beside the list, not over it: on whichever side has room, so left of the
  // list in the right sidebar, where the library is by default.
  const list = (await library().boundingBox())!
  const box = (await peek.boundingBox())!
  expect(box.x + box.width <= list.x + 1 || box.x >= list.x + list.width - 1).toBe(true)

  await page.mouse.move(5, 5)
  await expect(peek).toHaveCount(0)

  // With previews on hover, resting is enough.
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await item.hover({ position: { x: 30, y: 10 } })
  await expect(peek).toBeVisible()
})

test('a calculation hint closes before Escape leaves the formula and links to its setting', async () => {
  await openNote('$v + 1 =$')
  await page.keyboard.press('ArrowLeft')
  const calculate = () => app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await calculate()
  const hint = panel().locator('.math-hint')
  await expect(hint).toContainText('v has no value')
  await expect(content()).toBeFocused()
  const position = await page.locator('.status-position').textContent()
  await page.keyboard.press('Escape')
  await expect(hint).toHaveCount(0)
  await expect(page.locator('.status-position')).toHaveText(position!)
  await calculate()
  await hint.getByRole('button', { name: 'Change value scope' }).click()
  await expect(page.getByRole('radiogroup', { name: 'Values to use' })).toBeInViewport()
})

test('resolving a mixed number changes only the chosen literal and retains its sign', async () => {
  await openNote('$a=3\\frac14,\\quad -2\\frac13+1 1/2=$')
  await page.keyboard.press('ArrowLeft')
  const calculate = () => app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  const hint = panel().locator('.math-hint')
  await calculate()
  await expect(hint).toContainText('Mixed number or product?')
  await expect(content()).toContainText('-2\\frac13+1 1/2=')
  await hint.getByRole('button', { name: '2 + 1/3' }).click()
  await expect(content()).toContainText('a=3\\frac14,\\quad -(2+\\frac{1}{3})+1 1/2=')
  await calculate()
  await hint.getByRole('button', { name: '1 × 1/2' }).click()
  await calculate()
  await expect(content()).toContainText('-(2+\\frac{1}{3})+(1\\cdot\\frac{1}{2})= -\\frac{11}{6}')
})
