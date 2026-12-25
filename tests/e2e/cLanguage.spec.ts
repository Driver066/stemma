import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, chooseFromNextMenu, editor, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function open(name: string, language: 'C' | 'C++'): Promise<void> {
  await fs.writeFile(path.join(workspace, name), '')
  await treeItem(name).click()
  await expect(editor(name).locator('.cm-content')).toBeVisible()
  await expect.poll(() => app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label))).toContain(language)
  await expect(page.locator('.status-bar').getByRole('button', { name: language, exact: true })).toBeVisible()
}

async function choose(language: 'C' | 'C++', submenu: string, item: string): Promise<void> {
  await chooseFromNextMenu(submenu, item)
  await page.locator('.status-bar').getByRole('button', { name: language, exact: true }).click()
}

test('runs the C program template with its own standard and keeps C++ settings separate', async () => {
  // As in run.spec.ts, the first compiler launch on Windows CI can use
  // the entire default test budget before the C++ checks even start.
  const windows = process.platform === 'win32'
  if (windows) test.setTimeout(90_000)
  await open('example.c', 'C')
  await choose('C', 'C Standard', 'C11')
  await expect.poll(storedSettings).toMatchObject({ cFlags: '-std=c11 -O2 -Wall', cppFlags: '-std=c++17 -O2 -Wall' })
  await choose('C', 'Insert Code', 'Program    int main(void) { … }')
  await expect(editor('example.c').locator('.cm-content')).toContainText('#include <stdio.h>')
  await page.locator('.run-button').click()
  await expect(page.locator('.output-status')).toHaveAttribute('data-state', 'ok', { timeout: windows ? 60_000 : 30_000 })
  await expect(page.locator('.output-body')).toContainText('-std=c11')
  await expect(page.locator('.output-body')).toContainText('Hello, world!')

  await open('example.cpp', 'C++')
  await choose('C++', 'C++ Standard', 'C++20')
  await expect.poll(storedSettings).toMatchObject({ cFlags: '-std=c11 -O2 -Wall', cppFlags: '-std=c++20 -O2 -Wall' })
})

test('opens each language at its own cppreference page and prefers its results', async () => {
  const folder = path.join(base, 'user-data', 'docs', 'cpp')
  const files = path.join(folder, 'files', 'reference', 'en')
  await fs.mkdir(files, { recursive: true })
  await fs.writeFile(path.join(files, 'cpp.html'), '<h1>C++ reference</h1>')
  await fs.writeFile(path.join(files, 'c.html'), '<h1>C reference</h1>')
  const manifest = { id: 'cpp', version: '20250209', language: 'en', start: 'reference/en/cpp.html', size: 1024, entries: 2 }
  await fs.writeFile(path.join(folder, 'manifest.json'), JSON.stringify(manifest))
  await fs.writeFile(path.join(folder, 'index.json'), JSON.stringify([
    { name: 'printf', kind: 'C', path: 'reference/en/c.html' },
    { name: 'std::printf', kind: 'C++', path: 'reference/en/cpp.html' }
  ]))
  const heading = page.frameLocator('.docs-frame').locator('h1')
  const search = page.locator('.docs-search')
  const first = page.locator('.docs-hit-name').first()
  await open('input.c', 'C')
  await choose('C', 'Documentation', 'C Reference')
  await expect(heading).toHaveText('C reference')
  await search.fill('printf')
  await expect(first).toHaveText('printf')

  await open('input.cpp', 'C++')
  await choose('C++', 'Documentation', 'C++ Reference')
  await expect(heading).toHaveText('C++ reference')
  await search.fill('printf')
  await expect(first).toHaveText('std::printf')
})
