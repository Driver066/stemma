import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, page, useWorkspace } from './harness'
import { pythonDocsZip } from '../zipFiles'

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
