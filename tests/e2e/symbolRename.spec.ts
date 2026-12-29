import { test, expect } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app as electron, editor, installed, launch, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

// Exercise the same path aliases as /var → /private/var on macOS.
async function openThroughAlias(): Promise<void> {
  if (process.platform !== 'linux') return
  await electron.close()
  const real = workspace + '-real'
  await fs.rename(workspace, real)
  await fs.symlink(real, workspace, 'dir')
  await launch()
}

test('previews a semantic rename across Python files and never rewrites the same text in comments', async () => {
  test.setTimeout(90000)
  const helper = path.join(workspace, 'helper.py')
  const caller = path.join(workspace, 'main.py')
  const original = 'from helper import area\nprint(area(2)) # area(4)\nunknown_marker\n'
  await fs.writeFile(helper, 'def area(x):\n    return x*x\n')
  await fs.writeFile(caller, original)
  await treeItem('main.py').click()
  const view = editor('main.py')
  await expect(view.locator('.cm-lintRange-warning, .cm-lintRange-error').first()).toBeVisible({ timeout: 40000 })
  await view.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  const dialog = page.getByRole('dialog', { name: 'Rename symbol' })
  for (const apply of [false, true]) {
    await page.keyboard.press('F2')
    await dialog.getByRole('textbox').fill('square')
    await dialog.getByRole('button', { name: 'Preview changes' }).click()
    await expect(dialog.locator('code')).toHaveCount(3, { timeout: 15000 })
    await expect(dialog).toContainText('helper.py')
    expect(await fs.readFile(caller, 'utf8')).toBe(original)
    if (apply) await dialog.getByRole('button', { name: 'Apply changes' }).click()
    else await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  expect(await fs.readFile(helper, 'utf8')).toContain('def square(x)')
  expect(await fs.readFile(caller, 'utf8')).toContain('print(square(2)) # area(4)')
  await page.keyboard.press(`${modifier}+z`)
  await expect(view.locator('.cm-content')).toContainText('print(area(2))')
})

test('previews two Java uses even if the server combines them into one edit', async () => {
  test.skip(!process.env.JDTLS_HOME, 'Requires JDT LS')
  test.setTimeout(120000)
  const file = 'Check.java'
  const source = 'class Check {\nstatic int area(int x){ return x*x; }\nstatic int n = area(2);\nstatic int marker = unknown_marker;\n}\n'
  await fs.writeFile(path.join(workspace, file), source)
  await treeItem(file).click()
  const view = editor(file)
  await view.locator('.cm-line', { hasText: 'area(2)' }).click()
  await expect(view.locator('.cm-lintRange-error, .cm-lintRange-warning').first()).toBeVisible({ timeout: 65000 })
  await page.keyboard.press('End')
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('F2')
  const dialog = page.getByRole('dialog', { name: 'Rename symbol' })
  await dialog.getByRole('textbox').fill('square')
  await dialog.getByRole('button', { name: 'Preview changes' }).click()
  await expect(dialog.locator('code')).toHaveCount(2, { timeout: 30000 })
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect(dialog).toHaveCount(0)
  expect(await fs.readFile(path.join(workspace, file), 'utf8')).toBe(source.replaceAll('area', 'square'))
})

test('renames a Java public class with its file, constructor and callers', async () => {
  test.skip(!process.env.JDTLS_HOME, 'Requires JDT LS')
  test.setTimeout(120000)
  await openThroughAlias()
  const source = 'public class Box {\n    public Box() {}\n    public static void main(String[] args) { System.out.println(new Box().getClass().getSimpleName()); }\n}\n'
  const caller = 'class App {\n    Box box = new Box();\n    int marker = unknown_marker;\n}\n'
  const file = path.join(workspace, 'Box.java')
  const app = path.join(workspace, 'App.java')
  const target = path.join(workspace, 'Rectangle.java')
  await fs.writeFile(file, source)
  await fs.writeFile(app, caller)
  const taken = path.join(workspace, 'Taken.java')
  await fs.writeFile(taken, '// keep this file\n')
  await treeItem('App.java').dblclick()
  await expect(editor('App.java').locator('.cm-lintRange-error, .cm-lintRange-warning').first()).toBeVisible({ timeout: 65000 })
  const dialog = page.getByRole('dialog', { name: 'Rename symbol' })
  const preview = async (name: string) => {
    await dialog.getByRole('textbox').fill(name)
    await dialog.getByRole('button', { name: 'Preview changes' }).click()
  }
  await editor('App.java').locator('.cm-line', { hasText: 'new Box' }).click()
  await page.keyboard.press('End')
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('F2')
  await preview('Rectangle')
  await expect(dialog).toContainText('Box.java → Rectangle.java', { timeout: 30000 })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect(await fs.readFile(file, 'utf8')).toBe(source)
  expect(await fs.readFile(app, 'utf8')).toBe(caller)

  await treeItem('Box.java').click()
  const view = editor('Box.java')
  for (const line of [2, 3]) await view.locator(`.cm-breakpoint[data-line="${line}"]`).click()
  await view.locator('.cm-line', { hasText: 'class Box' }).click()
  await page.keyboard.press('Home')
  for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.press('F2')
  await preview('Taken')
  await expect(dialog).toContainText('already exists', { timeout: 30000 })
  await expect(dialog.getByRole('button', { name: 'Apply changes' })).toHaveCount(0)
  expect(await fs.readFile(taken, 'utf8')).toBe('// keep this file\n')
  expect(await fs.readFile(file, 'utf8')).toBe(source)
  await preview('Rectangle')
  await expect(dialog.locator('code')).toHaveCount(5, { timeout: 30000 })
  await expect(dialog).toContainText('Box.java → Rectangle.java')
  await dialog.getByRole('button', { name: 'Apply changes' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(treeItem('Rectangle.java')).toBeVisible()
  await expect(editor('Rectangle.java').locator('.cm-content')).toContainText('class Rectangle')
  await expect(editor('Rectangle.java').locator('.cm-breakpoint[data-active=true]')).toHaveCount(2)
  await expect(fs.stat(file)).rejects.toMatchObject({ code: 'ENOENT' })
  expect(await fs.readFile(target, 'utf8')).toBe(source.replaceAll('Box', 'Rectangle'))
  expect(await fs.readFile(app, 'utf8')).toBe(caller.replaceAll('Box', 'Rectangle'))
  await page.locator('.run-button').click()
  await expect(page.locator('.output-body')).toContainText(/^Rectangle$/m, { timeout: 30000 })
  await expect(page.locator('.output-status')).toHaveAttribute('data-state', 'ok')
})

for (const example of [
  { name: 'Box.py', text: 'class Box:\n    pass\nprint(Box())\nunknown_marker\n' },
  { name: 'Box.cpp', text: 'class Box {};\nBox instance;\nint marker = unknown_marker;\n' }
]) {
  test('lets the user opt into renaming a matching definition file in ' + example.name, async () => {
    test.skip(example.name.endsWith('.cpp') && !installed('clangd'), 'Requires clangd')
    test.setTimeout(90000)
    if (example.name.endsWith('.cpp')) await openThroughAlias()
    const from = path.join(workspace, example.name)
    const to = example.name.replace('Box', 'Crate')
    await fs.writeFile(from, example.text)
    await treeItem(example.name).click()
    const view = editor(example.name)
    await expect(view.locator('.cm-lintRange-error, .cm-lintRange-warning').first()).toBeVisible({ timeout: 40000 })
    await view.locator('.cm-line', { hasText: 'class Box' }).click()
    await page.keyboard.press('Home')
    for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight')
    await page.keyboard.press('F2')
    const dialog = page.getByRole('dialog', { name: 'Rename symbol' })
    await dialog.getByRole('textbox').fill('Crate')
    await dialog.getByRole('button', { name: 'Preview changes' }).click()
    const option = dialog.getByRole('checkbox', { name: 'Also rename this file to ' + to })
    await expect(option).toBeVisible({ timeout: 15000 })
    await expect(option).not.toBeChecked()
    await option.check()
    await expect(dialog.locator('b')).toHaveText(example.name + ' → ' + to)
    await dialog.getByRole('button', { name: 'Apply changes' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(treeItem(to)).toBeVisible()
    await expect(fs.stat(from)).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await fs.readFile(path.join(workspace, to), 'utf8')).toBe(example.text.replaceAll('Box', 'Crate'))
  })
}
