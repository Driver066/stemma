import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import {
  chooseFromNextMenu,
  editor,
  modifier,
  page,
  readFile,
  treeItem,
  useWorkspace,
  workspace
} from './harness'

useWorkspace()

const nameField = () => page.locator('.file-tree input')

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

/** Opens a note from the tree, which must show it. */
async function open(file: string): Promise<void> {
  await treeItem(path.basename(file)).click()
  await expect(editor(file).locator('.cm-content')).toBeVisible()
}

test('shows wiki links as links and follows them to notes and headings', async () => {
  await write('notes/Newton.md', '# Newton\n\nIntro\n\n## Third law\n\nEvery action...\n')
  await write('Index.md', 'See [[Newton#Third law|the third law]] and [[Missing note]].\n\nLast line\n')
  await treeItem('notes').click()
  await open('Index.md')
  const index = editor('Index.md')

  // Live preview: only the shown text, and a note that does not exist is dimmer.
  await index.locator('.cm-line').last().click()
  const link = index.locator('.cm-wikilink').first()
  await expect(link).toHaveText('the third law')
  await expect(index.locator('.cm-wikilink-missing')).toHaveCount(1)
  await expect(index.locator('.cm-wikilink-missing')).toHaveText('Missing note')

  await link.click()
  const newton = editor('notes/Newton.md')
  await expect(newton).toBeVisible()
  // The cursor is on the heading's line.
  await expect(page.locator('.status-bar')).toContainText('Ln 5, Col 1')

  // The link opened in the same tab; going back shows the index again.
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  await page.locator('.nav-back').click()
  await expect(index).toBeVisible()

  // Following a link to a note that does not exist creates it.
  await index.locator('.cm-line').last().click()
  await index.locator('.cm-wikilink-missing').click()
  await expect(editor('Missing note.md')).toBeVisible()
  expect(await readFile('Missing note.md')).toBe('')
})

test('follows a link with Cmd or Ctrl in source mode', async () => {
  await write('notes/Newton.md', '# Newton\n')
  await write('Index.md', 'See [[Newton]].\n')
  await open('Index.md')
  await chooseFromNextMenu('Plain Source')
  await page.locator('.mode-button').click()
  const link = editor('Index.md').locator('.cm-wikilink')
  await expect(link).toHaveText('[[Newton]]')
  // A plain click only places the cursor.
  await link.click()
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  await link.click({ modifiers: [modifier === 'Meta' ? 'Meta' : 'Control'] })
  await expect(editor('notes/Newton.md')).toBeVisible()
})

test('shows web links as links, also in a callout, and opens them in the browser', async () => {
  const server = http.createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Web page</title><p>Web</p>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  try {
    await write('www.example.md', 'A note\n')
    await write(
      'Index.md',
      `Plain [docs](${origin}/plain) and <${origin}/bare>.\n\n` +
        `[Search](${origin}/find?a=1&amp;b=\\*) and the note [www](www.example.md).\n\n` +
        `> [!example] Try it\n> 1. Links:\n>    - [In a callout](${origin}/callout)\n\n` +
        `> A quote with [a link](${origin}/quote).\n\n` +
        `| Web |\n| --- |\n| [Table link](${origin}/table) |\n\nLast line\n`
    )
    await open('Index.md')
    const index = editor('Index.md')
    await index.locator('.cm-line').last().click()

    const links = index.locator('.cm-weblink')
    await expect(links).toHaveText(['docs', `${origin}/bare`, 'Search', 'In a callout', 'a link'])
    // A destination without `https://` is still a file of the workspace.
    await expect(index.locator('.cm-filelink')).toHaveText('www')
    // Inside a quote or a callout, a link has the same color as anywhere else.
    const color = (text: string) =>
      links.filter({ hasText: text }).evaluate((element) => getComputedStyle(element).color)
    const plain = await color('docs')
    expect(await color('In a callout')).toBe(plain)
    expect(await color('a link')).toBe(plain)

    // A click opens the page in a tab of the browser.
    await links.filter({ hasText: 'In a callout' }).click()
    await expect(page.locator(`.browser-panel[data-url="${origin}/callout"]`)).toHaveCount(1)
    // Escapes and character references in the address are decoded, as Markdown does.
    await page.locator('.dv-tab', { hasText: 'Index.md' }).click()
    await index.locator('.cm-line').last().click()
    await links.filter({ hasText: 'Search' }).click()
    await expect(page.locator(`.browser-panel[data-url="${origin}/find?a=1&b=*"]`)).toHaveCount(1)
    await page.locator('.dv-tab', { hasText: 'Index.md' }).click()
    await index.locator('.cm-table-preview a').click()
    await expect(page.locator(`.browser-panel[data-url="${origin}/table"]`)).toHaveCount(1)
  } finally {
    // The browser tabs are still open until afterEach. A speculative
    // connection with no request can otherwise keep close() waiting.
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }
})

test('shows editable anchor labels and follows local and cross-note Markdown fragments', async () => {
  const note = [
    '# Grading guide', '[Try H8](#instructor-trial)', '[Go to setup](Guide.md#setup)',
    '', '<a id="instructor-trial"></a>', '', 'Use a fictional submission.', '',
    '<a name="next"></a>', 'Next exercise.', ''
  ].join('\n')
  await write('Guide.md', '# Guide\n\n<a name="setup"></a>\n\nConnect to the host.\n')
  await write('Index.md', note)
  await open('Index.md')
  const index = editor('Index.md')
  const labels = index.locator('.cm-block-label.cm-anchor-label')
  await expect(labels).toHaveText(['#instructor-trial', '#next'])
  await labels.first().click()
  await expect(index.locator('.cm-block-marker')).toHaveText('<a id="instructor-trial"></a>')
  await index.locator('.cm-line').last().click()
  await expect(labels).toHaveCount(2)
  const preview = page.locator('.link-preview')
  for (const [title, body] of [['Try H8', 'Use a fictional submission.'], ['Go to setup', 'Connect to the host.']]) {
    const link = index.locator('.cm-filelink', { hasText: title })
    await link.hover()
    await page.keyboard.down(modifier)
    await expect(preview).toContainText(body)
    await expect(preview).not.toContainText('Next exercise.')
    await page.keyboard.up(modifier)
    await page.keyboard.press('Escape')
    await expect(preview).toHaveCount(0)
    await link.click()
    await expect(page.locator('.status-bar')).toContainText(title === 'Try H8' ? 'Ln 7, Col 1' : 'Ln 5, Col 1')
  }
  await expect(editor('Guide.md')).toBeVisible()
  expect(await readFile('Index.md')).toBe(note)
})

test('completes note names, headings and anchors inside two brackets', async () => {
  await write('notes/Newton laws.md', '# Laws\n\n## Second law\n<a id="inertia"></a>\n')
  await write('notes/Energy.md', '# Energy\n')
  await write('Index.md', '')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-content').click()

  await page.keyboard.type('See [[new')
  const list = index.locator('.cm-tooltip-autocomplete')
  await expect(list.getByRole('option').first()).toContainText('Newton laws')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.keyboard.type(' and [[Newton laws#sec')
  await expect(list.getByRole('option').first()).toContainText('Second law')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.keyboard.type(' and [[Newton laws#ine')
  await expect(list.getByRole('option').first()).toContainText('inertia')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await expect(index).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('Index.md')).toBe('See [[Newton laws]] and [[Newton laws#Second law]] and [[Newton laws#inertia]]')
})

test('completes block ids in this note and another note', async () => {
  await write('Newton.md', 'Third law\n\n^third-law\n\nOther ^first\n')
  await write('Index.md', '')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-content').click()
  await page.keyboard.type('Paragraph ^Local-1\n\nDuplicate ^local-1\n\nSee [[#^')
  const options = index.locator('.cm-tooltip-autocomplete').getByRole('option')
  await expect(options).toHaveCount(1)
  await expect(options.first()).toContainText('^Local-1')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.keyboard.type(' and [[Newton#^LAW')
  await expect(options).toHaveCount(1)
  await expect(options.first()).toContainText('^third-law')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await expect(index).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('Index.md')).toContain('See [[#^Local-1]] and [[Newton#^third-law]]')
})

test('updates links when a note is renamed or moved', async () => {
  await write('notes/Newton.md', '# Newton\n')
  await write('notes/Other.md', 'Back to [[Index]] and [n](../Index.md)\n')
  await write('Index.md', 'See [[Newton#Laws|laws]] and [n](notes/Newton.md).\n')
  await treeItem('notes').click()
  await open('Index.md')

  await chooseFromNextMenu('Rename')
  await treeItem('Newton.md').click({ button: 'right' })
  await nameField().fill('Isaac Newton.md')
  await nameField().press('Enter')

  // The open note changes in its editor and is saved from there.
  await expect(editor('Index.md').locator('.cm-content')).toContainText('laws')
  await expect
    .poll(() => readFile('Index.md'))
    .toBe('See [[Isaac Newton#Laws|laws]] and [n](notes/Isaac%20Newton.md).\n')
  await expect(page.locator('.app-toast')).toContainText('Links updated in notes: 1')

  // Moving a note changes its own relative links.
  await chooseFromNextMenu('Rename')
  await treeItem('Other.md').click({ button: 'right' })
  await nameField().fill('Other note.md')
  await nameField().press('Enter')
  await expect.poll(() => readFile('notes/Other note.md')).toBe('Back to [[Index]] and [n](../Index.md)\n')
  // A closed note is written directly.
  await chooseFromNextMenu('Rename')
  await treeItem('Index.md').click({ button: 'right' })
  await nameField().fill('Home.md')
  await nameField().press('Enter')
  await expect.poll(() => readFile('notes/Other note.md')).toBe('Back to [[Home]] and [n](../Home.md)\n')
})
