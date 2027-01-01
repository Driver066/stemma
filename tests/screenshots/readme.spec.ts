import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { COLOR_THEMES } from '../../src/shared/colorThemes'
import type { ColorTheme } from '../../src/shared/colorThemes'
import { coursework } from './coursework'
import { createTranslator } from '../../src/shared/i18n'
import type { Locale } from '../../src/shared/i18n'

/**
 * Takes the pictures in the README and the subject pages of docs/, in English and in Chinese, into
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

/** The notes of the pictures added for 0.8: plots, symbolic math, upper-level math, constants and the scratchpad. */
interface Extra {
  tangentFile: string
  tangentNote: string
  plotsFile: string
  plotsNote: string
  meetFile: string
  meetNote: string
  symbolicFile: string
  symbolicNote: string
  complexFile: string
  complexNote: string
  algebraFile: string
  algebraNote: string
  constantsFile: string
  constantsNote: string
  calculatorFile: string
  calculatorNote: string
  previewFile: string
  previewNote: string
  completionFile: string
  balanceFile: string
  balanceNote: string
}

const TANGENT_PLOT = [
  '```plot',
  'f(x) = \\sin x',
  "y = f'(a)(x - a) + f(a), \\quad \\text{dashed}",
  '\\int_0^a f(x) \\, dx',
  'T = (a, f(a)), \\quad \\text{coordinates}',
  'a = 0.6, \\quad 0 \\le a \\le 6',
  'x \\in [0, 2\\pi]',
  'y \\in [-1.5, 1.5]',
  '```'
]

const REGION_PLOT = [
  '```plot',
  'x + y \\le 4, \\quad x + 3y \\le 6, \\quad x \\ge 0, \\quad y \\ge 0',
  'y = x^2 + c, \\quad c \\in \\{-1, 0, 1, 2\\}',
  '\\color{purple} y = 2x - 1, \\quad \\text{thick}',
  'x \\in [-1, 5]',
  'y \\in [-1, 4]',
  '```'
]

const MEET_PLOT = ['```plot', 'y = \\sin x', 'y = \\cos x', 'x \\in [0, 2\\pi]', '```']

const MATRIX = '\\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}'

const TIKZCD = [
  '```tikzcd',
  'G \\arrow[r, "\\varphi"] \\arrow[d, two heads, "\\pi"\'] & \\operatorname{im}\\varphi \\\\',
  'G/\\ker\\varphi \\arrow[ur, dashed, "\\cong"\']',
  '```'
]

const EXTRA: Record<Locale, Extra> = {
  en: {
    tangentFile: 'Tangent.md',
    tangentNote: ['## Tangent and area', '', 'Drag $T$ along the curve: the tangent and the area follow it.', '', ...TANGENT_PLOT, '', ''].join('\n'),
    plotsFile: 'Plots.md',
    plotsNote: ['## A feasible region, a family and a line', '', ...REGION_PLOT, '', ''].join('\n'),
    meetFile: 'Intersections.md',
    meetNote: ['## Where $\\sin x = \\cos x$', '', 'The pointer on a line shows its zeros, highest and lowest points and where it meets the other; SymPy gives them exactly.', '', ...MEET_PLOT, '', ''].join('\n'),
    symbolicFile: 'Linear algebra.md',
    symbolicNote: [
      '## Eigenvalues',
      '',
      `$A = ${MATRIX}$`,
      '',
      '## The inverse',
      '',
      `$A = ${MATRIX}, A^{-1} = $`,
      '',
      '## An integral',
      '',
      '$\\int_0^\\infty x^2 e^{-x}\\, dx$',
      '',
      '## A Taylor series',
      '',
      '$\\cos x$',
      '',
      ''
    ].join('\n'),
    complexFile: 'Complex analysis.md',
    complexNote: [
      '## A residue',
      '',
      '$\\operatorname{Res}_{z = i} \\frac{1}{z^2 + 1}$',
      '',
      '## A Laurent series',
      '',
      '$\\frac{1}{z(z - 1)}$',
      '',
      '## A Möbius map',
      '',
      '```plot',
      'w = \\frac{z - 1}{z + 1}',
      '```',
      '',
      ''
    ].join('\n'),
    algebraFile: 'Group theory.md',
    algebraNote: ['## The first isomorphism theorem', '', ...TIKZCD, '', '## The symmetric group', '', '$S_3$', '', ''].join('\n'),
    constantsFile: 'Photon.md',
    constantsNote: '## The energy of a photon\n\nGiven ',
    calculatorFile: 'Free fall.md',
    calculatorNote: '## A stone dropped from 20 m\n\nIt lands at\n\n',
    previewFile: 'Lab 3 - Launch angles.md',
    previewNote: [
      'The range at each angle comes from [[projectile.py#projectile_range]], the same function as in the homework.',
      '',
      'See [[HW 5 - Projectile motion]] for where the formula comes from.',
      ''
    ].join('\n'),
    completionFile: 'code/fit.py',
    balanceFile: 'Combustion.md',
    balanceNote: [
      'How much oxygen does it take to burn one mole of propane completely?',
      '',
      '$\\ce{C3H8 + O2 -> CO2 + H2O}$',
      ''
    ].join('\n')
  },
  'zh-CN': {
    tangentFile: '切线.md',
    tangentNote: ['## 切线和面积', '', '沿曲线拖动 $T$：切线和面积跟着变。', '', ...TANGENT_PLOT, '', ''].join('\n'),
    plotsFile: '画图.md',
    plotsNote: ['## 可行域、曲线族和一条直线', '', ...REGION_PLOT, '', ''].join('\n'),
    meetFile: '交点.md',
    meetNote: ['## $\\sin x = \\cos x$ 的交点', '', '指针放在线上，会标出零点、最高最低点和与另一条线的交点，SymPy 给出精确值。', '', ...MEET_PLOT, '', ''].join('\n'),
    symbolicFile: '线性代数.md',
    symbolicNote: [
      '## 特征值',
      '',
      `$A = ${MATRIX}$`,
      '',
      '## 逆矩阵',
      '',
      `$A = ${MATRIX}, A^{-1} = $`,
      '',
      '## 积分',
      '',
      '$\\int_0^\\infty x^2 e^{-x}\\, dx$',
      '',
      '## 泰勒展开',
      '',
      '$\\cos x$',
      '',
      ''
    ].join('\n'),
    complexFile: '复变函数.md',
    complexNote: [
      '## 留数',
      '',
      '$\\operatorname{Res}_{z = i} \\frac{1}{z^2 + 1}$',
      '',
      '## 洛朗级数',
      '',
      '$\\frac{1}{z(z - 1)}$',
      '',
      '## 默比乌斯变换',
      '',
      '```plot',
      'w = \\frac{z - 1}{z + 1}',
      '```',
      '',
      ''
    ].join('\n'),
    algebraFile: '群论.md',
    algebraNote: ['## 第一同构定理', '', ...TIKZCD, '', '## 对称群', '', '$S_3$', '', ''].join('\n'),
    constantsFile: '光子.md',
    constantsNote: '## 光子的能量\n\n已知 ',
    calculatorFile: '自由落体.md',
    calculatorNote: '## 石块从 20 m 高处落下\n\n落地速度\n\n',
    previewFile: '实验 3 - 抛射角.md',
    previewNote: [
      '各个角度的射程用 [[projectile.py#projectile_range]] 算，和作业里是同一个函数。',
      '',
      '公式的推导见 [[作业 5 - 抛体运动]]。',
      ''
    ].join('\n'),
    completionFile: 'code/fit.py',
    balanceFile: '燃烧.md',
    balanceNote: [
      '完全燃烧 1 mol 丙烷需要多少氧气？',
      '',
      '$\\ce{C3H8 + O2 -> CO2 + H2O}$',
      ''
    ].join('\n')
  }
}

/** The notes of the pictures in docs/, one per picture. */
interface DocsNotes {
  equationsFile: string
  equationsNote: string
  variablesFile: string
  variablesNote: string
  unitsFile: string
  unitsNote: string
  lagrangianFile: string
  lagrangianNote: string
  tableFile: string
  tableNote: string
  problemsFile: string
  problemsNote: string
  exercisesFile: string
  exercisesNote: string
  palette: string
}

const DOCS: Record<Locale, DocsNotes> = {
  en: {
    equationsFile: 'Heat equation.md',
    equationsNote: [
      'Separating variables in $u_t = k u_{xx}$ with $u = X(x)\\,T(t)$ gives',
      '',
      '$$',
      '\\begin{align}',
      "X'' + \\lambda X &= 0 \\label{eq:space} \\\\",
      "T' + k \\lambda T &= 0 \\label{eq:time}",
      '\\end{align}',
      '$$',
      '',
      'With $X(0) = X(L) = 0$, equation \\eqref{eq:space} has solutions other than zero only for',
      '',
      '$$',
      '\\lambda_n = \\left(\\frac{n\\pi}{L}\\right)^2, \\qquad X_n(x) = \\sin\\frac{n\\pi x}{L} \\label{eq:modes}',
      '$$',
      '',
      'and \\eqref{eq:time} gives $T_n(t) = e^{-k \\lambda_n t}$.',
      '',
      '> [!theorem] Superposition',
      '> If $u_1$ and $u_2$ solve the heat equation with these boundary values, so does $a u_1 + b u_2$.',
      '',
      '> [!proof]',
      '> The equation and the boundary values are linear in $u$.',
      '',
      ''
    ].join('\n'),
    variablesFile: 'Problem set 4.md',
    variablesNote: [
      '## Problem 3',
      '',
      '> [!given]',
      '> $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$, $n \\in \\mathbb{Z}$ and $x > 0$.',
      '',
      '$f(x) = x^2 \\ln x$, $\\quad a = 3$, $\\quad b := 2a + 1$',
      '',
      '$y^2 = 2 \\implies y = \\pm\\sqrt{2}$',
      '',
      '$f(a) \\overset{?}{\\le} 10$',
      '',
      ''
    ].join('\n'),
    unitsFile: 'Block on an incline.md',
    unitsNote: [
      '> [!given]',
      '> $[m] = \\mathrm{kg}$, $[g] = \\mathrm{m/s^2}$, $[L] = \\mathrm{m}$, $[v] = \\mathrm{m/s}$, $[\\theta] = [\\mu] = 1$',
      '',
      'A block slides a length $L$ down a slope with friction. Its energy at the bottom:',
      '',
      '$$',
      '\\frac{1}{2} m v^2 = m g L \\sin\\theta - \\mu m g \\cos\\theta',
      '$$',
      '',
      ''
    ].join('\n'),
    lagrangianFile: 'Pendulum.md',
    lagrangianNote: [
      'A pendulum of length $l$, its angle $\\theta$ from the vertical:',
      '',
      '$$',
      'L = \\frac{1}{2} m l^2 \\dot\\theta^2 + m g l \\cos\\theta',
      '$$',
      '',
      '',
      '## Phase portrait',
      '',
      '```plot',
      '\\ddot\\theta = -\\sin\\theta',
      'A = (0, 1)',
      'B = (0, 1.9)',
      'C = (-2\\pi, 2.4)',
      '\\theta \\in [-2\\pi, 2\\pi]',
      '```',
      '',
      ''
    ].join('\n'),
    tableFile: 'Lab 2 - Free fall.md',
    tableNote: [
      '## Measurements',
      '',
      'A ball dropped from $h = 2.00\\,\\mathrm{m}$, timed three times:',
      '',
      '| Trial | $t$ (s) | $h$ (m) | $g = 2h/t^2$ (m/s²) |',
      '| --- | --- | --- | --- |',
      '| 1 | 0.64 | 2.00 | 9.77 |',
      '| 2 | 0.63 | 2.00 |  |',
      '| 3 | 0.65 | 2.00 | 9.47 |',
      '',
      'last line',
      ''
    ].join('\n'),
    problemsFile: 'HW 6.md',
    problemsNote: [
      '## Problem 1',
      '',
      '$$',
      'a = (b + c)^2 = b^2 + c^2',
      '$$',
      '',
      '## Problem 2',
      '',
      '$[m] = \\mathrm{kg}$, $[v] = \\mathrm{m/s}$, $[g] = \\mathrm{m/s^2}$',
      '',
      'The energy of the ball is recieved from the fall:',
      '',
      '$$',
      'E = \\frac12 m v^2 + m g',
      '$$',
      '',
      'Burning: $\\ce{2H2 + O2 -> H2O}$',
      '',
      ''
    ].join('\n'),
    exercisesFile: 'Exercises - Formatting.md',
    exercisesNote: [
      '> [!exercise] Make a word bold %%has **important**%%',
      '> Make "important" in the sentence below bold.',
      '',
      'This sentence is **important**.',
      '',
      '> [!exercise] Work out a value %%re /f\\(3\\) = 10/%%',
      '> Put the cursor after the last equals sign and press Work Out Result.',
      '',
      '$f(x) = x^2 + 1$, so $f(3) = $',
      '',
      ''
    ].join('\n'),
    palette: 'wkout'
  },
  'zh-CN': {
    equationsFile: '热方程.md',
    equationsNote: [
      '对 $u_t = k u_{xx}$ 分离变量，设 $u = X(x)\\,T(t)$，得',
      '',
      '$$',
      '\\begin{align}',
      "X'' + \\lambda X &= 0 \\label{eq:space} \\\\",
      "T' + k \\lambda T &= 0 \\label{eq:time}",
      '\\end{align}',
      '$$',
      '',
      '在 $X(0) = X(L) = 0$ 下，方程 \\eqref{eq:space} 只有在',
      '',
      '$$',
      '\\lambda_n = \\left(\\frac{n\\pi}{L}\\right)^2, \\qquad X_n(x) = \\sin\\frac{n\\pi x}{L} \\label{eq:modes}',
      '$$',
      '',
      '时有非零解，再由 \\eqref{eq:time} 得 $T_n(t) = e^{-k \\lambda_n t}$。',
      '',
      '> [!theorem] 叠加原理',
      '> 若 $u_1$、$u_2$ 满足热方程和这组边界条件，则 $a u_1 + b u_2$ 也满足。',
      '',
      '> [!proof]',
      '> 方程和边界条件对 $u$ 都是线性的。',
      '',
      ''
    ].join('\n'),
    variablesFile: '习题 4.md',
    variablesNote: [
      '## 第 3 题',
      '',
      '> [!given]',
      '> $A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}$，$n \\in \\mathbb{Z}$，$x > 0$。',
      '',
      '$f(x) = x^2 \\ln x$，$\\quad a = 3$，$\\quad b := 2a + 1$',
      '',
      '$y^2 = 2 \\implies y = \\pm\\sqrt{2}$',
      '',
      '$f(a) \\overset{?}{\\le} 10$',
      '',
      ''
    ].join('\n'),
    unitsFile: '斜面上的物块.md',
    unitsNote: [
      '> [!given]',
      '> $[m] = \\mathrm{kg}$，$[g] = \\mathrm{m/s^2}$，$[L] = \\mathrm{m}$，$[v] = \\mathrm{m/s}$，$[\\theta] = [\\mu] = 1$',
      '',
      '物块沿有摩擦的斜面滑下长度 $L$，到底部时的能量：',
      '',
      '$$',
      '\\frac{1}{2} m v^2 = m g L \\sin\\theta - \\mu m g \\cos\\theta',
      '$$',
      '',
      ''
    ].join('\n'),
    lagrangianFile: '单摆.md',
    lagrangianNote: [
      '摆长为 $l$ 的单摆，$\\theta$ 是摆线和竖直方向的夹角：',
      '',
      '$$',
      'L = \\frac{1}{2} m l^2 \\dot\\theta^2 + m g l \\cos\\theta',
      '$$',
      '',
      '',
      '## 相图',
      '',
      '```plot',
      '\\ddot\\theta = -\\sin\\theta',
      'A = (0, 1)',
      'B = (0, 1.9)',
      'C = (-2\\pi, 2.4)',
      '\\theta \\in [-2\\pi, 2\\pi]',
      '```',
      '',
      ''
    ].join('\n'),
    tableFile: '实验 2 - 自由落体.md',
    tableNote: [
      '## 测量数据',
      '',
      '小球从 $h = 2.00\\,\\mathrm{m}$ 处落下，计时三次：',
      '',
      '| 次数 | $t$ (s) | $h$ (m) | $g = 2h/t^2$ (m/s²) |',
      '| --- | --- | --- | --- |',
      '| 1 | 0.64 | 2.00 | 9.77 |',
      '| 2 | 0.63 | 2.00 |  |',
      '| 3 | 0.65 | 2.00 | 9.47 |',
      '',
      'last line',
      ''
    ].join('\n'),
    problemsFile: '作业 6.md',
    problemsNote: [
      '## 第 1 题',
      '',
      '$$',
      'a = (b + c)^2 = b^2 + c^2',
      '$$',
      '',
      '## 第 2 题',
      '',
      '$[m] = \\mathrm{kg}$，$[v] = \\mathrm{m/s}$，$[g] = \\mathrm{m/s^2}$',
      '',
      'The energy of the ball is recieved from the fall:',
      '',
      '$$',
      'E = \\frac12 m v^2 + m g',
      '$$',
      '',
      '燃烧：$\\ce{2H2 + O2 -> H2O}$',
      '',
      ''
    ].join('\n'),
    exercisesFile: '练习 - 格式.md',
    exercisesNote: [
      '> [!exercise] 把一个词加粗 %%has **重要**%%',
      '> 把下面这句话里的「重要」加粗。',
      '',
      '这句话很**重要**。',
      '',
      '> [!exercise] 算出一个值 %%re /f\\(3\\) = 10/%%',
      '> 把光标放在最后一个等号后面，按「算出结果」。',
      '',
      '$f(x) = x^2 + 1$，所以 $f(3) = $',
      '',
      ''
    ].join('\n'),
    palette: 'scjg'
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

async function writeSamples(locale: Locale): Promise<void> {
  const sample = SAMPLES[locale]
  await write(`${sample.physics}/${sample.homeworkFile}`, sample.homework)
  await write(`${sample.physics}/${sample.lectureFile}`, sample.lecture)
  await write(`${sample.calculus}/${sample.calculusFile}`, sample.calculusNote)
  await write(sample.snippetsFile, sample.snippetsNote)
  await write(sample.plotFile, sample.plotNote)
  await write(sample.chemistryFile, sample.chemistryNote)
  await write(sample.structuresFile, sample.structuresNote)
  await write(sample.calculationsFile, sample.calculationsNote)
  await write(sample.mechanismFile, sample.mechanismNote)
  await fs.copyFile(path.join(ROOT, 'sandbox', 'en', 'C Chemistry and labs/19 Chemistry', 'SN2.ket'), path.join(workspace, 'SN2.ket'))
  await fs.copyFile(path.join(ROOT, 'sandbox', 'en', 'C Chemistry and labs/19 Chemistry', 'Aspirin.mol'), path.join(workspace, 'aspirin.mol'))
  await write('code/projectile.py', sample.code)
  const picture = (await fs.readFile(path.join(__dirname, 'trajectory-dark.png'))).toString('base64')
  await write('code/lab3.ipynb', sample.notebook(picture))
}

async function start(
  locale: Locale,
  theme: 'light' | 'dark' = 'light',
  settings: Record<string, unknown> = {},
  notes: Array<[string, string]> = [],
  includeSamples = true
): Promise<void> {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-shots-'))
  workspace = path.join(base, locale === 'en' ? 'Coursework' : '课程')
  if (includeSamples) await writeSamples(locale)
  // The notes of one picture only, so that the file tree of the others stays short.
  for (const [file, text] of notes) await write(file, text)
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(
    path.join(base, 'user-data', 'settings.json'),
    // Saved as typed, so that what the app writes can be read from the files.
    JSON.stringify({ theme, language: locale, pythonPath: PYTHON, formatBar: false, autoSave: true, ...settings })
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

/** Drop directly on the edge. Opening the file first can replace the current tab. */
async function openBeside(left: string, right: string): Promise<void> {
  const note = editor(left)
  await expect(note.locator('.cm-content')).toBeVisible()
  const box = (await note.boundingBox())!
  await page.getByRole('treeitem', { name: right, exact: true }).dragTo(note, {
    targetPosition: { x: box.width - 10, y: box.height / 2 }, steps: 30
  })
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await command('toggle-sidebar')
  await page.mouse.move(2, 2)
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

/** Takes the frames of a moving picture of `clip`, and makes a GIF of them with ffmpeg. */
class Recorder {
  private count = 0
  private constructor(
    private readonly frames: string,
    private readonly clip: Box
  ) {}

  static async start(clip: Box): Promise<Recorder> {
    return new Recorder(await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-frames-')), clip)
  }

  /** A lint card may open outside the text column. Fit it into the crop for the whole GIF. */
  async includeDiagnostic(): Promise<void> {
    const tooltip = page.locator('.cm-tooltip-lint')
    await expect(tooltip).toBeVisible()
    const box = (await tooltip.boundingBox())!
    const clip = this.clip
    const left = Math.max(0, Math.min(clip.x, box.x - 16))
    const top = Math.max(0, Math.min(clip.y, box.y - 16))
    clip.width = Math.min(WIDTH, Math.max(clip.x + clip.width, box.x + box.width + 16)) - left
    clip.height = Math.min(HEIGHT, Math.max(clip.y + clip.height, box.y + box.height + 16)) - top
    clip.x = left
    clip.y = top
  }

  /** One picture, shown for `copies` frames. */
  async frame(copies = 1, wait = 120): Promise<void> {
    await page.waitForTimeout(wait)
    // The whole window, cut down when the GIF is made: a screenshot of part of it takes hover tooltips away.
    const shot = await page.screenshot()
    for (let i = 0; i < copies; i++) await fs.writeFile(path.join(this.frames, `${String(this.count++).padStart(4, '0')}.png`), shot)
  }

  /** Writes docs/images/<locale>/<name>.gif, `width` CSS pixels wide, `fps` frames a second. */
  async save(locale: Locale, name: string, { fps = 6, width = this.clip.width, colors = 128 } = {}): Promise<void> {
    const gif = path.join(ROOT, 'docs', 'images', locale, `${name}.gif`)
    await fs.mkdir(path.dirname(gif), { recursive: true })
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(this.frames, '%04d.png'),
      '-vf', `crop=${[this.clip.width, this.clip.height, this.clip.x, this.clip.y].map((n) => Math.round(n * SCALE)).join(':')},scale=${Math.round(width * 1.25)}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=full[p];[b][p]paletteuse=dither=none`,
      gif
    ])
    await fs.rm(this.frames, { recursive: true, force: true })
  }
}

async function noteRecorder(file: string, height: number): Promise<Recorder> {
  const content = (await editor(file).locator('.cm-content').boundingBox())!
  return Recorder.start({ x: content.x - 32, y: content.y, width: content.width + 64, height })
}

/** Moves the pointer to (x, y) in `steps` steps, taking a frame after each. */
async function glide(recorder: Recorder, from: [number, number], to: [number, number], steps: number, down = false): Promise<void> {
  for (let i = 1; i <= steps; i++) {
    const x = from[0] + ((to[0] - from[0]) * i) / steps
    const y = from[1] + ((to[1] - from[1]) * i) / steps
    await page.mouse.move(x, y)
    await recorder.frame(1, down ? 60 : 40)
  }
}

/** Puts the cursor in `file` at `back` characters before the end of line `line` (counted from 0). */
async function placeCursor(file: string, line: number, back = 0): Promise<void> {
  await editor(file)
    .locator('.cm-content')
    .evaluate(
      (content, [line, back]) => {
        // The editor view, as EditorView.findFromDOM finds it.
        const view = (content as unknown as { cmTile: { root: { view: import('@codemirror/view').EditorView } } }).cmTile.root.view
        const at = view.state.doc.line(line + 1).to - back
        view.dispatch({ selection: { anchor: at }, scrollIntoView: true })
        view.focus()
      },
      [line, back] as const
    )
}

/** Runs a menu command on the inline math of line `line`, with the cursor just inside its closing $, and waits for what it writes. */
async function commandOnLine(file: string, line: number, name: string): Promise<void> {
  const before = await fs.readFile(path.join(workspace, file), 'utf8')
  await placeCursor(file, line, 1)
  await command(name)
  await expect.poll(() => fs.readFile(path.join(workspace, file), 'utf8'), { timeout: 30_000 }).not.toBe(before)
}

/** The line of `text` in `note` that contains `part`, counted from 0. */
function lineOf(note: string, part: string): number {
  const index = note.split('\n').findIndex((line) => line.includes(part))
  if (index < 0) throw new Error(`No line with ${part}`)
  return index
}

for (const locale of ['en', 'zh-CN'] as const) {
  const t = createTranslator(locale)
  const sample = SAMPLES[locale]
  const homework = `${sample.physics}/${sample.homeworkFile}`

  test.describe(locale, () => {
    test.afterEach(stop)

    const demo = coursework(locale)
    const startReport = async (colorTheme: ColorTheme, width: number, height: number) => {
      await start(locale, 'light', { colorTheme, fontSize: 17, motion: 'off' }, demo.notes, false)
      await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [width, height] as const)
    }

    test('overview', async () => {
      await startReport('blueprint', 1500, 980)
      await openFile(demo.report)
      await openBeside(demo.report, demo.lab)
      await expect(page.locator('.lab-projectile .lab-log tbody tr')).toHaveCount(2)
      await shoot(locale, 'overview')
    })

    test('themes', async () => {
      await startReport('blueprint', 1120, 792)
      await openFile(demo.report)
      await expect(editor(demo.report).locator('.katex-display').first()).toBeVisible()
      await page.locator('.theme-switcher').click()
      await expect(page.locator('.theme-tile[aria-pressed]')).toHaveCount(COLOR_THEMES.length)
      await shoot(locale, 'palette')
      await page.keyboard.press('Escape')
      await page.mouse.move(2, 2)
      for (const colorTheme of COLOR_THEMES) {
        for (const theme of ['light', 'dark'] as const) {
          await page.evaluate(prefs => window.stemma.settings.update(prefs), { theme, colorTheme })
          await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
          await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
          // Keep the 22 pictures in each guide at screen resolution.
          await page.evaluate(() => document.fonts.ready)
          await page.waitForTimeout(300)
          const name = `theme-${colorTheme}-${theme}.png`
          await page.screenshot({ path: path.join(ROOT, 'docs', 'images', locale, name), scale: 'css' })
        }
      }
    })

    test('titration', async () => {
      await startReport('porcelain', 1120, 1100)
      await openFile(demo.chemistry)
      await expect(page.locator('.lab-titration .lab-log tbody tr')).toHaveCount(3)
      await page.mouse.move(2, 2)
      await shoot(locale, 'titration')
    })

    test('word export', async () => {
      const file = locale === 'en' ? 'Word sample.md' : 'Word 交稿示例.md'
      const source = path.join(ROOT, 'sandbox', locale, locale === 'en' ? 'E Reading and writing' : 'E 阅读与写作', '12 PDF')
      await startReport('porcelain', 1120, 800)
      for (const name of ['homework-photo.jpg', file]) {
        await fs.copyFile(path.join(source, name), path.join(workspace, name))
      }
      await openFile(file)
      await expect(editor(file).locator('.cm-math-flagged')).toHaveCount(1)
      await command('export-word')
      await expect(page.locator('.word-dialog')).toContainText('overbrace')
      await page.mouse.move(2, 2)
      await shoot(locale, 'word-export')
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
      // Keep the whole derivation in view while the LaTeX source expands.
      const file = locale === 'en' ? 'Projectile range.md' : '抛体射程.md'
      const range = sample.homework.split('\n')
        .slice(lineOf(sample.homework, 'y = v_0'), lineOf(sample.homework, '[!tip]') + 2)
        .join('\n')
      await start(locale, 'light', {}, [[file, range]])
      await openFile(file)
      const panel = editor(file)
      await cursorAtEnd(file)
      const flagged = panel.locator('.cm-math-flagged')
      await expect(flagged).toHaveCount(1, { timeout: 20_000 })
      const line = lineOf(range, 'R = v_0')
      await page.mouse.move(2, HEIGHT - 2)
      const recorder = await noteRecorder(file, 515)
      await recorder.frame(8)
      // The source shows, with the step that is wrong underlined; the pointer on it says why.
      await placeCursor(file, line)
      await recorder.frame(4)
      const mark = panel.locator('.cm-lintRange-error, .cm-lintRange-warning')
      await expect(mark.first()).toBeVisible()
      await mark.first().hover()
      await recorder.includeDiagnostic()
      await recorder.frame(18)
      // sin θ was meant to be sin 2θ: fixed, the mark goes.
      await page.mouse.move(2, HEIGHT - 2)
      await placeCursor(file, line, '\\theta}{g}'.length)
      await recorder.frame(3)
      await page.keyboard.type(' ')
      await recorder.frame(2)
      await page.keyboard.type('2')
      await expect(mark).toHaveCount(0, { timeout: 20_000 })
      await recorder.frame(6)
      await placeCursor(file, lineOf(range, '[!tip]') + 1)
      await expect(flagged).toHaveCount(0)
      await recorder.frame(16)
      await recorder.save(locale, 'checking')
    })

    test('formulas', async () => {
      await start(locale)
      await openFile(sample.physics, sample.homeworkFile)
      await cursorAtEnd(homework)
      await page.mouse.move(2, HEIGHT - 2)
      const recorder = await Recorder.start({ x: 0, y: 0, width: WIDTH, height: HEIGHT })
      await recorder.frame(4)
      await command('show-formulas')
      const library = page.locator('.formula-panel')
      await recorder.frame(3)
      await library.getByRole('searchbox').focus()
      for (const letter of locale === 'en' ? 'range' : '射程') {
        await page.keyboard.type(letter)
        await recorder.frame(1)
      }
      const item = library.locator('[data-formula="physics-1/projectile-motion"]')
      await recorder.frame(3)
      await item.click()
      await recorder.frame(4)
      await item.getByRole('button', { name: t('formulas.calculate') }).click()
      await recorder.frame(4)
      await item.getByRole('combobox').selectOption({ index: 2 })
      await recorder.frame(3)
      const v0 = item.getByRole('textbox', { name: t('formulas.calculate.value', { symbol: 'v_{0}' }) })
      const theta = item.getByRole('textbox', { name: t('formulas.calculate.value', { symbol: '\\theta' }) })
      await v0.click()
      for (const key of '20') {
        await page.keyboard.type(key)
        await recorder.frame(1)
      }
      await theta.click()
      for (const key of '0.785') {
        await page.keyboard.type(key)
        await recorder.frame(1)
      }
      await expect(item.getByRole('status')).toContainText('R')
      await item.getByRole('status').scrollIntoViewIfNeeded()
      await recorder.frame(10)
      // The working goes into the note.
      await item.getByRole('button', { name: t('formulas.calculate.insert') }).click()
      await cursorAtEnd(homework)
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      await page.mouse.move(2, HEIGHT - 2)
      await recorder.frame(20)
      await recorder.save(locale, 'formulas', { width: 1000 })
    })

    test('plotting', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', {}, [[extra.tangentFile, extra.tangentNote]])
      await openFile(extra.tangentFile)
      const panel = editor(extra.tangentFile)
      await cursorAtEnd(extra.tangentFile)
      const plot = panel.locator('.cm-plot:not(.cm-plot-preview)')
      const svg = plot.locator('.cm-plot-figure > svg').first()
      await expect(svg).toBeVisible({ timeout: 20_000 })
      await page.mouse.move(2, HEIGHT - 2)
      const box = (await svg.boundingBox())!
      // The plot shows x from 0 to 2π and y from -1.5 to 1.5.
      const at = (a: number): [number, number] => [box.x + (a / (2 * Math.PI)) * box.width, box.y + ((1.5 - Math.sin(a)) / 3) * box.height]
      const recorder = await Recorder.start(await region(panel, plot))
      await recorder.frame(6)
      await glide(recorder, [box.x + box.width * 0.6, box.y + box.height * 0.95], at(0.6), 6)
      await recorder.frame(3)
      await page.mouse.down()
      for (let a = 0.6; a <= 5.4; a += 0.12) {
        await page.mouse.move(...at(a))
        await recorder.frame(1, 60)
      }
      await recorder.frame(4)
      for (let a = 5.4; a >= 2.2; a -= 0.16) {
        await page.mouse.move(...at(a))
        await recorder.frame(1, 60)
      }
      await page.mouse.up()
      await page.mouse.move(2, HEIGHT - 2)
      await recorder.frame(14)
      await recorder.save(locale, 'plotting', { fps: 10 })
    })

    test('plot-features', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', {}, [
        [extra.plotsFile, extra.plotsNote],
        [extra.meetFile, extra.meetNote]
      ])
      await openFile(extra.plotsFile)
      await cursorAtEnd(extra.plotsFile)
      // The intersections beside the region.
      await openBeside(extra.plotsFile, extra.meetFile)
      // Not by a click, which would keep a point of the plot in the middle of the note.
      await placeCursor(extra.meetFile, extra.meetNote.split('\n').length - 1)
      await expect(editor(extra.plotsFile).locator('.cm-plot-figure > svg').first()).toBeVisible({ timeout: 20_000 })
      const meet = editor(extra.meetFile).locator('.cm-plot:not(.cm-plot-preview)')
      await expect(meet.locator('.cm-plot-figure > svg').first()).toBeVisible({ timeout: 20_000 })
      await page.waitForTimeout(500)
      const box = (await meet.locator('.cm-plot-figure > svg').first().boundingBox())!
      const label = meet.locator('.cm-plot-label')
      // Down the plot at x = π/4, where the two lines meet, until the pointer is on them.
      const intersection = label.filter({ hasText: t('plot.mark.intersection') })
      for (let y = box.y + 4; y < box.y + box.height && !(await intersection.count()); y += 3) {
        await page.mouse.move(box.x + box.width / 8, y)
        await page.waitForTimeout(20)
      }
      await expect(label.locator('.katex')).toHaveCount(1, { timeout: 20_000 })
      // Kept with a click, and the pointer away, so that only the intersection is labelled.
      await page.mouse.down()
      await page.mouse.up()
      await expect(meet.locator('.cm-plot-label-pinned')).toHaveCount(1)
      await page.mouse.move(2, HEIGHT - 2)
      await expect(label).toHaveCount(1)
      const plotsBottom = (await editor(extra.plotsFile).locator('.cm-plot').first().boundingBox())!
      const meetBottom = (await meet.boundingBox())!
      const bottom = Math.max(plotsBottom.y + plotsBottom.height, meetBottom.y + meetBottom.height) + 16
      await shoot(locale, 'plot-features', { x: 0, y: 0, width: WIDTH, height: Math.min(bottom, HEIGHT) })
    })

    test('calculator', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', {}, [[extra.calculatorFile, extra.calculatorNote]])
      await openFile(extra.calculatorFile)
      await cursorAtEnd(extra.calculatorFile)
      await command('show-draft-calculator')
      const bar = page.locator('.drafts')
      const input = bar.locator('.calc-input')
      await expect(input).toBeFocused()
      const left = (await editor(extra.calculatorFile).boundingBox())!.x
      const recorder = await Recorder.start({ x: left, y: 0, width: WIDTH - left, height: HEIGHT })
      await recorder.frame(4)
      for (const line of ['sqrt(2 g * 20)', 'G M_earth / R_earth^2', '1/6 + 3/4']) {
        for (let i = 0; i < line.length; i += 2) {
          await page.keyboard.type(line.slice(i, i + 2))
          await recorder.frame(1, 60)
        }
        await recorder.frame(3)
        await page.keyboard.press('Enter')
        await recorder.frame(6)
      }
      // The first result into the note.
      await cursorAtEnd(extra.calculatorFile)
      const first = bar.locator('.calc-entry').first()
      await first.hover()
      await recorder.frame(4)
      await first.getByRole('button', { name: t('calc.insert') }).click()
      await cursorAtEnd(extra.calculatorFile)
      await page.keyboard.press('Enter')
      await page.keyboard.press('Enter')
      await page.mouse.move(left + 40, HEIGHT - 40)
      await recorder.frame(18)
      await recorder.save(locale, 'calculator', { width: 900 })
    })

    test('constants', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', {}, [[extra.constantsFile, extra.constantsNote]])
      await openFile(extra.constantsFile)
      await cursorAtEnd(extra.constantsFile)
      await command('show-constants')
      const panel = page.locator('.constant-panel')
      const search = panel.getByRole('searchbox')
      await search.fill('planck')
      await panel.locator('[data-constant="planck"]').getByRole('button', { name: /^Insert|^插入/ }).first().click()
      await cursorAtEnd(extra.constantsFile)
      await page.keyboard.type(locale === 'en' ? ', ' : '，')
      await search.fill(locale === 'en' ? 'speed of light' : '光速')
      await search.press('Enter')
      // A wavelength, and the energy worked out from the constants given.
      const file = path.join(workspace, extra.constantsFile)
      await expect.poll(() => fs.readFile(file, 'utf8')).toContain('299792458')
      const lambda = locale === 'en' ? ', and $\\lambda = 500\\,\\mathrm{nm}$.\n\n$$\nE = \\frac{h c}{\\lambda}\n$$\n' : '，$\\lambda = 500\\,\\mathrm{nm}$。\n\n$$\nE = \\frac{h c}{\\lambda}\n$$\n'
      await editor(extra.constantsFile)
        .locator('.cm-content')
        .evaluate((content, text) => {
          const view = (content as unknown as { cmTile: { root: { view: import('@codemirror/view').EditorView } } }).cmTile.root.view
          view.dispatch({ changes: { from: view.state.doc.length, insert: text } })
        }, lambda)
      await expect.poll(() => fs.readFile(file, 'utf8')).toContain('\\lambda}')
      const lines = (await fs.readFile(file, 'utf8')).split('\n')
      await placeCursor(extra.constantsFile, lines.findIndex((l) => l.startsWith('E = ')))
      await command('evaluate-math')
      await expect.poll(() => fs.readFile(file, 'utf8'), { timeout: 20_000 }).not.toContain('{\\lambda}\n$$')
      await search.fill('')
      await cursorAtEnd(extra.constantsFile)
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'constants', { x: 0, y: 0, width: WIDTH, height: 560 })
    })

    test('symbolic', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', { pythonPath: PYTHON }, [[extra.symbolicFile, extra.symbolicNote]])
      await openFile(extra.symbolicFile)
      const file = extra.symbolicFile
      const note = extra.symbolicNote
      // From the bottom up, so that what is written does not move the lines still to do.
      await commandOnLine(file, lineOf(note, '$\\cos x$'), 'symbolic-series')
        .catch(() => undefined)
      const picker = page.locator('.symbol-picker')
      if (await picker.isVisible()) {
        await picker.getByRole('button', { name: t('symbolic.pick.go') }).click()
        await expect.poll(() => fs.readFile(path.join(workspace, file), 'utf8'), { timeout: 30_000 }).toContain('O\\left')
      }
      await commandOnLine(file, lineOf(note, 'e^{-x}'), 'symbolic-integrate')
      await commandOnLine(file, lineOf(note, 'A^{-1}'), 'symbolic-simplify')
      await commandOnLine(file, lineOf(note, `$A = ${MATRIX}$`), 'symbolic-eigen')
      await cursorAtEnd(file)
      await page.mouse.move(2, HEIGHT - 2)
      const content = (await editor(file).locator('.cm-content').boundingBox())!
      const panelBox = (await editor(file).boundingBox())!
      await shoot(locale, 'symbolic', { x: panelBox.x, y: panelBox.y, width: Math.min(panelBox.width, content.x - panelBox.x + 720), height: content.y + content.height - panelBox.y })
    })

    test('upper-math', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', { pythonPath: PYTHON }, [
        [extra.complexFile, extra.complexNote],
        [extra.algebraFile, extra.algebraNote]
      ])
      await openFile(extra.complexFile)
      const complex = extra.complexFile
      await commandOnLine(complex, lineOf(extra.complexNote, 'z(z - 1)'), 'symbolic-series').catch(() => undefined)
      const picker = page.locator('.symbol-picker')
      if (await picker.isVisible()) {
        await picker.getByRole('textbox').first().fill('1')
        await picker.getByRole('button', { name: t('symbolic.pick.go') }).click()
        await expect.poll(() => fs.readFile(path.join(workspace, complex), 'utf8'), { timeout: 30_000 }).toContain('O\\left')
      }
      await commandOnLine(complex, lineOf(extra.complexNote, 'Res'), 'symbolic-simplify')
      await cursorAtEnd(complex)
      await expect(editor(complex).locator('.cm-plot-figure > svg').first()).toBeVisible({ timeout: 20_000 })
      // The group theory beside it.
      await openBeside(extra.complexFile, extra.algebraFile)
      const algebra = extra.algebraFile
      await commandOnLine(algebra, lineOf(extra.algebraNote, '$S_3$'), 'cayley-table')
      await cursorAtEnd(algebra)
      await editor(algebra).locator('.cm-scroller').evaluate((scroller) => scroller.scrollTo(0, 0))
      await editor(complex).locator('.cm-scroller').evaluate((scroller) => scroller.scrollTo(0, 0))
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'upper-math')
    })

    test('completion', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', {}, [[extra.completionFile, 'import numpy as np\n\nt = np.']])
      await openFile('code', 'fit.py')
      const panel = editor(extra.completionFile)
      await cursorAtEnd(extra.completionFile)
      await page.keyboard.type('linsp')
      await expect(page.locator('.cm-completionInfo')).toContainText('linspace', { timeout: 60_000 })
      await page.waitForTimeout(800)
      const box = (await panel.boundingBox())!
      await shoot(locale, 'completion', { ...box, width: 820, height: 320 })
    })

    test('link-preview', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', { linkPreview: 'hover' }, [[extra.previewFile, extra.previewNote]])
      await openFile(extra.previewFile)
      const panel = editor(extra.previewFile)
      await cursorAtEnd(extra.previewFile)
      await panel.locator('.cm-wikilink').first().hover()
      const preview = page.locator('.link-preview')
      await expect(preview.locator('.cm-line').first()).toBeVisible({ timeout: 20_000 })
      await page.waitForTimeout(600)
      const box = (await panel.boundingBox())!
      await shoot(locale, 'link-preview', { ...box, height: 560 })
    })

    test('balance', async () => {
      const extra = EXTRA[locale]
      await start(locale, 'light', {}, [[extra.balanceFile, extra.balanceNote]])
      await openFile(extra.balanceFile)
      const panel = editor(extra.balanceFile)
      await cursorAtEnd(extra.balanceFile)
      const flagged = panel.locator('.cm-math-flagged')
      await expect(flagged).toHaveCount(1, { timeout: 20_000 })
      await page.mouse.move(2, HEIGHT - 2)
      const recorder = await noteRecorder(extra.balanceFile, 430)
      await recorder.frame(6)
      await placeCursor(extra.balanceFile, lineOf(extra.balanceNote, 'C3H8'), 2)
      await recorder.frame(3)
      const mark = panel.locator('.cm-lintRange-warning').first()
      await expect(mark).toBeVisible()
      await mark.hover()
      const tooltip = page.locator('.cm-tooltip-lint')
      await recorder.includeDiagnostic()
      await recorder.frame(14, 400)
      // A screenshot takes the tooltip away: the pointer goes on the mark again for the button.
      await page.mouse.move(2, HEIGHT - 2)
      await mark.hover()
      await expect(tooltip).toBeVisible()
      await tooltip.locator('.cm-diagnosticAction').first().evaluate((button) => (button as HTMLElement).click())
      await page.mouse.move(2, HEIGHT - 2)
      await recorder.frame(6)
      await cursorAtEnd(extra.balanceFile)
      await expect(flagged).toHaveCount(0)
      await recorder.frame(16)
      await recorder.save(locale, 'balance')
    })

    test('chemistry', async () => {
      await start(locale)
      await openFile(sample.chemistryFile)
      const panel = editor(sample.chemistryFile)
      await cursorAtEnd(sample.chemistryFile)
      await command('show-chemistry')
      await page.locator('.chemistry-panel .chem-search').fill('Fe')
      await expect(panel.locator('.cm-math-flagged')).toHaveCount(1, { timeout: 20_000 })
      await page.getByRole('button', { name: t('titleBar.hideSidebar') }).click()
      await page.getByRole('button', { name: t('chem.openTable') }).click()
      await expect(page.locator('.periodic-cell[data-symbol="Fe"]')).toHaveAttribute('aria-pressed', 'true')
      await page.getByRole('button', { name: t('chem.pin') }).click()
      await page.locator('.periodic-cell[data-symbol="Cu"]').click()
      await expect(page.locator('.chem-comparison strong')).toHaveText(['Fe', 'Cu'])
      await page.mouse.move(2, HEIGHT - 2)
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
      await startReport('graph', 1420, 1000)
      await openFile(demo.report)
      await openBeside(demo.report, 'range.py')
      await editor('range.py').locator('.cm-content').click()
      await page.keyboard.press(`${modifier}+Enter`)
      const output = page.locator('.output-panel .output-body')
      await expect(output).toContainText('0.815 s', { timeout: 20_000 })
      await expect(output).toContainText('1.412 s')
      await page.mouse.move(2, 2)
      await shoot(locale, 'code')
    })

    test('functions', async () => {
      await start(locale)
      await openFile('code', 'projectile.py')
      await command('show-functions')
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

    // The pictures of the subject pages in docs/.

    test('equations', async () => {
      const docs = DOCS[locale]
      await start(locale, 'light', {}, [[docs.equationsFile, docs.equationsNote]])
      await openFile(docs.equationsFile)
      const panel = editor(docs.equationsFile)
      await cursorAtEnd(docs.equationsFile)
      await expect(panel.locator('.katex .tag, .cm-math-tag, .eqn-num').first()).toBeVisible({ timeout: 20_000 }).catch(() => undefined)
      await page.mouse.move(2, HEIGHT - 2)
      const box = (await panel.boundingBox())!
      const content = (await panel.locator('.cm-content').boundingBox())!
      await shoot(locale, 'equations', { x: box.x, y: box.y, width: box.width, height: Math.min(content.y + content.height - box.y + 8, HEIGHT - box.y) })
    })

    test('variables', async () => {
      const docs = DOCS[locale]
      await start(locale, 'light', { pythonPath: PYTHON }, [[docs.variablesFile, docs.variablesNote]])
      await openFile(docs.variablesFile)
      await cursorAtEnd(docs.variablesFile)
      await command('show-variables')
      const panel = page.locator('.variables-panel')
      await expect(panel.locator('.variables-item[data-name="b"]')).toBeVisible({ timeout: 20_000 })
      await page.waitForTimeout(1500)
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'variables', { x: 0, y: 0, width: WIDTH, height: 640 })
    })

    test('units', async () => {
      const docs = DOCS[locale]
      await start(locale, 'light', {}, [[docs.unitsFile, docs.unitsNote]])
      await openFile(docs.unitsFile)
      const panel = editor(docs.unitsFile)
      await cursorAtEnd(docs.unitsFile)
      await expect(panel.locator('.cm-math-flagged')).toHaveCount(1, { timeout: 20_000 })
      await placeCursor(docs.unitsFile, lineOf(docs.unitsNote, '\\frac{1}{2} m v^2'))
      const mark = panel.locator('.cm-lintRange-error, .cm-lintRange-warning').first()
      await expect(mark).toBeVisible()
      const box = (await panel.boundingBox())!
      // A screenshot of part of the window takes the tooltip away: take the window, then cut it.
      const full = path.join(os.tmpdir(), `units-${locale}.png`)
      await mark.hover()
      await expect(page.locator('.cm-tooltip-lint')).toBeVisible()
      await page.waitForTimeout(400)
      await page.screenshot({ path: full })
      const clip = { x: box.x, y: box.y, width: box.width, height: 400 }
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', full, '-vf', `crop=${[clip.width, clip.height, clip.x, clip.y].map((n) => Math.round(n * SCALE)).join(':')}`, path.join(ROOT, 'docs', 'images', locale, 'units.png')])
    })

    test('lagrangian', async () => {
      const docs = DOCS[locale]
      await start(locale, 'light', { pythonPath: PYTHON }, [[docs.lagrangianFile, docs.lagrangianNote]])
      await openFile(docs.lagrangianFile)
      const file = docs.lagrangianFile
      const read = (): Promise<string> => fs.readFile(path.join(workspace, file), 'utf8')
      const line = lineOf(docs.lagrangianNote, 'L = ')
      let before = await read()
      await placeCursor(file, line)
      await command('symbolic-hamilton')
      await expect.poll(read, { timeout: 60_000 }).not.toBe(before)
      before = await read()
      await placeCursor(file, line)
      await command('symbolic-lagrange')
      await expect.poll(read, { timeout: 60_000 }).not.toBe(before)
      await cursorAtEnd(file)
      await expect(editor(file).locator('.cm-plot-figure > svg').first()).toBeVisible({ timeout: 20_000 })
      await editor(file).locator('.cm-scroller').evaluate((scroller) => scroller.scrollTo(0, 0))
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'lagrangian')
    })

    test('focus mode', async () => {
      await start(locale, 'light', { focusMode: true })
      await openFile(sample.physics, sample.homeworkFile)
      await cursorAtEnd(homework)
      await placeCursor(homework, lineOf(sample.homework, '$y = v_0'))
      await expect(editor(homework).locator('.cm-focus-dim').first()).toBeAttached()
      await editor(homework).locator('.cm-scroller').evaluate((scroller) => scroller.scrollTo(0, 0))
      await page.waitForTimeout(800)
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'focus-mode')
    })

    test('table editing', async () => {
      const docs = DOCS[locale]
      await start(locale, 'light', {}, [[docs.tableFile, docs.tableNote]])
      await openFile(docs.tableFile)
      const panel = editor(docs.tableFile)
      await panel.getByText('last line').click()
      const table = panel.locator('.cm-table-preview table')
      await expect(table).toBeVisible({ timeout: 20_000 })
      await table.locator('tr').nth(2).locator('td').nth(3).click()
      await expect(panel.locator('.cm-table-cell-active .cm-content')).toBeFocused()
      await page.keyboard.type('10.0')
      await page.mouse.move(2, HEIGHT - 2)
      const box = (await panel.boundingBox())!
      await shoot(locale, 'table-editing', { x: box.x, y: box.y, width: Math.min(box.width, 900), height: 360 })
    })

    test('command palette', async () => {
      await start(locale)
      await openFile(sample.physics, sample.homeworkFile)
      await cursorAtEnd(homework)
      await command('command-palette')
      const palette = page.getByRole('dialog', { name: /Command Palette|命令面板/ })
      await palette.getByRole('combobox').fill(DOCS[locale].palette)
      await expect(palette.getByRole('option').first()).toBeVisible()
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'command-palette', { x: 0, y: 0, width: WIDTH, height: 520 })
    })

    test('problems', async () => {
      const docs = DOCS[locale]
      await start(locale, 'light', {}, [[docs.problemsFile, docs.problemsNote]])
      await openFile(docs.problemsFile)
      await cursorAtEnd(docs.problemsFile)
      await command('show-problems')
      const items = page.locator('.problems-panel .problem-item')
      await expect(items).toHaveCount(4, { timeout: 30_000 }).catch(() => undefined)
      await expect(items.first()).toBeVisible()
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'problems', { x: 0, y: 0, width: WIDTH, height: 600 })
    })

    test('notebook outline', async () => {
      await start(locale)
      await openFile('code', 'lab3.ipynb')
      await expect(page.locator('.nb-kernel-state')).toBeVisible({ timeout: 20_000 })
      await command('show-outline')
      await page.waitForTimeout(800)
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'notebook-outline')
    })

    test('exercises', async () => {
      const docs = DOCS[locale]
      await start(locale, 'light', {}, [[docs.exercisesFile, docs.exercisesNote]])
      await openFile(docs.exercisesFile)
      await cursorAtEnd(docs.exercisesFile)
      await page.waitForTimeout(1000)
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'exercises', { x: 0, y: 0, width: WIDTH, height: 480 })
    })

    test('timer', async () => {
      await start(locale)
      await openFile(sample.physics, sample.homeworkFile)
      await cursorAtEnd(homework)
      await command('show-timer')
      const panel = page.locator('.timer-panel')
      await expect(panel).toBeVisible()
      // A stopwatch going in the status bar, and a pomodoro under way in the panel.
      await panel.getByRole('tab', { name: t('timer.stopwatch') }).click()
      await panel.getByRole('button', { name: t('timer.start') }).click()
      await panel.getByRole('tab', { name: t('timer.pomodoro') }).click()
      await panel.getByRole('button', { name: t('timer.start') }).click()
      await expect(page.locator('.status-bar .status-timer[data-kind="pomodoro"]')).toBeVisible()
      await page.waitForTimeout(3200)
      await page.mouse.move(2, HEIGHT - 2)
      await shoot(locale, 'timer')
    })
  })
}
