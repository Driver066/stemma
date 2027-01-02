import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const file = 'study.md'
const panel = () => editor(file)
const tool = (id: string) => page.locator(`.tape-tool[data-tool="${id}"]`)
const tapes = () => panel().locator('.cm-study-tape')

async function open(text: string) {
  await fs.writeFile(path.join(workspace, file), text)
  await treeItem(file).click()
  await expect(panel().locator('.cm-content')).toBeVisible()
}

/** Locate a rendered word even when the text is split across styling spans. */
async function word(text: string) {
  return panel().locator('.cm-content').evaluate((content, value) => {
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent?.indexOf(value) ?? -1
      if (at < 0) continue
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + value.length)
      const rect = range.getBoundingClientRect()
      return { left: rect.left + 1, right: rect.right - 1, y: rect.top + rect.height / 2 }
    }
    throw new Error('Missing ' + value)
  }, text)
}

async function swipe(first: string, last = first) {
  const start = await word(first), end = await word(last)
  await page.mouse.move(start.left, start.y)
  await page.mouse.down()
  await page.mouse.move(end.right, end.y)
  await page.mouse.up()
}

test('drag, reveal, cover and sweep two tapes in a single undo step', async () => {
  const original = 'May I borrow a pen or lend a book?\n'
  const covered = 'May I %%tape%%borrow%%/tape%% a pen or %%tape%%lend%%/tape%% a book?\n'
  await open(original)
  await tool('tape').click()
  await swipe('borrow')
  await expect(tapes()).toHaveText(['borrow'])
  await swipe('lend')
  await expect(tapes()).toHaveText(['borrow', 'lend'])
  await page.keyboard.press('Escape')
  await expect(tool('tape')).toHaveAttribute('aria-pressed', 'false')
  await tapes().first().click()
  await expect(tapes().first()).toHaveClass(/cm-tape-open/)
  await expect(tapes().last()).toHaveClass(/cm-tape-closed/)
  await tool('visibility').click()
  await expect(panel().locator('.cm-tape-open')).toHaveCount(2)
  await tool('visibility').click()
  await expect(panel().locator('.cm-tape-closed')).toHaveCount(2)
  await expect.poll(() => readFile(file)).toBe(covered)

  await tool('visibility').click()
  await page.locator('.dv-tab', { hasText: file }).locator('.editor-tab-close').click()
  await expect(panel()).toHaveCount(0)
  await treeItem(file).click()
  await expect(panel().locator('.cm-tape-closed')).toHaveCount(2)
  await tool('tape').click()
  await tool('erase').click()
  await swipe('borrow', 'lend')
  await expect(tapes()).toHaveCount(0)
  await expect.poll(() => readFile(file)).toBe(original)
  await page.keyboard.press(`${modifier}+z`)
  await expect(tapes()).toHaveCount(2)
  await expect.poll(() => readFile(file)).toBe(covered)
})

test('reading has temporary reveals but no editing tools, and source retains markers', async () => {
  const source = 'Answer: %%tape%%Newton%%/tape%%\n'
  await open(source)
  await tool('tape').click()
  await chooseFromNextMenu('Reading View')
  await page.locator('.mode-button').click()
  await expect(tool('tape')).toHaveCount(0)
  await expect(tool('format')).toHaveCount(0)
  await expect(tool('erase')).toHaveCount(0)
  await tapes().first().click()
  await expect(panel().locator('.cm-tape-open')).toHaveCount(1)
  await tapes().first().click()
  await expect(panel().locator('.cm-tape-closed')).toHaveCount(1)
  await chooseFromNextMenu('Plain Source')
  await page.locator('.mode-button').click()
  await expect(tool('visibility')).toHaveCount(0)
  await expect(panel().locator('.cm-line').first()).toHaveText(source.trim())
  await expect(tool('tape')).toHaveAttribute('aria-pressed', 'false')
  expect(await readFile(file)).toBe(source)
})

test('a backwards drag and explicit cover keep the caret outside the answer', async () => {
  await open('Fill in answer here.\n')
  await tool('tape').click()
  const box = await word('answer')
  await page.mouse.move(box.right, box.y)
  await page.mouse.down()
  await page.mouse.move(box.left, box.y)
  await page.mouse.up()
  await page.keyboard.press('Escape')
  await expect(tapes().first()).toHaveClass(/cm-tape-closed/)
  await page.keyboard.press('ArrowRight')
  await expect(tapes().first()).toHaveClass(/cm-tape-open/)
  await tool('visibility').click()
  await tool('visibility').click()
  await expect(tapes().first()).toHaveClass(/cm-tape-closed/)
  await page.keyboard.press('ArrowRight')
  await expect(tapes().first()).toHaveClass(/cm-tape-open/)
  await tapes().first().click()
  await expect(tapes().first()).toHaveClass(/cm-tape-closed/)
  await expect.poll(() => readFile(file)).toBe('Fill in %%tape%%answer%%/tape%% here.\n')
})

test('the formatting eraser keeps the tape and the answer, and Esc cancels a stroke', async () => {
  const source = 'A **bold** and ==bright== %%tape%%answer%%/tape%%.\n'
  await open(source)
  await expect(page.locator('[data-tool="tape"] + [data-tool="visibility"] + [data-tool="format"] + .mode-divider + .mode-button')).toBeVisible()
  await tool('format').click()
  await expect(tool('erase')).toHaveCount(0)
  const start = await word('bold')
  await page.mouse.move(start.left, start.y)
  await page.mouse.down()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(tool('format')).toHaveAttribute('aria-pressed', 'false')
  await expect(panel().locator('.cm-line').first()).toContainText('bold')
  await tool('tape').click()
  await tool('format').click()
  await swipe('bold', 'answer')
  await expect.poll(() => readFile(file)).toBe('A bold and bright %%tape%%answer%%/tape%%.\n')
  await page.keyboard.press(`${modifier}+z`)
  await expect.poll(() => readFile(file)).toBe(source)
})

test('tape follows the palette and the light or dark appearance without changing the note', async () => {
  const source = '%%tape%%answer%%/tape%%\n'
  await open(source)
  const paint = () => tapes().first().evaluate((element) => getComputedStyle(element).backgroundImage)
  const initial = await paint()
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'glacier' }))
  await expect.poll(paint).not.toBe(initial)
  const light = await paint()
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await expect.poll(paint).not.toBe(light)
  await expect(tapes().first()).toHaveCSS('color', 'rgba(0, 0, 0, 0)')
  expect(await readFile(file)).toBe(source)
})

test('a sweep removes only label styles, spans lines, and reaches individual table cells', async () => {
  const original = 'Intro\n\n[**paper**](papers/__draft__.pdf) and ==two\nlines==\n\n| A | B |\n| --- | --- |\n| **one** | ==other== |\n'
  await open(original)
  await expect(panel().locator('.cm-table-preview')).toBeVisible()
  await tool('format').click()
  await swipe('paper')
  const plainLink = original.replace('**paper**', 'paper')
  await expect.poll(() => readFile(file)).toBe(plainLink)
  await swipe('lines')
  const plainHighlight = plainLink.replace('==two\nlines==', 'two\nlines')
  await expect.poll(() => readFile(file)).toBe(plainHighlight)
  await swipe('one')
  await expect.poll(() => readFile(file)).toBe(plainHighlight.replace('**one**', 'one'))
  await page.keyboard.press('Escape')
  await expect(panel().locator('.cm-table-preview')).toBeVisible()
  await page.keyboard.press(modifier + '+z')
  await expect.poll(() => readFile(file)).toBe(plainHighlight)
})
