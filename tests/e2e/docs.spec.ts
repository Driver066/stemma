import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, editor, launch, page, treeItem, useWorkspace } from './harness'
import { cppreferenceZip, pythonDocsZip } from '../zipFiles'

useWorkspace()

const docs = () => page.locator('.docs-panel')
const search = () => docs().getByRole('searchbox', { name: 'Search the documentation' })

async function openDocs(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'docs-open')
  })
  await expect(docs()).toBeVisible()
}

/** Answers the next file dialog with `file`, as if the user had picked it. */
async function pickNextFile(file: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    const original = dialog.showOpenDialog
    dialog.showOpenDialog = (async () => {
      dialog.showOpenDialog = original
      return { canceled: false, filePaths: [picked] }
    }) as typeof dialog.showOpenDialog
  }, file)
}

test('installs the Python documentation from a zip, finds a name and shows its page', async () => {
  await openDocs()
  const python = docs().locator('.docs-source[data-source="python"]')
  await expect(python.getByRole('button', { name: 'Download' })).toBeVisible()
  await expect(docs()).toContainText('Download the Python documentation')

  const zip = path.join(base, 'python-3.12.7-docs-html.zip')
  await fs.writeFile(zip, pythonDocsZip('3.12.7'))
  await pickNextFile(zip)
  await python.getByRole('button', { name: 'From a zip file…' }).click()
  await expect(python).toContainText('Version 3.12.7', { timeout: 15000 })

  await search().fill('sqrt')
  const hit = docs().getByRole('option').first()
  await expect(hit).toContainText('math.sqrt')
  await search().press('Enter')
  const frame = page.frameLocator('.docs-frame')
  await expect(frame.locator('dt#math\\.sqrt')).toHaveText('math.sqrt(x)')
  await expect(frame.locator('h1')).toHaveText('math — Mathematical functions')

  // The set's own start page.
  await python.getByRole('button', { name: 'Open' }).click()
  await expect(frame.locator('h1')).toHaveText('Python documentation')

  await python.getByRole('button', { name: 'Remove' }).click()
  await expect(python.getByRole('button', { name: 'Download' })).toBeVisible()
  await expect(fs.stat(path.join(base, 'user-data', 'docs', 'python'))).rejects.toThrow()
})

test('opens the C++ and the C reference of cppreference each at its own start', async () => {
  await openDocs()
  const cpp = docs().locator('.docs-source[data-source="cpp"]')
  const zip = path.join(base, 'html-book-20250209.zip')
  await fs.writeFile(zip, cppreferenceZip())
  await pickNextFile(zip)
  await cpp.getByRole('button', { name: 'From a zip file…' }).click()
  await expect(cpp).toContainText('Version html-book-20250209 · English', { timeout: 15000 })
  // In English there is nothing to swap it for.
  await expect(cpp.getByRole('button', { name: 'Download in English' })).toHaveCount(0)

  const frame = page.frameLocator('.docs-frame')
  await cpp.getByRole('button', { name: 'Open C++' }).click()
  await expect(frame.locator('h1')).toHaveText('C++ reference')
  await cpp.getByRole('button', { name: 'Open C', exact: true }).click()
  await expect(frame.locator('h1')).toHaveText('C reference')

  await cpp.getByRole('button', { name: 'Remove' }).click()
  await expect(cpp.getByRole('button', { name: 'Download' })).toBeVisible()
})

test('opens both cached references from a Chinese Markdown guide without reinstalling', async () => {
  await app.close()
  const folder = path.join(base, 'user-data', 'docs', 'cpp')
  const files = path.join(folder, 'files', 'reference', 'en')
  await fs.mkdir(files, { recursive: true })
  await fs.writeFile(path.join(files, 'cpp.html'), '<h1>C++ reference</h1>')
  await fs.writeFile(path.join(files, 'c.html'), '<h1>C reference</h1>')
  const manifest = { id: 'cpp', version: '20250209', language: 'en', start: 'reference/en/c.html', size: 353079516, entries: 8444 }
  await fs.writeFile(path.join(folder, 'manifest.json'), JSON.stringify(manifest))
  await launch('zh-CN')
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await openDocs()

  const cpp = docs().locator('.docs-source[data-source="cpp"]')
  const openCpp = cpp.getByRole('button', { name: '打开 C++' })
  const openC = cpp.getByRole('button', { name: '打开 C', exact: true })
  await expect(openCpp).toBeInViewport()
  await expect(openC).toBeInViewport()
  expect((await openCpp.boundingBox())?.y).toBe((await openC.boundingBox())?.y)
  const frame = page.frameLocator('.docs-frame')
  await openCpp.click()
  await expect(frame.locator('h1')).toHaveText('C++ reference')
  await openC.click()
  await expect(frame.locator('h1')).toHaveText('C reference')
})

test('offers the Chinese version of a set in English when the interface is in Chinese', async () => {
  await app.close()
  await launch('zh-CN')
  await openDocs()
  const python = docs().locator('.docs-source[data-source="python"]')
  const zip = path.join(base, 'python-3.14.6-docs-html.zip')
  await fs.writeFile(zip, pythonDocsZip('3.14.6'))
  await pickNextFile(zip)
  await python.getByRole('button', { name: '从 zip 文件安装…' }).click()
  await expect(python).toContainText('版本 3.14.6 · 英文', { timeout: 15000 })
  await expect(python.getByRole('button', { name: '换成中文版' })).toBeVisible()
})

test('looks up a name in the installed Python packages', async () => {
  await openDocs()
  await search().fill('json.dumps')
  await docs().getByRole('button', { name: 'Look up json.dumps in installed Python packages' }).click()
  const card = docs().locator('.docs-package-card')
  await expect(card.locator('.docs-package-name')).toHaveText('json.dumps', { timeout: 20000 })
  await expect(card.locator('.function-card-signature')).toContainText('dumps(obj, *, skipkeys=False')
  await expect(card).toContainText('JSON formatted')

  await search().fill('json.no_such_thing')
  await search().press('Enter')
  await expect(docs()).toContainText('The Python of the settings has nothing called json.no_such_thing.', { timeout: 20000 })
})
