import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const suggestions = (file: string) => editor(file).locator('.cm-tooltip-autocomplete')

/** Opens a file with `text` and puts the cursor at its end. */
async function open(file: string, text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, file), text)
  await treeItem(file).click()
  await editor(file).locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
}

/**
 * Takes the highlighted suggestion. A key pressed at the very moment the list
 * appears is meant for the text, so the test waits as a person would.
 */
async function accept(key = 'Enter'): Promise<void> {
  await page.waitForTimeout(150)
  await page.keyboard.press(key)
}

/**
 * Waits for the language server's suggestions, asking again as a person
 * would: a server that has only just started may answer before it has
 * read the libraries, with nothing.
 */
async function serverSuggests(file: string, first: RegExp): Promise<void> {
  const option = suggestions(file).getByRole('option').first()
  await expect(async () => {
    if (!(await option.textContent({ timeout: 2000 }).catch(() => null))?.match(first)) {
      await page.keyboard.press('Control+Space')
    }
    await expect(option).toContainText(first, { timeout: 3000 })
  }).toPass({ timeout: 40000 })
}

async function saved(file: string): Promise<string | null> {
  await expect(editor(file)).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  return readFile(file)
}

test('completes Python names, keywords and the parts of math', async () => {
  await open('demo.py', 'import math\n\ndef area(radius):\n    return math.pi * radius ** 2\n\n')

  await page.keyboard.type('pri')
  await expect(suggestions('demo.py')).toBeVisible()
  await expect(suggestions('demo.py').getByRole('option').first()).toHaveText(/^print/)
  await accept()
  await page.keyboard.type('(ar')
  // A function of the file's own.
  await expect(suggestions('demo.py').getByRole('option', { name: 'area' })).toBeVisible()
  await accept('Tab')
  await page.keyboard.type('(math.sq')
  await expect(suggestions('demo.py').getByRole('option').first()).toHaveText(/^sqrt/)
  await accept('Tab')
  await page.keyboard.type('(2)))')

  expect(await saved('demo.py')).toBe(
    'import math\n\ndef area(radius):\n    return math.pi * radius ** 2\n\nprint(area(math.sqrt(2)))'
  )

  // Nothing is offered inside a string.
  await page.keyboard.press('Enter')
  await page.keyboard.type('s = "pri')
  await page.waitForTimeout(400)
  await expect(suggestions('demo.py')).toHaveCount(0)
})

test('completes C++ directives, headers and names', async () => {
  await open('main.cpp', '')

  await page.keyboard.type('#incl')
  await expect(suggestions('main.cpp').getByRole('option').first()).toHaveText(/^include/)
  await accept()
  await page.keyboard.type(' <iost')
  await expect(suggestions('main.cpp').getByRole('option').first()).toHaveText(/^iostream/)
  await accept()
  await page.keyboard.type('>\nint total = 0;\nint main() { std::cou')
  await expect(suggestions('main.cpp').getByRole('option').first()).toHaveText(/^cout/)
  await accept()
  await page.keyboard.type(' << tot')
  // A name declared in the file.
  await expect(suggestions('main.cpp').getByRole('option').first()).toHaveText(/^total/)
  await accept()
  await page.keyboard.type('; }')

  expect(await saved('main.cpp')).toContain('#include <iostream>\nint total = 0;\nint main() { std::cout << total; }')
})

test('completes LaTeX commands in the math of a note, and code in its code blocks', async () => {
  await open('work.md', 'Work\n\n')

  // Not in the text around the math.
  await page.keyboard.type('a \\fr')
  await page.waitForTimeout(400)
  await expect(suggestions('work.md')).toHaveCount(0)
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')

  await page.keyboard.type('mkx = \\fr')
  await expect(suggestions('work.md').getByRole('option').first()).toHaveText(/^\\frac/)
  // The command comes with its braces, and Tab moves from one to the next.
  await accept()
  await page.keyboard.type('a')
  await page.keyboard.press('Tab')
  await page.keyboard.type('b')
  await page.keyboard.press('Tab')
  await page.keyboard.type(' + \\alp')
  await expect(suggestions('work.md').getByRole('option').first()).toHaveText(/^\\alpha/)
  await accept()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')

  await page.keyboard.type('```python\nprin')
  await expect(suggestions('work.md').getByRole('option').first()).toHaveText(/^print/)
  await accept()

  expect(await saved('work.md')).toBe('Work\n\na $x = \\frac{a}{b} + \\alpha$\n\n```python\nprint')
})

test('typesets math commands in the list, and offers the symbols with subscripts the note uses', async () => {
  await open('formula.md', 'Given $v_0 = 3$ and $v_{max}$.\n\n')
  await page.keyboard.type('mk\\alp')
  const first = suggestions('formula.md').getByRole('option').first()
  await expect(first).toHaveText(/^\\alpha/)
  await expect(first.locator('.cm-completionMath')).toContainText('α')
  await accept()

  await page.keyboard.type(' + v_')
  await expect(suggestions('formula.md').getByRole('option', { name: /v_\{max\}/ })).toBeVisible()
  await expect(suggestions('formula.md').getByRole('option', { name: /v_\{0\}/ })).toContainText('in this note')
  await page.keyboard.type('m')
  await expect(suggestions('formula.md').getByRole('option').first()).toHaveText(/^v_\{max\}/)
  await accept()
  await page.keyboard.type(' = 1')
  expect(await saved('formula.md')).toBe('Given $v_0 = 3$ and $v_{max}$.\n\n$\\alpha + v_{max} = 1$')
})

test('offers commands of your own from the settings, typeset', async () => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'Math' }).click()
  await page.getByRole('textbox', { name: 'Your own math commands' }).fill('\\newcommand{\\RR}{\\mathbb{R}}')
  await expect.poll(async () => (await storedSettings()).mathMacros).toContain('\\RR')

  await open('own.md', 'Reals\n\n')
  await page.keyboard.type('mkx \\in \\RR')
  const option = suggestions('own.md').getByRole('option').first()
  await expect(option).toHaveText(/^\\RR/)
  await expect(option).toContainText('your command')
  await expect(option.locator('.cm-completionMath')).toContainText('R')
})

test('moves through the braces of a command in a LaTeX file, and completes the names of a C++ block in a note', async () => {
  await open('paper.tex', '\\section{Energy}\n')
  await page.keyboard.type('E = \\fr')
  await expect(suggestions('paper.tex').getByRole('option').first()).toHaveText(/^\\frac/)
  await accept()
  await page.keyboard.type('1')
  await page.keyboard.press('Tab')
  await page.keyboard.type('2')
  await page.keyboard.press('Tab')
  await page.keyboard.type(' mv^2')
  expect(await saved('paper.tex')).toBe('\\section{Energy}\nE = \\frac{1}{2} mv^2')

  // Ask for a value in an expression. At namespace scope clangd expects a
  // type or declaration, so only the editor's word fallback may offer total.
  await open('notes.md', 'Sum\n\n```cpp\nint total = 0;\nint main() { return ')
  await page.keyboard.type('tot')
  await expect(suggestions('notes.md').getByRole('option').first()).toHaveText(/^total/)
  await accept()
  await page.keyboard.type('; }')
  expect(await saved('notes.md')).toContain('int main() { return total; }')
})

test('can be turned off in the settings', async () => {
  await open('off.py', '')
  await page.keyboard.type('pri')
  await expect(suggestions('off.py')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await page.getByRole('switch', { name: 'Suggest completions while typing' }).uncheck()
  await expect.poll(storedSettings).toMatchObject({ codeCompletion: false })

  await treeItem('off.py').click()
  await editor('off.py').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('nt')
  await page.waitForTimeout(400)
  await expect(suggestions('off.py')).toHaveCount(0)
})

test('suggests names from libraries and modules through the language server, with their parameters', async () => {
  test.setTimeout(90000)
  await fs.writeFile(
    path.join(workspace, 'helpers.py'),
    'def kinetic_energy(mass, speed):\n    """The kinetic energy of a moving mass."""\n    return mass * speed ** 2 / 2\n'
  )
  await open('lib.py', 'import os\nimport helpers\n\n')

  // Names that only the server knows: a module of the folder, and a part of the standard library.
  // A name is found by the starts of its words, as in VS Code.
  await page.keyboard.type('helpers.ke')
  await serverSuggests('lib.py', /^kinetic_energy/)
  // What the highlighted name is shows beside the list: its signature and documentation.
  const info = page.locator('.cm-completionInfo')
  await expect(info).toContainText('kinetic energy of a moving mass', { timeout: 10000 })
  await expect(info).toContainText('mass')
  await accept()
  await page.keyboard.type('(')
  // The parameters show while the call is typed.
  await expect(editor('lib.py').locator('.cm-lsp-signature-tooltip')).toContainText('mass', { timeout: 10000 })
  await page.keyboard.type('2, 3)')
  await page.keyboard.press('Enter')
  await page.keyboard.type('os.path.jo')
  await expect(suggestions('lib.py').getByRole('option').first()).toHaveText(/^join/, { timeout: 10000 })
  await accept()

  expect(await saved('lib.py')).toBe('import os\nimport helpers\n\nhelpers.kinetic_energy(2, 3)\nos.path.join')
})

test('suggests C++ members through clangd when it is installed, and says so in the settings', async () => {
  test.setTimeout(90000)
  const clangd = await page.evaluate(() => window.stemma.languageServer.find('cpp'))
  await open('main.cpp', '#include <string>\n\nint main() {\n    std::string name;\n    ')
  if (clangd !== null) {
    await page.keyboard.type('name.subs')
    // The server's own label, with the parameters, which each standard library names its own way.
    await serverSuggests('main.cpp', /^substr\(.*size_type/)
  } else {
    // Without clangd the editor's own suggestions remain.
    await page.keyboard.type('ret')
    await expect(suggestions('main.cpp').getByRole('option').first()).toHaveText(/^return/)
  }
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await expect(page.locator('.settings-servers')).toContainText('Python: pyright, built in')
  await expect(page.locator('.settings-servers')).toContainText(clangd === null ? 'clangd not found' : `clangd at ${clangd}`)
})

test('reads a C file as C through clangd, with the C options', async () => {
  test.setTimeout(90000)
  const clangd = await page.evaluate(() => window.stemma.languageServer.find('cpp'))
  test.skip(clangd === null, 'clangd is not installed')
  // `new` is a name in C but not in C++, so the members only come when the file is read as C.
  await open('shape.c', '#include <math.h>\n\nstruct point { double x, y; };\n\nint main(void) {\n    struct point new = {3, 4};\n    ')
  await page.keyboard.type('new.')
  await serverSuggests('shape.c', /^x/)
})

test('clangd keeps flags from the project database when a C++ compiler is selected', async () => {
  test.setTimeout(90000)
  test.skip(!(await page.evaluate(() => window.stemma.languageServer.find('cpp'))), 'clangd is not installed')
  const compiler = await page.evaluate(async () => (await window.stemma.run.tools()).cpp.path)
  test.skip(!compiler, 'Requires a C++ compiler')
  await page.evaluate((cppCompiler) => window.stemma.settings.update({ cppCompiler }), compiler!)

  const file = path.join(workspace, 'project.cpp')
  await fs.mkdir(path.join(workspace, 'out'))
  await fs.writeFile(path.join(workspace, '.clangd'), 'CompileFlags:\n  CompilationDatabase: out\n')
  await fs.writeFile(path.join(workspace, 'out', 'compile_commands.json'), JSON.stringify([
    { directory: workspace, file, arguments: ['clang++', '-DPROJECT', '-c', file] }
  ]))
  await fs.writeFile(path.join(workspace, 'point.h'), '#ifdef PROJECT\nstruct Point { int projectCoordinate; };\n#endif\n')
  await open('project.cpp', '#include "point.h"\nint main() { Point point; ')
  await page.keyboard.type('point.proj')
  await serverSuggests('project.cpp', /^projectCoordinate/)
})

const KINETIC = 'def kinetic_energy(mass, speed):\n    """The kinetic energy of a moving mass."""\n    return mass * speed ** 2 / 2\n'

/** Rests the pointer on the first `text` in `area`, which is what a person does to see what a name is. */
async function hover(area: ReturnType<typeof editor>, text: string): Promise<void> {
  const box = await area.locator('.cm-line', { hasText: text }).last().boundingBox()
  if (!box) throw new Error(`No line with ${text}`)
  await page.mouse.move(box.x + 20, box.y + box.height / 2)
}

test('completes the code blocks of a note through pyright, with what earlier blocks define, and describes names on hover', async () => {
  test.setTimeout(90000)
  await open('energy.md', 'Energy\n\n```python\nimport os\n' + KINETIC + '```\n\nThen:\n\n```python\n')
  // A name from the block above, and a library's.
  await page.keyboard.type('kin')
  await serverSuggests('energy.md', /^kinetic_energy/)
  await expect(page.locator('.cm-completionInfo')).toContainText('kinetic energy of a moving mass', { timeout: 10000 })
  await accept()
  await page.keyboard.type('(2, 3)\nos.path.jo')
  await serverSuggests('energy.md', /^join/)
  await accept()
  await page.keyboard.press('Escape')

  await hover(editor('energy.md'), 'kinetic_energy(2, 3)')
  await expect(page.locator('.cm-lsp-hover-tooltip')).toContainText('kinetic energy of a moving mass', { timeout: 15000 })
  expect(await saved('energy.md')).toContain('```python\nkinetic_energy(2, 3)\nos.path.join')
})

test("completes a notebook's cells through pyright, with what the other cells define", async () => {
  test.setTimeout(90000)
  const notebook = {
    cells: [
      { cell_type: 'code', execution_count: null, id: 'define', metadata: {}, outputs: [], source: ['%matplotlib inline\n', ...KINETIC.split(/(?<=\n)/)] },
      { cell_type: 'code', execution_count: null, id: 'use', metadata: {}, outputs: [], source: ['x = 1\n'] }
    ],
    metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
    nbformat: 4,
    nbformat_minor: 5
  }
  await fs.writeFile(path.join(workspace, 'energy.ipynb'), JSON.stringify(notebook))
  await treeItem('energy.ipynb').click()
  const cell = page.locator('.nb-cell[data-cell="use"]')
  await cell.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\nkinetic_e')
  const option = cell.locator('.cm-tooltip-autocomplete').getByRole('option').first()
  await expect(async () => {
    if (!(await option.textContent({ timeout: 2000 }).catch(() => null))?.match(/^kinetic_energy/)) await page.keyboard.press('Control+Space')
    await expect(option).toContainText(/^kinetic_energy/, { timeout: 3000 })
  }).toPass({ timeout: 40000 })
  await accept()
  await expect(cell.locator('.cm-content')).toContainText('kinetic_energy')
  await page.keyboard.press('Escape')
  await hover(cell, 'kinetic_energy')
  await expect(page.locator('.cm-lsp-hover-tooltip')).toContainText('kinetic energy of a moving mass', { timeout: 15000 })
})

test('F12, diagnostics and manual completion stay available without automatic popups', async () => {
  test.setTimeout(80000)
  await page.evaluate(() => window.stemma.settings.update({ codeCompletion: false }))
  await open('quiet.py', 'def twice(x):\n    return x * 2\n\nmissing_name\ntwice(21)')
  const panel = editor('quiet.py')
  await expect(panel.locator('.cm-lintRange-error, .cm-lintRange-warning').filter({ hasText: 'missing_name' }).first()).toBeVisible({ timeout: 40000 })
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('F12')
  await expect(page.locator('.status-bar')).toContainText('Ln 1')
  await page.keyboard.press(modifier + '+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('twi')
  await page.waitForTimeout(400)
  await expect(suggestions('quiet.py')).toHaveCount(0)
  await page.keyboard.press('Control+Space')
  await expect(suggestions('quiet.py')).toContainText('twice')
})

test('a stale renderer cannot restart disabled language services', async () => {
  await page.evaluate(() => window.stemma.settings.update({ languageServices: false }))
  for (const language of ['python', 'java', 'cpp'] as const) {
    expect(await page.evaluate((lang) => window.stemma.languageServer.start(lang), language)).toMatchObject({ available: false })
  }
  await page.evaluate(() => window.stemma.settings.update({ languageServices: true }))
  expect(await page.evaluate(() => window.stemma.languageServer.start('python'))).toMatchObject({ available: true })
})
