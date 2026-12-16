import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('blocks.md')
const handle = () => panel().locator('.cm-block-handle-shown')

async function open(text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'blocks.md'), text)
  await treeItem('blocks.md').click()
  await expect(panel().locator('.cm-content')).toBeVisible()
}

/** Drags the handle of the block holding `text` to just above the line holding `onto`, or below it. */
async function drag(text: string, onto: string, below = false, sideways = false): Promise<void> {
  const line = (shown: string) => panel().locator('.cm-line', { hasText: new RegExp(`^[\\W\\d]*${shown}$`) }).first()
  await page.evaluate(async () => { await document.fonts.ready })
  const source = line(text)
  const box = (await source.boundingBox())!
  await page.mouse.move(box.x + 60, box.y + box.height / 2)
  await expect(handle()).toBeVisible()
  const grip = (await handle().boundingBox())!
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await page.mouse.down()
  const target = (await line(onto).boundingBox())!
  const y = below ? target.y + target.height + 1 : target.y + 2
  // The sublist end and the next top-level item share a drop height.
  // Aim inside the actual nested bullet, whose offset depends on the font.
  const bullet = sideways ? await line(onto).locator('.cm-list-bullet').boundingBox() : null
  const x = bullet ? bullet.x + bullet.width / 2 : grip.x + 10
  await page.mouse.move(x, (grip.y + y) / 2, { steps: 4 })
  await page.mouse.move(x, y, { steps: 4 })
  const indicator = panel().locator('.cm-block-drop-shown')
  await expect(indicator).toBeVisible()
  if (sideways) {
    // A prior mousemove can already have shown the line at another boundary.
    await expect.poll(async () => {
      const drop = await indicator.boundingBox()
      return drop ? Math.abs(drop.y + drop.height / 2 - y) : Infinity
    }).toBeLessThan(4)
  }
  await page.mouse.up()
}

test('drags a paragraph to another place, and an item within its list', async () => {
  await open('# Title\n\nFirst paragraph.\n\nSecond paragraph.\n\n1. one\n2. two\n3. three\n\nEnd\n')
  await panel().getByText('End', { exact: true }).click()

  await drag('Second paragraph.', 'First paragraph.')
  await expect.poll(() => readFile('blocks.md')).toBe('# Title\n\nSecond paragraph.\n\nFirst paragraph.\n\n1. one\n2. two\n3. three\n\nEnd\n')

  // Numbered lists are numbered again.
  await drag('three', 'one')
  await expect.poll(() => readFile('blocks.md')).toBe('# Title\n\nSecond paragraph.\n\nFirst paragraph.\n\n1. three\n2. one\n3. two\n\nEnd\n')

  // One undo puts it back.
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
  await expect.poll(() => readFile('blocks.md')).toContain('1. one\n2. two\n3. three')
})

test('moves an item into a sublist at its depth, and a block to the end', async () => {
  await open('- a\n- b\n  - b1\n- c\n\nText.\n\nLast line\n')
  await panel().getByText('Last line').click()

  await drag('c', 'b1', true, true)
  await expect.poll(() => readFile('blocks.md')).toBe('- a\n- b\n  - b1\n  - c\n\nText.\n\nLast line\n')

  await drag('Text.', 'Last line', true)
  await expect.poll(() => readFile('blocks.md')).toBe('- a\n- b\n  - b1\n  - c\n\nLast line\n\nText.\n')
})
