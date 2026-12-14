import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { THEMES, themeCss } from './themes'

const ROOT = path.resolve(__dirname, '../..')
const OUT = process.env.THEME_SHOTS ?? path.join(os.tmpdir(), 'theme-shots')

const NOTE = [
  '## 7.2 刚体的转动',
  '',
  '**角动量**定义为 $\\vec L = \\vec r \\times \\vec p$，对定轴转动的刚体有 *角动量和角速度成正比*：$L = I\\omega$。',
  '',
  '> [!note] 转动惯量',
  '> 细杆绕一端转动：',
  '> $$I = \\int_0^L \\lambda x^2\\,dx = \\frac{1}{3}ML^2$$',
  '',
  '### 例题 3',
  '',
  '- 已知 $M = 2.0\\ \\mathrm{kg}$，==先求力矩== 再用 $\\tau = I\\alpha$',
  '- <span style="color: var(--color-red)">别忘了平行轴定理</span>：$I = I_{\\text{cm}} + Md^2$',
  '',
  '> [!warning] 注意',
  '> 燃烧反应 $\\ce{CH4 + 2O2 -> CO2 + 2H2O}$ 要先配平。',
  '',
  '```python',
  'import numpy as np',
  '',
  'def inertia(m, r):  # 质点系的转动惯量',
  '    return np.sum(m * r**2)',
  '```',
  '',
  '| 物体 | 转轴 | $I$ |',
  '| --- | --- | --- |',
  '| 实心球 | 过球心 | $\\frac{2}{5}MR^2$ |',
  '| 圆环 | 过中心 | $MR^2$ |',
  ''
].join('\n')

let app: ElectronApplication
let page: Page
let base: string

async function write(file: string, text: string): Promise<void> {
  const full = path.join(base, '课程', file)
  await fs.mkdir(path.dirname(full), { recursive: true })
  await fs.writeFile(full, text)
}

for (const theme of THEMES) {
  for (const look of ['light', 'dark'] as const) {
    if (!theme[look]) continue
    test(`${theme.id}-${look}`, async () => {
      base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-theme-'))
      await write('PHYSICS 2300/第 7 章 角动量.md', NOTE)
      await write('PHYSICS 2300/作业 13.md', '# 作业\n')
      await write('CHEM 1210/滴定.md', '# 滴定\n')
      await write('code/inertia.py', 'print(1)\n')
      await write('code/lab3.ipynb', '{"cells":[],"metadata":{},"nbformat":4,"nbformat_minor":5}')
      await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
      await fs.writeFile(
        path.join(base, 'user-data', 'settings.json'),
        JSON.stringify({ theme: look, language: 'zh-CN', formatBar: false, autoSave: true })
      )
      app = await electron.launch({
        args: ['.', '--force-device-scale-factor=1.25', '--no-sandbox'],
        cwd: ROOT,
        env: { ...process.env, STEMMA_WORKSPACE: path.join(base, '课程'), STEMMA_USER_DATA: path.join(base, 'user-data'), STEMMA_LOCALE: 'zh-CN' }
      })
      page = await app.firstWindow()
      await page.emulateMedia({ colorScheme: look })
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 920))
      await page.waitForSelector('.file-tree')
      await page.addStyleTag({ content: themeCss(theme, look) })
      for (const part of ['PHYSICS 2300', 'code', '第 7 章 角动量.md']) {
        await page.getByRole('treeitem', { name: part, exact: true }).click()
      }
      const editor = page.locator('.editor-panel').first()
      await expect(editor.locator('.katex').first()).toBeVisible({ timeout: 20_000 })
      // Cursor on the last (empty) line, so no source shows.
      await editor.locator('.cm-content').click()
      await page.keyboard.press('Control+End')
      await editor.locator('.cm-scroller').evaluate((el) => el.scrollTo(0, 0))
      await page.mouse.move(2, 2)
      await page.waitForTimeout(1200)
      await fs.mkdir(OUT, { recursive: true })
      await page.screenshot({ path: path.join(OUT, `${theme.id}-${look}.png`) })
      await app.close().catch(() => undefined)
      await fs.rm(base, { recursive: true, force: true })
    })
  }
}
