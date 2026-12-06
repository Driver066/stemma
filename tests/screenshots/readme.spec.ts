import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createTranslator } from '../../src/shared/i18n'
import type { Locale } from '../../src/shared/i18n'

/**
 * Takes the pictures in the README, in English and in Chinese, into
 * docs/images/<locale>. Each picture starts the app afresh on a sample folder
 * of coursework. Run with `npm run screenshots` after `npm run build`.
 */

const ROOT = path.resolve(__dirname, '../..')
const SCALE = 1.5
const WIDTH = 1440
const HEIGHT = 900
const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'

/** A Python with SymPy, ipykernel and Matplotlib, if there is one. */
function python(): string {
  for (const command of ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim()
    } catch {
      // Not this one.
    }
  }
  return 'python3'
}

const PYTHON = python()

interface Sample {
  homework: string
  homeworkFile: string
  lecture: string
  lectureFile: string
  physics: string
  calculus: string
  calculusFile: string
  calculusNote: string
  snippetsNote: string
  snippetsFile: string
  plotNote: string
  plotFile: string
  chemistryNote: string
  chemistryFile: string
  structuresFile: string
  structuresNote: string
  mechanismFile: string
  mechanismNote: string
  calculationsFile: string
  calculationsNote: string
  code: string
  notebook: (picture: string) => string
}

const PROJECTILE_PY = (doc: { range: string[]; flight: string[]; run: string }) =>
  [
    'import math',
    '',
    'G = 9.8',
    '',
    '',
    'def flight_time(v0: float, theta: float, g: float = G) -> float:',
    ...doc.flight,
    '    return 2 * v0 * math.sin(theta) / g',
    '',
    '',
    'def projectile_range(v0: float, theta: float, g: float = G) -> float:',
    ...doc.range,
    '    return v0 ** 2 * math.sin(2 * theta) / g',
    '',
    '',
    'if __name__ == "__main__":',
    '    for degrees in (15, 30, 45, 60, 75):',
    '        theta = math.radians(degrees)',
    `        print(f"${doc.run}")`,
    ''
  ].join('\n')

const SAMPLES: Record<Locale, Sample> = {
  en: {
    physics: 'Physics 1',
    homeworkFile: 'HW 5 - Projectile motion.md',
    homework: [
            '> [!given]',
      '> A ball leaves level ground at speed $v_0$ and angle $\\theta$ above the horizontal. Ignore air resistance.',
      '',
      '## Problem 1: range',
      '',
      'The ball lands when $y = v_0 \\sin\\theta\\, t - \\frac{1}{2} g t^2 = 0$:',
      '',
      '$$',
      't_f = \\frac{2 v_0 \\sin\\theta}{g}',
      '$$',
      '',
      '$$',
      'R = v_0 \\cos\\theta\\, t_f = \\frac{2 v_0^2 \\sin\\theta \\cos\\theta}{g} = \\frac{v_0^2 \\sin\\theta}{g}',
      '$$',
      '',
      '> [!tip] The range is greatest at $\\theta = 45^\\circ$.',
      '',
      '## Problem 2: the path',
      '',
      '```plot',
      'y = x\\tan\\theta - \\frac{g x^2}{2 v_0^2 \\cos^2\\theta}',
      'v_0 = 20',
      'g = 9.8',
      '\\theta = 0.8, \\quad 0 \\le \\theta \\le 1.5',
      'x \\in [0, 45]',
      'y \\in [0, 25]',
      '```',
      ''
    ].join('\n'),
    lectureFile: 'Lecture 7 - Energy.md',
    lecture: '# Energy\n\n> [!formula] Work–energy theorem\n> $$W = \\Delta K$$\n',
    calculus: 'Calculus 3',
    calculusFile: 'HW 2.md',
    calculusNote: '# Double integrals\n\n$$\\iint_R x y \\, dA$$\n',
    snippetsFile: 'Scratch.md',
    snippetsNote: 'Kinetic energy: ',
    chemistryFile: 'Chem 1210 - HW 4.md',
    chemistryNote: [
      '## 1. Balance the equations',
      '',
      'Propane burns in air: $\\ce{C3H8 + O2 -> CO2 + H2O}$',
      '',
      'Permanganate oxidizes iron(II):',
      '',
      '$$',
      '\\ce{MnO4- + 5Fe^2+ + 8H+ -> Mn^2+ + 5Fe^3+ + 4H2O}',
      '$$',
      '',
      '## 2. Moles of water',
      '',
      '$$',
      'n = \\frac{m}{M(\\ce{H2O})} = \\frac{\\pu{9.0 g}}{\\pu{18.015 g/mol}} = \\pu{0.50 mol}',
      '$$',
      '',
      'The Haber process: $\\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$, $\\Delta H = \\pu{-92 kJ/mol}$',
      ''
    ].join('\n'),
    structuresFile: 'Aspirin.md',
    structuresNote: [
      '## Synthesis',
      '',
      'Salicylic acid is acetylated by acetic anhydride:',
      '',
      '```smiles',
      'OC(=O)C1=CC=CC=C1O.CC(=O)OC(C)=O>>CC(=O)OC1=CC=CC=C1C(=O)O.CC(=O)O',
      '```',
      '',
      '## The product',
      '',
      '![[aspirin.mol]]',
      '',
      '```smiles',
      'CC(=O)OC1=CC=CC=C1C(=O)O aspirin',
      'OC(=O)C1=CC=CC=C1O salicylic acid',
      '```',
      ''
    ].join('\n'),
    mechanismFile: 'SN2.md',
    mechanismNote: [
      '## Mechanism',
      '',
      'Hydroxide attacks the carbon from the back as bromide leaves, in one step:',
      '',
      '![[SN2.ket|420]]',
      '',
      '- The carbon is inverted, like an umbrella in the wind.',
      '- Rate $= k[\\ce{CH3Br}][\\ce{OH-}]$',
      ''
    ].join('\n'),
    calculationsFile: 'Lab 6 - Esterification.md',
    calculationsNote: [
      '---',
      'sigfigs: true',
      '---',
      '',
      '## Reagents',
      '',
      '```reagents',
      'benzoic acid | C7H6O2 | 1.22 g | 1 equiv',
      'methanol | CH3OH | 10 equiv | d 0.792',
      'sulfuric acid | H2SO4 | 0.10 mL | d 1.84 | cat.',
      'product: methyl benzoate | C8H8O2 | 1.05 g',
      '```',
      '',
      '## Prelab: acetic acid',
      '',
      '```ice',
      'CH3COOH(aq) <=> H+(aq) + CH3COO-(aq)',
      'I: 0.10, 0, 0',
      'Ka = 1.8e-5',
      '```',
      ''
    ].join('\n'),
    plotFile: 'Damping.md',
    plotNote: [
      '## A damped spring',
      '',
      'Drag $\\gamma$ to see the motion die away faster.',
      '',
      '```plot',
      'x(t) = A e^{-\\gamma t}\\cos(\\omega t)',
      'e(t) = A e^{-\\gamma t}',
      'A = 1',
      '\\gamma = 0.3, \\quad 0 \\le \\gamma \\le 2',
      '\\omega = 4',
      't \\in [0, 10]',
      '```',
      '',
      ''
    ].join('\n'),
    code: PROJECTILE_PY({
      flight: [
        '    r"""Time a projectile spends in the air over level ground.',
        '',
        '    $t_f = \\frac{2 v_0 \\sin\\theta}{g}$',
        '',
        '    Args:',
        '        v0: launch speed in m/s',
        '        theta: launch angle in radians',
        '        g: gravitational acceleration in m/s²',
        '',
        '    Returns:',
        '        The time of flight in seconds.',
        '    """'
      ],
      range: [
        '    r"""How far a projectile goes over level ground.',
        '',
        '    $R = \\frac{v_0^2 \\sin 2\\theta}{g}$',
        '',
        '    Args:',
        '        v0: launch speed in m/s',
        '        theta: launch angle in radians',
        '        g: gravitational acceleration in m/s²',
        '',
        '    Returns:',
        '        The range in metres.',
        '',
        '    >>> round(projectile_range(20, math.pi / 4), 1)',
        '    40.8',
        '    """'
      ],
      run: '{degrees:>2}°: R = {projectile_range(20, theta):4.1f} m, t = {flight_time(20, theta):.2f} s'
    }),
    notebook: (picture) =>
      notebook(
        [
          '# Lab 3: launch angles',
          '',
          'Paths of a ball thrown at $v_0 = 20\\,\\mathrm{m/s}$ at three angles.'
        ],
        picture,
        'Paths for 30°, 45° and 60°'
      )
  },
  'zh-CN': {
    physics: '大学物理 1',
    homeworkFile: '作业 5 - 抛体运动.md',
    homework: [
            '> [!given]',
      '> 小球以速率 $v_0$、仰角 $\\theta$ 从水平地面抛出，不计空气阻力。',
      '',
      '## 第 1 题：射程',
      '',
      '落地时 $y = v_0 \\sin\\theta\\, t - \\frac{1}{2} g t^2 = 0$，得',
      '',
      '$$',
      't_f = \\frac{2 v_0 \\sin\\theta}{g}',
      '$$',
      '',
      '$$',
      'R = v_0 \\cos\\theta\\, t_f = \\frac{2 v_0^2 \\sin\\theta \\cos\\theta}{g} = \\frac{v_0^2 \\sin\\theta}{g}',
      '$$',
      '',
      '> [!tip] 仰角 $\\theta = 45^\\circ$ 时射程最大。',
      '',
      '## 第 2 题：轨迹',
      '',
      '```plot',
      'y = x\\tan\\theta - \\frac{g x^2}{2 v_0^2 \\cos^2\\theta}',
      'v_0 = 20',
      'g = 9.8',
      '\\theta = 0.8, \\quad 0 \\le \\theta \\le 1.5',
      'x \\in [0, 45]',
      'y \\in [0, 25]',
      '```',
      ''
    ].join('\n'),
    lectureFile: '第 7 讲 - 能量.md',
    lecture: '# 能量\n\n> [!formula] 动能定理\n> $$W = \\Delta K$$\n',
    calculus: '微积分 3',
    calculusFile: '作业 2.md',
    calculusNote: '# 二重积分\n\n$$\\iint_R x y \\, dA$$\n',
    snippetsFile: '草稿.md',
    snippetsNote: '动能：',
    chemistryFile: '化学第 4 章作业.md',
    chemistryNote: [
      '## 1. 配平下列方程式',
      '',
      '丙烷燃烧：$\\ce{C3H8 + O2 -> CO2 + H2O}$',
      '',
      '高锰酸根氧化亚铁离子：',
      '',
      '$$',
      '\\ce{MnO4- + 5Fe^2+ + 8H+ -> Mn^2+ + 5Fe^3+ + 4H2O}',
      '$$',
      '',
      '## 2. 水的物质的量',
      '',
      '$$',
      'n = \\frac{m}{M(\\ce{H2O})} = \\frac{\\pu{9.0 g}}{\\pu{18.015 g/mol}} = \\pu{0.50 mol}',
      '$$',
      '',
      '合成氨：$\\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$，$\\Delta H = \\pu{-92 kJ/mol}$',
      ''
    ].join('\n'),
    structuresFile: '阿司匹林.md',
    structuresNote: [
      '## 合成',
      '',
      '水杨酸与乙酸酐发生乙酰化：',
      '',
      '```smiles',
      'OC(=O)C1=CC=CC=C1O.CC(=O)OC(C)=O>>CC(=O)OC1=CC=CC=C1C(=O)O.CC(=O)O',
      '```',
      '',
      '## 产物',
      '',
      '![[aspirin.mol]]',
      '',
      '```smiles',
      'CC(=O)OC1=CC=CC=C1C(=O)O 阿司匹林',
      'OC(=O)C1=CC=CC=C1O 水杨酸',
      '```',
      ''
    ].join('\n'),
    mechanismFile: '亲核取代.md',
    mechanismNote: [
      '## 机理',
      '',
      '氢氧根从背面进攻碳，溴离子同时离去，一步完成：',
      '',
      '![[SN2.ket|420]]',
      '',
      '- 碳的构型翻转，像伞被风吹翻。',
      '- 速率 $= k[\\ce{CH3Br}][\\ce{OH-}]$',
      ''
    ].join('\n'),
    calculationsFile: '实验 6 酯化.md',
    calculationsNote: [
      '---',
      'sigfigs: true',
      '---',
      '',
      '## 试剂',
      '',
      '```reagents',
      '苯甲酸 | C7H6O2 | 1.22 g | 1 equiv',
      '甲醇 | CH3OH | 10 equiv | d 0.792',
      '浓硫酸 | H2SO4 | 0.10 mL | d 1.84 | cat.',
      '产物：苯甲酸甲酯 | C8H8O2 | 1.05 g',
      '```',
      '',
      '## 预习：醋酸',
      '',
      '```ice',
      'CH3COOH(aq) <=> H+(aq) + CH3COO-(aq)',
      'I: 0.10, 0, 0',
      'Ka = 1.8e-5',
      '```',
      ''
    ].join('\n'),
    plotFile: '阻尼振动.md',
    plotNote: [
      '## 阻尼弹簧振子',
      '',
      '拖动 $\\gamma$，看振动衰减得更快。',
      '',
      '```plot',
      'x(t) = A e^{-\\gamma t}\\cos(\\omega t)',
      'e(t) = A e^{-\\gamma t}',
      'A = 1',
      '\\gamma = 0.3, \\quad 0 \\le \\gamma \\le 2',
      '\\omega = 4',
      't \\in [0, 10]',
      '```',
      '',
      ''
    ].join('\n'),
    code: PROJECTILE_PY({
      flight: [
        '    r"""水平地面上抛体在空中的时间。',
        '',
        '    $t_f = \\frac{2 v_0 \\sin\\theta}{g}$',
        '',
        '    Args:',
        '        v0: 初速率，m/s',
        '        theta: 仰角，弧度',
        '        g: 重力加速度，m/s²',
        '',
        '    Returns:',
        '        飞行时间，秒。',
        '    """'
      ],
      range: [
        '    r"""水平地面上抛体的射程。',
        '',
        '    $R = \\frac{v_0^2 \\sin 2\\theta}{g}$',
        '',
        '    Args:',
        '        v0: 初速率，m/s',
        '        theta: 仰角，弧度',
        '        g: 重力加速度，m/s²',
        '',
        '    Returns:',
        '        射程，米。',
        '',
        '    >>> round(projectile_range(20, math.pi / 4), 1)',
        '    40.8',
        '    """'
      ],
      run: '{degrees:>2}°：射程 {projectile_range(20, theta):4.1f} m，飞行 {flight_time(20, theta):.2f} s'
    }),
    notebook: (picture) =>
      notebook(['# 实验 3：抛射角', '', '以 $v_0 = 20\\,\\mathrm{m/s}$ 按三种仰角抛出时的轨迹。'], picture, '30°、45°、60° 的轨迹')
  }
}

function notebook(intro: string[], picture: string, title: string): string {
  const lines = (text: string): string[] => text.split('\n').map((line, i, all) => (i < all.length - 1 ? `${line}\n` : line))
  return JSON.stringify(
    {
      cells: [
        { cell_type: 'markdown', id: 'intro', metadata: {}, source: lines(intro.join('\n')) },
        {
          cell_type: 'code',
          execution_count: 1,
          id: 'setup',
          metadata: {},
          outputs: [],
          source: lines('import numpy as np\nimport matplotlib.pyplot as plt\n\ng, v0 = 9.8, 20')
        },
        {
          cell_type: 'code',
          execution_count: 2,
          id: 'plot',
          metadata: {},
          outputs: [
            { output_type: 'display_data', data: { 'image/png': picture, 'text/plain': ['<Figure size 600x320 with 1 Axes>'] }, metadata: {} }
          ],
          source: lines(
            [
              `fig, ax = plt.subplots(figsize=(6, 3.2))  # ${title}`,
              'for deg in (30, 45, 60):',
              '    th = np.radians(deg)',
              '    t = np.linspace(0, 2 * v0 * np.sin(th) / g, 100)',
              '    ax.plot(v0 * np.cos(th) * t, v0 * np.sin(th) * t - g * t**2 / 2, label=f"{deg}°")',
              'ax.legend()'
            ].join('\n')
          )
        },
        {
          cell_type: 'code',
          execution_count: 3,
          id: 'best',
          metadata: {},
          outputs: [{ output_type: 'execute_result', execution_count: 3, data: { 'text/plain': ['40.816326530612244'] }, metadata: {} }],
          source: ['v0**2 / g']
        }
      ],
      metadata: {
        kernelspec: { display_name: 'Python 3 (ipykernel)', language: 'python', name: 'python3' },
        language_info: { name: 'python' }
      },
      nbformat: 4,
      nbformat_minor: 5
    },
    null,
    1
  )
}

let base: string
let workspace: string
let app: ElectronApplication
let page: Page

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

async function start(locale: Locale, theme: 'light' | 'dark' = 'light', settings: Record<string, unknown> = {}): Promise<void> {
  const sample = SAMPLES[locale]
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-shots-'))
  workspace = path.join(base, locale === 'en' ? 'Coursework' : '课程')
  await write(`${sample.physics}/${sample.homeworkFile}`, sample.homework)
  await write(`${sample.physics}/${sample.lectureFile}`, sample.lecture)
  await write(`${sample.calculus}/${sample.calculusFile}`, sample.calculusNote)
  await write(sample.snippetsFile, sample.snippetsNote)
  await write(sample.plotFile, sample.plotNote)
  await write(sample.chemistryFile, sample.chemistryNote)
  await write(sample.structuresFile, sample.structuresNote)
  await write(sample.calculationsFile, sample.calculationsNote)
  await write(sample.mechanismFile, sample.mechanismNote)
  await fs.copyFile(path.join(ROOT, 'sandbox', 'en', '19 Chemistry', 'SN2.ket'), path.join(workspace, 'SN2.ket'))
  await fs.copyFile(path.join(ROOT, 'sandbox', 'en', '19 Chemistry', 'Aspirin.mol'), path.join(workspace, 'aspirin.mol'))
  await write('code/projectile.py', sample.code)
  const picture = (await fs.readFile(path.join(__dirname, 'trajectory-dark.png'))).toString('base64')
  await write('code/lab3.ipynb', sample.notebook(picture))
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(
    path.join(base, 'user-data', 'settings.json'),
    JSON.stringify({ theme, language: locale, pythonPath: PYTHON, ...settings })
  )
  app = await electron.launch({
    args: ['.', `--force-device-scale-factor=${SCALE}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    cwd: ROOT,
    env: {
      ...process.env,
      STEMMA_WORKSPACE: workspace,
      STEMMA_USER_DATA: path.join(base, 'user-data'),
      STEMMA_LOCALE: locale
    }
  })
  page = await app.firstWindow()
  await page.emulateMedia({ colorScheme: theme })
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [WIDTH, HEIGHT] as const)
  await page.waitForSelector('.file-tree')
}

async function stop(): Promise<void> {
  await app.close().catch(() => undefined)
  await fs.rm(base, { recursive: true, force: true })
}

async function command(name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

async function openFile(...parts: string[]): Promise<void> {
  for (const part of parts) {
    await page.getByRole('treeitem', { name: part, exact: true }).click()
  }
}

function editor(file: string) {
  return page.locator(`.editor-panel[data-path="${file}"]`)
}

async function shoot(locale: Locale, name: string, clip?: { x: number; y: number; width: number; height: number }): Promise<void> {
  // Let the last typesetting and animation settle.
  await page.waitForTimeout(600)
  const dir = path.join(ROOT, 'docs', 'images', locale)
  await fs.mkdir(dir, { recursive: true })
  await page.screenshot({ path: path.join(dir, `${name}.png`), ...(clip ? { clip } : {}) })
}

type Box = { x: number; y: number; width: number; height: number }

/** The part of the window from the top of `top` to the bottom of `bottom`, as wide as `top`. */
async function region(top: ReturnType<Page['locator']>, bottom: ReturnType<Page['locator']>, margin = 16): Promise<Box> {
  const a = (await top.boundingBox())!
  const b = (await bottom.boundingBox())!
  return { x: a.x, y: a.y, width: a.width, height: Math.min(b.y + b.height + margin, HEIGHT) - a.y }
}

/** Puts the cursor at the end of a note, where no source shows. */
async function cursorAtEnd(file: string): Promise<void> {
  await editor(file).locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
}

for (const locale of ['en', 'zh-CN'] as const) {
  const t = createTranslator(locale)
  const sample = SAMPLES[locale]
  const homework = `${sample.physics}/${sample.homeworkFile}`

  test.describe(locale, () => {
    test.afterEach(stop)

    test('overview', async () => {
      await start(locale, 'light', { formatBar: false })
      await openFile(sample.physics, sample.calculus, 'code', sample.homeworkFile)
      await cursorAtEnd(homework)
      await expect(editor(homework).locator('.cm-math-flagged')).toHaveCount(1, { timeout: 20_000 })
      await editor(homework).locator('.cm-scroller').evaluate((scroller) => scroller.scrollTo(0, 0))
      // The code beside the note, run.
      await openFile('projectile.py')
      const tab = page.locator('.dv-tab', { hasText: 'projectile.py' })
      const group = page.locator('.dv-groupview').first()
      const box = (await group.boundingBox())!
      await tab.dragTo(group, { targetPosition: { x: box.width - 20, y: box.height / 2 } })
      await expect(page.locator('.dv-groupview')).toHaveCount(2)
      await editor('code/projectile.py').locator('.cm-content').click()
      await page.keyboard.press(`${modifier}+Enter`)
      await expect(page.locator('.output-panel .output-body')).toContainText('75°', { timeout: 20_000 })
      await editor('code/projectile.py')
        .locator('.cm-line', { hasText: 'def projectile_range' })
        .evaluate((line) => {
          const scroller = line.closest('.cm-scroller') as HTMLElement
          scroller.scrollTo(0, (line as HTMLElement).offsetTop)
        })
      await shoot(locale, 'overview')
    })

    test('snippets', async () => {
      await start(locale)
      await openFile(sample.snippetsFile)
      await cursorAtEnd(sample.snippetsFile)
      const panel = editor(sample.snippetsFile)
      const frames = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-frames-'))
      const line = (await panel.locator('.cm-line').first().boundingBox())!
      const clip = { x: line.x - 32, y: line.y - 90, width: 620, height: 210 }
      let count = 0
      const frame = async (copies = 1): Promise<void> => {
        await page.waitForTimeout(120)
        const shot = await page.screenshot({ clip })
        for (let i = 0; i < copies; i++) await fs.writeFile(path.join(frames, `${String(count++).padStart(4, '0')}.png`), shot)
      }
      await frame(6)
      const keys = ['m', 'k', 'K', ' ', '=', ' ', '1', '/', '2', 'Tab', 'm', ' ', 'v', 's', 'r', 'Tab', 'Enter']
      for (const key of keys) {
        await page.keyboard.press(key)
        await frame(key === 'k' || key === '/' || key === 'r' ? 4 : 1)
      }
      await frame(18)
      const gif = path.join(ROOT, 'docs', 'images', locale, 'snippets.gif')
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-framerate', '6', '-i', path.join(frames, '%04d.png'),
        '-vf', `scale=${Math.round(clip.width * 1.25)}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none`,
        gif
      ])
      await fs.rm(frames, { recursive: true, force: true })
    })

    test('checking', async () => {
      await start(locale)
      await openFile(sample.physics, sample.homeworkFile)
      const panel = editor(homework)
      await cursorAtEnd(homework)
      await expect(panel.locator('.cm-math-flagged')).toHaveCount(1, { timeout: 20_000 })
      await panel.locator('.cm-math-flagged').click()
      const mark = panel.locator('.cm-lintRange-error, .cm-lintRange-warning').first()
      await expect(mark).toBeVisible()
      await mark.hover()
      await expect(page.locator('.cm-tooltip-lint')).toBeVisible()
      const box = (await panel.boundingBox())!
      await shoot(locale, 'checking', { ...box, height: 350 })
    })

    test('formulas', async () => {
      await start(locale)
      await openFile(sample.physics, sample.homeworkFile)
      await cursorAtEnd(homework)
      await page.getByRole('tab', { name: t('formulas.title') }).click()
      const library = page.locator('.formula-panel')
      await library.getByRole('searchbox').fill(locale === 'en' ? 'range' : '射程')
      const item = library.locator('[data-formula="physics-1/projectile-motion"]')
      await item.click()
      await item.getByRole('button', { name: t('formulas.calculate') }).click()
      await item.getByRole('combobox').selectOption({ index: 2 })
      await item.getByRole('textbox', { name: t('formulas.calculate.value', { symbol: 'v_{0}' }) }).fill('20')
      await item.getByRole('textbox', { name: t('formulas.calculate.value', { symbol: '\\theta' }) }).fill('0.785')
      await expect(item.getByRole('status')).toContainText('R')
      await item.getByRole('status').scrollIntoViewIfNeeded()
      await shoot(locale, 'formulas')
    })

    test('plotting', async () => {
      await start(locale)
      await openFile(sample.plotFile)
      const panel = editor(sample.plotFile)
      await expect(panel.locator('.cm-plot svg path').first()).toBeVisible({ timeout: 20_000 })
      await cursorAtEnd(sample.plotFile)
      await panel.locator('.cm-scroller').evaluate((scroller) => scroller.scrollTo(0, 0))
      // Without the mouse over the plot, which shows where it points.
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'plotting', await region(panel, panel.locator('.cm-plot').first()))
    })

    test('chemistry', async () => {
      await start(locale)
      await openFile(sample.chemistryFile)
      const panel = editor(sample.chemistryFile)
      await cursorAtEnd(sample.chemistryFile)
      await page.getByRole('tab', { name: t('chem.title'), exact: true }).click()
      await page.locator('.chemistry-panel .chem-search').fill('Fe')
      // The unbalanced equation, with the cursor in it so that its source shows.
      await expect(panel.locator('.cm-math-flagged')).toHaveCount(1, { timeout: 20_000 })
      await panel.locator('.cm-math-flagged').click()
      const mark = panel.locator('.cm-lintRange-warning').first()
      await expect(mark).toBeVisible()
      await mark.hover()
      await expect(page.locator('.cm-tooltip-lint')).toBeVisible()
      await shoot(locale, 'chemistry')
    })

    test('structures', async () => {
      await start(locale)
      await openFile(sample.structuresFile)
      const panel = editor(sample.structuresFile)
      await cursorAtEnd(sample.structuresFile)
      await expect(panel.locator('.cm-embed-structure img')).toHaveAttribute('src', /^data:/, { timeout: 30_000 })
      await expect(panel.locator('.cm-smiles-figure img')).toHaveCount(3)
      for (const image of await panel.locator('.cm-smiles-figure img').all()) await expect(image).toHaveAttribute('src', /^data:/, { timeout: 30_000 })
      await panel.locator('.cm-embed-structure').hover()
      await panel.locator('.cm-embed-structure').getByRole('button', { name: t('structure.edit') }).click()
      const structure = page.locator('.structure-panel[data-path="aspirin.mol"]')
      await expect(structure.getByText('OH').first()).toBeVisible({ timeout: 30_000 })
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'structures')
    })

    test('chemistry-electrons', async () => {
      await start(locale)
      await openFile(sample.mechanismFile)
      const panel = editor(sample.mechanismFile)
      await cursorAtEnd(sample.mechanismFile)
      const embed = panel.locator('.cm-embed-structure')
      await expect(embed.locator('img')).toHaveAttribute('src', /^data:/, { timeout: 30_000 })
      await embed.hover()
      await embed.getByRole('button', { name: t('structure.edit') }).click()
      const structure = page.locator('.structure-panel[data-path="SN2.ket"]')
      await expect(structure.getByRole('toolbar', { name: t('electrons.toolbar') })).toBeVisible({ timeout: 30_000 })
      await expect(structure.locator('.stemma-electrons [data-arrow]')).toHaveCount(2)
      // Closer, so that the lone pairs can be seen.
      const canvas = (await structure.locator('[data-canvasmode="molecules-mode"]').boundingBox())!
      await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
      await page.keyboard.down('Control')
      for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -100)
      await page.keyboard.up('Control')
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'chemistry-electrons')
    })

    test('chemistry-calculations', async () => {
      await start(locale)
      await openFile(sample.calculationsFile)
      const panel = editor(sample.calculationsFile)
      await cursorAtEnd(sample.calculationsFile)
      await expect(panel.locator('.chem-reagents-table')).toBeVisible({ timeout: 20_000 })
      await expect(panel.locator('.chem-ice-table')).toBeVisible()
      await expect(page.locator('.status-sigfigs')).toBeVisible()
      await shoot(locale, 'chemistry-calculations')
    })

    test('code', async () => {
      await start(locale)
      await openFile('code', 'projectile.py')
      const panel = editor('code/projectile.py')
      await panel.locator('.cm-content').click()
      await page.keyboard.press(`${modifier}+Enter`)
      await expect(page.locator('.output-panel .output-body')).toContainText('75°', { timeout: 20_000 })
      // Show the end of the file, which printed what is in the panel.
      await page.keyboard.press(`${modifier}+End`)
      await shoot(locale, 'code')
    })

    test('functions', async () => {
      await start(locale)
      await openFile('code', 'projectile.py')
      await page.getByRole('tab', { name: t('functions.title') }).click()
      const item = page.locator('.function-item', { hasText: 'projectile_range' }).first()
      await expect(item).toBeVisible({ timeout: 20_000 })
      await item.click()
      await expect(item.locator('.function-card')).toBeVisible()
      await shoot(locale, 'functions')
    })

    test('notebook', async () => {
      await start(locale, 'dark')
      await openFile('code', 'lab3.ipynb')
      await expect(page.locator('.nb-kernel-state')).toBeVisible({ timeout: 20_000 })
      await shoot(locale, 'notebook')
    })

    test('pdf export', async () => {
      await start(locale)
      await openFile(sample.physics, sample.homeworkFile)
      await cursorAtEnd(homework)
      await command('export-pdf')
      const dialog = page.getByRole('dialog')
      await expect(dialog.locator('.pdf-export-pages canvas').first()).toBeVisible({ timeout: 30_000 })
      await shoot(locale, 'pdf-export')
    })
  })
}
