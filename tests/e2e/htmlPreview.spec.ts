import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const png = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

test('previews the current HTML and local stylesheet without saving either file', async () => {
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await fs.writeFile(path.join(workspace, 'logo.png'), Buffer.from(png, 'base64'))
  await fs.writeFile(path.join(workspace, 'theme.css'), 'h1 { color: red }')
  await fs.writeFile(path.join(workspace, 'notes', 'lesson.html'), '<h1>On disk</h1>')
  await treeItem('theme.css').click()
  await editor('theme.css').locator('.cm-content').click()
  await page.keyboard.press(modifier + '+a')
  await page.keyboard.insertText('h1 { color: rgb(6, 40, 90) }')
  await treeItem('notes').click()
  await treeItem('lesson.html').click()
  const tab = editor('notes/lesson.html')
  await tab.locator('.cm-content').click()
  await page.keyboard.press(modifier + '+a')
  await page.keyboard.insertText([
    '<!doctype html><html class="report" dir="rtl" lang="ar"><head><link rel="stylesheet" href="../theme.css?v=1">',
    '<style>html.report:lang(ar) h1 { font-size: 26px }</style></head>',
    '<body><h1 style="letter-spacing: 3px">Local lesson</h1><img src="../logo.png"></body></html>'
  ].join(''))
  await tab.locator('.text-view-preview').click()
  const frame = tab.frameLocator('.html-preview')
  await expect(frame.locator('h1')).toBeVisible()
  await expect(frame.locator('h1')).toHaveText('Local lesson')
  await expect(frame.locator('h1')).toHaveCSS('color', 'rgb(6, 40, 90)')
  await expect(frame.locator('h1')).toHaveCSS('direction', 'rtl')
  await expect(frame.locator('h1')).toHaveCSS('font-size', '26px')
  await expect(frame.locator('h1')).toHaveCSS('letter-spacing', '3px')
  await expect(frame.locator('img')).toHaveJSProperty('naturalWidth', 40)
  await tab.locator('.text-view-source').click()
  await expect(tab.locator('.cm-content')).toContainText('Local lesson')
  expect(await readFile('theme.css')).toBe('h1 { color: red }')
  expect(await readFile('notes/lesson.html')).toBe('<h1>On disk</h1>')
})

test('keeps HTM scripts, navigation, forms and remote resources out of the preview', async () => {
  const requests: string[] = []
  await page.route('https://example.invalid/**', async (route) => {
    requests.push(route.request().url())
    await route.abort()
  })
  await fs.writeFile(path.join(workspace, 'style.css'), [
    '@import "https://example.invalid/import";',
    '/* </style><meta http-equiv="refresh" content="0;url=https://example.invalid/css"> */',
    'body { background-image: url(https://example.invalid/background); color: rgb(1, 2, 3) }'
  ].join('\n'))
  await fs.writeFile(path.join(workspace, 'page.htm'), [
    '<meta http-equiv="refresh" content="0;url=https://example.invalid/redirect">',
    '<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="https://example.invalid/remote">',
    '<h1>Still here</h1><script>document.body.innerText="changed"</script>',
    '<iframe src="https://example.invalid/frame"></iframe><form><input></form>',
    '<img src="https://example.invalid/pic" onerror="document.body.innerText=1">',
    '<a href="https://example.invalid/next" target="_blank">Next</a>'
  ].join('\n'))
  await treeItem('page.htm').click()
  const tab = editor('page.htm')
  await tab.locator('.text-view-preview').click()
  await expect(tab.locator('.html-preview')).toHaveAttribute('sandbox', '')
  const frame = tab.frameLocator('.html-preview')
  await expect(frame.locator('h1')).toHaveText('Still here')
  await expect(frame.locator('h1')).toBeVisible()
  await expect(frame.locator('body')).toHaveCSS('color', 'rgb(1, 2, 3)')
  await expect(frame.locator('iframe, meta[http-equiv="refresh"], script, form, input, [href], [src], [onerror]')).toHaveCount(0)
  await frame.locator('a').click()
  await expect(frame.locator('h1')).toHaveText('Still here')
  expect(requests).toEqual([])
})
