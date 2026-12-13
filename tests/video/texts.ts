import type { Locale } from '../../src/shared/i18n'

/** What the video says and the coursework it shows, in each language. */
export interface Texts {
  /** The name of the folder the app is opened on. */
  folder: string
  snippetsFile: string
  snippets: string
  homeworkFile: string
  homework: string
  /** What is typed into the search box of the formula library to find the range of a projectile. */
  formulaSearch: string
  tangentFile: string
  tangent: string
  symbolicFile: string
  symbolic: string
  balanceFile: string
  balance: string
  mechanismFile: string
  mechanism: string
  code: string
  captions: {
    snippets: string
    checking: string
    formulas: string
    plotting: string
    symbolic: string
    balance: string
    mechanism: string
    code: string
    functions: string
    pdf: string
  }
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

const HOMEWORK = (given: string, problem: string, lands: string, tip: string): string =>
  [
    '> [!given]',
    `> ${given}`,
    '',
    `## ${problem}`,
    '',
    lands,
    '',
    '$$',
    't_f = \\frac{2 v_0 \\sin\\theta}{g}',
    '$$',
    '',
    '$$',
    'R = v_0 \\cos\\theta\\, t_f = \\frac{2 v_0^2 \\sin\\theta \\cos\\theta}{g} = \\frac{v_0^2 \\sin\\theta}{g}',
    '$$',
    '',
    `> [!tip] ${tip}`,
    '',
    ''
  ].join('\n')

const PROJECTILE_PY = (doc: { range: string[]; flight: string; run: string }): string =>
  [
    'import math',
    '',
    'G = 9.8',
    '',
    '',
    'def flight_time(v0: float, theta: float, g: float = G) -> float:',
    `    r"""${doc.flight}"""`,
    '    return 2 * v0 * math.sin(theta) / g',
    '',
    '',
    'def projectile_range(v0: float, theta: float, g: float = G) -> float:',
    ...doc.range,
    '    return v0 ** 2 * math.sin(2 * theta) / g',
    '',
    '',
    'for degrees in (15, 30, 45, 60, 75):',
    '    theta = math.radians(degrees)',
    `    print(f"${doc.run}")`,
    ''
  ].join('\n')

const MATRIX = '\\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}'

const SYMBOLIC = (integral: string, series: string, matrix: string, and: string): string =>
  [
    `## ${integral}`,
    '',
    '$$',
    '\\int_0^\\infty x^2 e^{-x}\\, dx =',
    '$$',
    '',
    `## ${series}`,
    '',
    '$$',
    '\\sum_{n=1}^{\\infty} \\frac{1}{n^2} =',
    '$$',
    '',
    `## ${matrix}`,
    '',
    `$A = ${MATRIX}$${and}$A^{-1} =$`,
    '',
    ''
  ].join('\n')

export const TEXTS: Record<Locale, Texts> = {
  en: {
    folder: 'Coursework',
    snippetsFile: 'Work and energy.md',
    snippets: 'The kinetic energy of a particle is ',
    homeworkFile: 'HW 5 - Projectile motion.md',
    homework: HOMEWORK(
      'A ball leaves level ground at speed $v_0$ and angle $\\theta$ above the horizontal. Ignore air resistance.',
      'Problem 1: range',
      'The ball lands when $y = v_0 \\sin\\theta\\, t - \\frac{1}{2} g t^2 = 0$:',
      'The range is greatest at $\\theta = 45^\\circ$.'
    ),
    formulaSearch: 'range',
    tangentFile: 'Tangent.md',
    tangent: ['Drag $T$ along the curve: the tangent and the area follow it.', '', ...TANGENT_PLOT, '', ''].join('\n'),
    symbolicFile: 'Worked out.md',
    symbolic: SYMBOLIC('An integral', 'A series', 'A matrix', ', so '),
    balanceFile: 'Combustion.md',
    balance: ['Propane burns in air:', '', '$$', '\\ce{C3H8 + O2 -> CO2 + H2O}', '$$', '', ''].join('\n'),
    mechanismFile: 'Substitution.md',
    mechanism: ['Hydroxide attacks the carbon from the back as bromide leaves, in one step:', '', '![[SN2.ket|420]]', '', ''].join('\n'),
    code: PROJECTILE_PY({
      flight: 'The time a projectile is in the air over level ground.',
      range: [
        '    r"""The range of a projectile over level ground.',
        '',
        '    $R = \\frac{v_0^2 \\sin 2\\theta}{g}$',
        '',
        '    Args:',
        '        v0: launch speed, m/s',
        '        theta: launch angle, radians',
        '    """'
      ],
      run: '{degrees:>2}°: range {projectile_range(20, theta):4.1f} m'
    }),
    captions: {
      snippets: 'Type formulas as fast as you think',
      checking: 'Every step of a derivation is checked as you write',
      formulas: '600+ formulas: fill in the values, get the result',
      plotting: 'Plot by writing formulas, then drag',
      symbolic: 'Integrals, series and matrices, worked out in place',
      balance: 'Chemical equations, balanced in a click',
      mechanism: 'Structures and mechanisms live in the same note',
      code: 'Run Python and C++ right beside your notes',
      functions: 'Find any function you wrote, formula and all',
      pdf: 'Then hand in a clean PDF'
    }
  },
  'zh-CN': {
    folder: '课程',
    snippetsFile: '功和能.md',
    snippets: '质点的动能 ',
    homeworkFile: '作业 5 - 抛体运动.md',
    homework: HOMEWORK(
      '小球以速率 $v_0$、仰角 $\\theta$ 从水平地面抛出，不计空气阻力。',
      '第 1 题：射程',
      '落地时 $y = v_0 \\sin\\theta\\, t - \\frac{1}{2} g t^2 = 0$，得',
      '仰角 $\\theta = 45^\\circ$ 时射程最大。'
    ),
    formulaSearch: '射程',
    tangentFile: '切线.md',
    tangent: ['沿曲线拖动 $T$：切线和面积跟着变。', '', ...TANGENT_PLOT, '', ''].join('\n'),
    symbolicFile: '算出结果.md',
    symbolic: SYMBOLIC('积分', '级数', '矩阵', '，'),
    balanceFile: '燃烧.md',
    balance: ['丙烷在空气中燃烧：', '', '$$', '\\ce{C3H8 + O2 -> CO2 + H2O}', '$$', '', ''].join('\n'),
    mechanismFile: '亲核取代.md',
    mechanism: ['氢氧根从背面进攻碳，溴离子同时离去，一步完成：', '', '![[SN2.ket|420]]', '', ''].join('\n'),
    code: PROJECTILE_PY({
      flight: '水平地面上抛体在空中的时间。',
      range: [
        '    r"""水平地面上抛体的射程。',
        '',
        '    $R = \\frac{v_0^2 \\sin 2\\theta}{g}$',
        '',
        '    Args:',
        '        v0: 初速率，m/s',
        '        theta: 仰角，弧度',
        '    """'
      ],
      run: '{degrees:>2}°：射程 {projectile_range(20, theta):4.1f} m'
    }),
    captions: {
      snippets: '公式打得和想得一样快',
      checking: '推导的每一步，边写边帮你核对',
      formulas: '六百多条公式，填上数值就出结果',
      plotting: '用写公式的方式画图，拖一拖就动',
      symbolic: '积分、级数、矩阵，精确结果就地写回',
      balance: '化学方程式，点一下就配平',
      mechanism: '结构式和反应机理，也在同一份笔记里',
      code: '笔记旁边，直接运行 Python 和 C++',
      functions: '写过的函数，连同公式一搜就到',
      pdf: '最后，交一份干净的 PDF'
    }
  }
}
