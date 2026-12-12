import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('note.md')
const content = () => panel().locator('.cm-content')

async function open(text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'note.md'), text)
  await treeItem('note.md').click()
  await expect(content()).toBeVisible()
}

/** Selects the last `count` characters before the end of the first line. */
async function selectEndOfFirstLine(count: number): Promise<void> {
  await panel().locator('.cm-line').first().click()
  await page.keyboard.press('End')
  for (let index = 0; index < count; index++) await page.keyboard.press('Shift+ArrowLeft')
}

test('colors text from the format bar, and shows it in its color', async () => {
  await open('one word\n')
  await selectEndOfFirstLine(4)
  await chooseFromNextMenu('Red')
  await panel().locator('.format-bar').getByRole('button', { name: 'Text Color' }).click()
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toBe('one <span style="color: var(--color-red)">word</span>\n')

  // Away from the tags, the word shows in the palette's red, and the tags hide.
  await page.keyboard.press(`${modifier}+End`)
  const colored = content().locator('span', { hasText: /^word$/ }).last()
  await expect(colored).toHaveCSS('color', 'rgb(208, 49, 45)')
  await expect(panel().locator('.cm-line').first()).toHaveText('one word')
})

test('centers a picture with a key, shows it centered and takes it away again', async () => {
  await open('Intro\n\nThe graph\n\nOutro\n')
  await panel().locator('.cm-line', { hasText: 'The graph' }).click()
  await page.keyboard.press(`${modifier}+Shift+C`)
  await expect
    .poll(() => readFile('note.md'), { timeout: 5000 })
    .toBe('Intro\n\n<div align="center">\n\nThe graph\n\n</div>\n\nOutro\n')

  const line = panel().locator('.cm-line', { hasText: 'The graph' })
  await expect(line).toHaveClass(/cm-centered/)
  await expect(line).toHaveCSS('text-align', 'center')
  // Away from the tags, each shows as a small label.
  await panel().locator('.cm-line', { hasText: 'Outro' }).click()
  await expect(panel().locator('.cm-center-label')).toHaveText(['Centered', 'End of centered'])

  await line.click()
  await page.keyboard.press(`${modifier}+Shift+C`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toBe('Intro\n\nThe graph\n\nOutro\n')
})

test('pasting a web address over selected text makes a link', async () => {
  await open('read the docs\n')
  await selectEndOfFirstLine(4)
  await app.evaluate(({ clipboard }) => clipboard.writeText('https://example.com/guide'))
  await page.keyboard.press(`${modifier}+v`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toBe('read the [docs](https://example.com/guide)\n')

  // With nothing selected, the address goes in as it is.
  await page.keyboard.press('End')
  await page.keyboard.type(' ')
  await page.keyboard.press(`${modifier}+v`)
  await expect
    .poll(() => readFile('note.md'), { timeout: 5000 })
    .toBe('read the [docs](https://example.com/guide) https://example.com/guide\n')
})

test('a table in a centered block shows in the middle', async () => {
  await open('<div align="center">\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n</div>\n\nAfter\n')
  await panel().locator('.cm-line', { hasText: 'After' }).click()
  const table = panel().locator('.cm-table-centered table')
  await expect(table).toBeVisible()
  const box = await table.boundingBox()
  const frame = await content().boundingBox()
  // Further from the left edge than from nothing: about the middle.
  expect(box!.x - frame!.x).toBeGreaterThan(100)
})
