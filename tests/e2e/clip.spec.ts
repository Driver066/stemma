import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { app, page, readFile, useWorkspace, workspace } from './harness'

/**
 * Clipping a page of the built-in browser into a note: its main text as
 * Markdown, its math as `$…$` from KaTeX, MathJax 2 and MathJax 3, its
 * pictures saved beside it, and only what is selected when something is.
 */

let server: http.Server
let origin: string

// As in browser.spec.ts, allow for the first webview to start on Windows CI.
// Keep the usual timeouts for selection, clipping and checking the files.
if (process.platform === 'win32') test.setTimeout(120_000)
const startupTimeout = process.platform === 'win32' ? 45_000 : 5_000

/** A small PNG: one red pixel. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')

const FILLER =
  'Conservation of energy says that the total energy of an isolated system stays the same over time. ' +
  'Energy can be neither created nor destroyed, only changed from one form to another, which is why it is so useful in mechanics problems. '

const ARTICLE = `<!doctype html><html><head><base href="/assets/"><title>Energy and mass | Physics notes</title>
<meta name="author" content="Ada Lovelace"><meta property="article:published_time" content="2024-03-05T10:00:00Z"></head>
<body>
<nav><a href="/">Home</a> <a href="/about">About</a> <a href="/contact">Contact</a></nav>
<article>
<h1>Energy and mass</h1>
<p id="first">${FILLER}Einstein showed that <span class="katex"><span class="katex-mathml"><math><semantics><mrow></mrow><annotation encoding="application/x-tex">E = mc^2</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">E=mc2</span></span> for a body at rest, and a price of $5 is not math.</p>
<div class="katex-display"><span class="katex"><span class="katex-mathml"><math display="block"><semantics><mrow></mrow><annotation encoding="application/x-tex">\\int_0^1 x^2 \\, dx = \\frac{1}{3}</annotation></semantics></math></span><span class="katex-html">∫ x2 dx = 1/3</span></span></div>
<p id="second">${FILLER}The kinetic energy is <span class="MathJax_Preview">K</span><span class="MathJax" id="MathJax-Element-1-Frame">K=½mv²</span><script type="math/tex" id="MathJax-Element-1">K = \\tfrac{1}{2} m v^2</script> in MathJax 2, and <mjx-container id="mj3">p = mv</mjx-container> in MathJax 3.</p>
<h2>A table and some code</h2>
<table><tr><th>Quantity</th><th>Unit</th></tr><tr><td>Energy</td><td>J</td></tr><tr><td>Mass</td><td>kg</td></tr></table>
<pre><code class="language-python">print(6.67e-11)
</code></pre>
<p><img src="dot.png" alt="A red dot"> ${FILLER}</p>
<p>${FILLER}${FILLER}</p>
</article>
<footer>Copyright</footer>
<script>window.MathJax = { startup: { document: { math: [{ typesetRoot: document.getElementById('mj3'), math: 'p = mv', display: false, inputJax: { name: 'TeX' } }] } } }</script>
</body></html>`

test.beforeAll(async () => {
  server = http.createServer((request, response) => {
    if (request.url === '/assets/dot.png') {
      response.writeHead(200, { 'Content-Type': 'image/png' }).end(PNG)
      return
    }
    if (request.url === '/article') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(ARTICLE)
      return
    }
    response.writeHead(404).end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
})

useWorkspace()

async function openArticle(): Promise<void> {
  // Keep clipping independent of the public home page and filter list downloads.
  await page.evaluate((browserHomePage) => window.stemma.settings.update({ browserHomePage, browserAdBlock: false }), `${origin}/article`)
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'new-browser-tab')
  })
  await expect(page.locator('.browser-panel')).toHaveAttribute('data-url', `${origin}/article`)
  await expect(page.locator('.browser-panel')).not.toHaveAttribute('data-loading', 'true', { timeout: startupTimeout })
}

function inArticle<T>(script: string): Promise<T> {
  return app.evaluate(
    async ({ webContents }, { origin, script }) => {
      const contents = webContents.getAllWebContents().find((candidate) => candidate.getType() === 'webview' && candidate.getURL().startsWith(origin))
      if (!contents) throw new Error('No page')
      return contents.executeJavaScript(script, true) as Promise<T>
    },
    { origin, script }
  )
}

async function clippedFiles(): Promise<string[]> {
  return fs.readdir(path.join(workspace, 'Clippings')).catch(() => [])
}

test('clips the main text of a page into a note, with its math, table, code and pictures', async () => {
  await openArticle()
  await expect.poll(() => inArticle('document.readyState')).toBe('complete')
  await page.locator('.browser-panel').getByRole('button', { name: 'Clip to a note' }).click()
  await expect.poll(clippedFiles).toContain('Energy and mass - Physics notes.md')
  const note = (await readFile('Clippings/Energy and mass - Physics notes.md'))!

  // Where it came from, as Obsidian Web Clipper writes it.
  expect(note).toMatch(/^---\ntitle: Energy and mass \| Physics notes\nsource: http:\/\/127\.0\.0\.1:\d+\/article\nauthor: Ada Lovelace\npublished: 2024-03-05\ncreated: \d{4}-\d\d-\d\d\n/)
  expect(note).toContain('tags:\n  - clippings\n---\n')
  // The main text without the page's navigation and footer.
  expect(note).not.toContain('Contact')
  expect(note).not.toContain('Copyright')
  // Math from KaTeX, MathJax 2 and MathJax 3; a dollar of the text escaped.
  expect(note).toContain('Einstein showed that $E = mc^2$ for a body at rest, and a price of \\$5 is not math.')
  expect(note).toContain('\n$$\n\\int_0^1 x^2 \\, dx = \\frac{1}{3}\n$$\n')
  expect(note).toContain('The kinetic energy is $K = \\tfrac{1}{2} m v^2$ in MathJax 2, and $p = mv$ in MathJax 3.')
  expect(note).not.toContain('K=½mv²')
  // A table, code with its language, and the picture saved with the note.
  expect(note).toContain('| Quantity | Unit |\n| --- | --- |\n| Energy | J |')
  expect(note).toContain('```python\nprint(6.67e-11)\n```')
  expect(note).toMatch(/!\[\[dot\.png\]\]/)
  const saved = await fs.readFile(path.join(workspace, 'dot.png'))
  expect(saved.equals(PNG)).toBe(true)

  // The note opens.
  await expect(page.locator('.editor-panel[data-path="Clippings/Energy and mass - Physics notes.md"]')).toBeVisible()
  // The page is as it was: the marks put on its math are taken off.
  expect(await inArticle('document.querySelectorAll("[data-stemma-math], [data-stemma-drop]").length')).toBe(0)
})

test('clips only what is selected, and leaves pictures on the web when told to', async () => {
  await page.evaluate(() => window.stemma.settings.update({ browserClipFolder: 'Reading', browserClipImages: false }))
  await openArticle()
  await expect.poll(() => inArticle('document.readyState')).toBe('complete')
  await inArticle(`(() => {
    const range = document.createRange()
    range.setStartBefore(document.getElementById('second'))
    range.setEndAfter(document.querySelector('img').parentElement)
    getSelection().removeAllRanges()
    getSelection().addRange(range)
  })()`)
  await page.locator('.browser-panel').getByRole('button', { name: 'Clip to a note' }).click()
  await expect.poll(() => fs.readdir(path.join(workspace, 'Reading')).catch(() => [])).toContain('Energy and mass - Physics notes.md')
  const files = await fs.readdir(path.join(workspace, 'Reading'))
  const note = (await readFile(`Reading/${files[0]}`))!
  expect(note).toContain('$K = \\tfrac{1}{2} m v^2$')
  expect(note).toContain('| Quantity | Unit |')
  expect(note).not.toContain('Einstein')
  expect(note).toContain(`![A red dot](${origin}/assets/dot.png)`)
  await expect(fs.access(path.join(workspace, 'dot.png'))).rejects.toThrow()
})
