import { describe, expect, it } from 'vitest'
import { checkMath, rangesIn } from '../../src/shared/check/steps'
import type { Finding, MathItem } from '../../src/shared/check/steps'
import { splitMath } from '../../src/shared/check/structure'

/** Math items from LaTeX strings, one after another in the same section, at made-up offsets. */
function items(...latex: (string | Partial<MathItem> & { latex: string })[]): MathItem[] {
  let from = 0
  return latex.map((entry) => {
    const item = typeof entry === 'string' ? { latex: entry } : entry
    const made: MathItem = { from, section: 1, given: false, ignored: false, display: true, ...item }
    from += item.latex.length + 10
    return made
  })
}

/** The text each finding marks, with its kind. */
function marked(list: MathItem[]): string[] {
  const findings = checkMath(list)
  return findings.map((finding: Finding) => {
    const item = [...list].reverse().find((candidate) => candidate.from <= finding.from) as MathItem
    return `${finding.kind}: ${item.latex.slice(finding.from - item.from, finding.to - item.from).trim()}`
  })
}

describe('splitting math into statements', () => {
  it('splits chains, implications and separators', () => {
    const { statements, links } = splitMath('a = b + c = d \\quad\\Rightarrow\\quad x = 2, \\quad y \\le 3')
    expect(statements.map((statement) => statement.sides.map((side) => side.text.trim()))).toEqual([
      ['a', 'b + c', 'd'],
      ['x', '2'],
      ['y', '3']
    ])
    expect(links).toEqual(['implies', 'none'])
  })

  it('goes on with a line of an aligned block that starts with a relation', () => {
    const { statements } = splitMath('\\begin{aligned} x &= a + a \\\\ &= 2a \\\\ y &= 3 \\end{aligned}')
    expect(statements.map((statement) => statement.sides.map((side) => side.text.trim()))).toEqual([
      ['x', 'a + a', '2a'],
      ['y', '3']
    ])
  })

  it('sees through boxes, crossing out, braces with notes and equation labels', () => {
    const { statements } = splitMath(
      '\\boxed{v = \\frac{\\cancel{m} l}{r}} = \\underbrace{0}_{\\text{parallel}} \\tag{1}'
    )
    expect(statements[0].sides.map((side) => side.text.replace(/\s+/g, ' ').trim())).toEqual(['v', '\\frac{ m l}{r}', '0'])
  })

  it('reads crossed-out factors as they are', () => {
    expect(checkMath(items('a = \\frac{\\cancel{m} v^2}{\\cancel{m} R} = \\frac{v^2}{R}'))).toEqual([])
  })

  it('reads := as a definition and a starting relation as going on', () => {
    const { statements } = splitMath('= k := 2')
    expect(statements[0].continues).toBe(true)
    expect(statements[0].relations).toEqual(['=', ':='])
  })
})

describe('checking steps', () => {
  it('passes correct working (Morin 7.15, Problem 13.3)', () => {
    expect(
      marked(
        items(
          '\\frac12 m v_0^2 = \\frac{(m v_0 b)^2}{2 m r_{min}^2} - \\frac{GMm}{r_{min}} = \\frac{m^2 v_0^2 b^2}{2 m r_{min}^2} - \\frac{GMm}{r_{min}} = m\\left(\\frac{v_0^2 b^2}{2 r_{min}^2} - \\frac{GM}{r_{min}}\\right)',
          'r_{min} = \\frac{-2GM + \\sqrt{4G^2M^2 + 4v_0^4 b^2}}{2 v_0^2} = \\frac{-GM + \\sqrt{G^2M^2 + v_0^4b^2}}{v_0^2}'
        )
      )
    ).toEqual([])
  })

  it('marks a step that is wrong, with the side after it', () => {
    expect(marked(items('r = \\frac{-2GM + \\sqrt{4G^2M^2 + 4v_0^4 b^2}}{2 v_0^2} = \\frac{-GM + \\sqrt{G^2M^2 + v_0^2b^2}}{v_0^2}'))).toEqual([
      'unequal: \\frac{-GM + \\sqrt{G^2M^2 + v_0^2b^2}}{v_0^2}'
    ])
  })

  it('does not check the first relation, which states a law', () => {
    expect(marked(items('T - m_1 g = m_1 a_1', 'E = T + U'))).toEqual([])
  })

  it('checks a line that goes on from the line before', () => {
    expect(marked(items('\\begin{aligned} d &= \\frac{k \\varepsilon}{\\varepsilon^2 - 1} - \\frac{k}{\\varepsilon^2-1} \\\\ &= \\frac{k}{\\varepsilon + 1} \\\\ &= \\frac{k}{\\varepsilon - 1} \\end{aligned}'))).toEqual([
      'unequal: \\frac{k}{\\varepsilon - 1}'
    ])
  })

  it('uses definitions from earlier in the section (Morin 7.15 (b))', () => {
    const list = items(
      'k = \\frac{L^2}{m\\alpha}',
      '\\alpha = GMm',
      'L = m v_0 b',
      'd = \\frac{k}{\\varepsilon + 1} = \\frac{\\frac{L^2}{m\\alpha}}{\\varepsilon + 1} = \\frac{v_0^2 b^2}{GM(\\varepsilon+1)}'
    )
    expect(marked(list).filter((line) => line.startsWith('unequal'))).toEqual([])
  })

  it('reads a symbol before brackets as a function when that is what makes the step right', () => {
    expect(marked(items('G = -(0 - 0) + n F(n-1) = n F(n-1)', 'P = m(v + u) = mv + mu'))).toEqual([])
  })

  it('works out integrals with limits (Problem 12.7)', () => {
    expect(
      marked(items('R = \\frac{\\int_0^1 (1-2x)^2 \\, dx}{\\int_0^1 (x-x^2)^2 \\, dx} = \\frac{\\frac13}{\\frac1{30}} = 10'))
    ).toEqual([])
    expect(marked(items('R = \\int_0^1 (1-2x)^2 \\, dx = \\frac12'))).toEqual(['unequal: \\frac12'])
  })

  it('allows for the digits written in a rounded result', () => {
    expect(marked(items('T = \\left(\\frac12\\right)^{3/2} \\cdot 3.16 = 1.117', 'T = \\left(\\frac12\\right)^{3/2} \\cdot 3.16 \\approx 1.12'))).toEqual([])
    expect(marked(items('T = \\left(\\frac12\\right)^{3/2} \\cdot 3.16 = 1.17'))).toEqual(['unequal: 1.17'])
  })

  it('says when a step only holds for positive values', () => {
    const findings = checkMath(items('y = \\sqrt{x^2} = x'))
    expect(findings).toMatchObject([{ kind: 'negative', names: ['x'] }])
    // With x > 0 written before, nothing is said.
    expect(checkMath(items('x > 0', 'y = \\sqrt{x^2} = x'))).toEqual([])
  })

  it('passes over what numbers cannot stand in for', () => {
    expect(
      marked(
        items(
          'S = \\sin x = x - \\frac{x^3}{3!} + \\cdots',
          '\\langle Mx, x \\rangle = \\sum_{j=1}^n \\lambda_j |c_j|^2',
          'M v = (M + dm)(v + dv) + (-dm)(v - u) = Mv + M dv + v dm + u dm'
        )
      )
    ).toEqual([])
  })

  it('leaves alone math marked not to be checked, and given values', () => {
    expect(marked(items({ latex: 'a = 2 = 3', ignored: true }, { latex: 'b = 2 = 3', given: true }))).toEqual([])
  })
})

describe('checking implications', () => {
  it('checks that a solution makes the equation before it hold (Problem 3.5)', () => {
    expect(marked(items('\\frac{T}{m} - g = -8\\frac{T}{m} + 4g \\Rightarrow \\frac{T}{m} = \\frac59 g'))).toEqual([])
    expect(marked(items('t - g = -8 t + 4g \\Rightarrow t = \\frac49 g'))).toEqual(['not-implied: t = \\frac49 g'])
  })

  it('checks an equation that follows from another', () => {
    expect(marked(items('m\\frac{v_0^2}{R} = \\frac{GMm}{R^2} \\Rightarrow v_0^2 = \\frac{GM}{R}'))).toEqual([])
    expect(marked(items('m\\frac{v_0^2}{R} = \\frac{GMm}{R^2} \\Rightarrow v_0^2 = \\frac{GM}{R^2}'))).toEqual([
      'not-implied: v_0^2 = \\frac{GM}{R^2}'
    ])
  })

  it('finds dividing by what may be negative (Morin 2.20)', () => {
    const findings = checkMath(
      items('(\\mu+1)\\cos\\beta \\le (\\mu-1)\\sin\\beta \\Rightarrow \\frac{\\mu+1}{\\mu-1} \\le \\tan\\beta')
    )
    expect(findings).toHaveLength(1)
    expect(findings[0].kind === 'negative' || findings[0].kind === 'not-implied').toBe(true)
    // In the case μ > 1, with angles between 0 and π/2, it follows.
    expect(
      checkMath(items('\\mu > 1', '0 < \\beta < \\frac{\\pi}{2}', '(\\mu+1)\\cos\\beta \\le (\\mu-1)\\sin\\beta \\Rightarrow \\frac{\\mu+1}{\\mu-1} \\le \\tan\\beta'))
    ).toEqual([])
  })
})

describe('definitions', () => {
  it('suggests marking a symbol that later math uses as a definition', () => {
    expect(marked(items('k = \\frac{L^2}{m\\alpha}', 'r = \\frac{k}{2}'))).toEqual(['definition: ='])
    // Not when it is already marked, or never used again.
    expect(marked(items('k := \\frac{L^2}{m\\alpha}', 'r = \\frac{k}{2}'))).toEqual([])
    expect(marked(items('k = \\frac{L^2}{m\\alpha}'))).toEqual([])
  })
})

describe('values given as approximately so', () => {
  it('uses a number given with \\approx, as closely as it is written', () => {
    expect(marked(items('g \\approx 9.8', 'F = m g = 9.8 m'))).toEqual([])
    expect(marked(items('g \\approx 9.8', 'F = m g = 10.5 m'))).toEqual(['unequal: 10.5 m'])
    // Not exact: a step that holds to the digits written is not marked.
    expect(marked(items('x \\approx 1.414', 'y = x^2 = 2'))).toEqual([])
    // As closely as the approximate value it uses: 1.4^2 is 1.96.
    expect(marked(items('x \\approx 1.4', 'y = x^2 = 2'))).toEqual([])
    expect(marked(items('x \\approx 1.4', 'y = x^2 = 3'))).toEqual(['unequal: 3'])
  })

  it('takes no fact from an approximation between expressions', () => {
    expect(marked(items('s \\approx \\theta', 'y = s^2 = 3\\theta'))).toEqual([])
  })
})

describe('assumptions', () => {
  it('reads ranges', () => {
    expect(rangesIn('m, M > 0')).toEqual(
      new Map([
        ['m', { min: 0 }],
        ['M', { min: 0 }]
      ])
    )
    expect(rangesIn('0 < \\theta < \\frac{\\pi}{2}')?.get('\\theta')).toEqual({ min: 0, max: Math.PI / 2 })
    expect(rangesIn('\\mu \\ge 1')?.get('\\mu')).toEqual({ min: 1, minClosed: true })
    expect(rangesIn('x \\in (0, \\pi)')?.get('x')).toEqual({ min: 0, max: Math.PI })
    expect(rangesIn('a < b')).toBeNull()
  })
})

describe('homework written by hand, typed in as it was written', () => {
  // Correct working from problem sets: none of it may be marked.
  const sets: Record<string, string[]> = {
    'pulleys (S03P05)': [
      'T - mg = m a_1',
      'S_3 - 2mg = 2m a_2',
      '4T - S_3 = 0',
      'a_1 = -4 a_2',
      '4T - 2mg = 2m a_2 \\Rightarrow a_2 = \\frac{4T - 2mg}{2m} = \\frac{2T}{m} - g',
      'a_1 = \\frac{T - mg}{m} = \\frac{T}{m} - g',
      '\\frac{T}{m} - g = -4\\left(2\\frac{T}{m} - g\\right) \\Rightarrow \\frac{T}{m} - g = -8\\frac{T}{m} + 4g \\Rightarrow 9\\frac{T}{m} = 5g \\Rightarrow \\frac{T}{m} = \\frac59 g',
      'a_1 = \\frac{T}{m} - g = \\frac59 g - g = -\\frac49 g',
      'a_2 = \\frac{2T}{m} - g = \\frac{10}{9} g - g = \\frac19 g'
    ],
    'cylinders (S03P07)': [
      'F - F_{RL} - \\frac12 F_{ML} = ma',
      '\\frac12 F_{LM} - \\frac12 F_{RM} = ma',
      '\\frac{\\sqrt3}{2} F_{LM} + \\frac{\\sqrt3}{2} F_{RM} = mg',
      'F = 3ma',
      '\\sqrt3 F_{LM} = \\sqrt3 ma + mg \\Rightarrow F_{LM} = ma + \\frac{\\sqrt3}{3} mg',
      'F_{RL} = F - \\frac32 ma - \\frac{\\sqrt3}{6} mg = \\frac32 ma - \\frac{\\sqrt3}{6} mg'
    ],
    'a year falling into the sun (13.2)': [
      'a = \\frac{L^2}{m\\alpha} \\cdot \\left(-\\frac{m\\alpha^2}{2EL^2}\\right) = -\\frac{\\alpha}{2E}',
      "T' = \\left(\\frac12\\right)^{\\frac32} \\cdot 3.16\\times10^7 \\approx 11172287.1427"
    ],
    'a thrust (13.4)': [
      'v_0^2 = \\frac{GM}{R}',
      'L = mRv_0',
      '\\alpha = GMm',
      'E = \\frac12 m (f v_0)^2 - \\frac{GMm}{R} = \\frac12 m f^2 \\frac{GM}{R} - \\frac{GMm}{R} = \\left(\\frac12 f^2 - 1\\right)\\frac{GMm}{R}',
      'k = \\frac{L^2}{m\\alpha} = \\frac{m^2R^2v_0^2}{m \\cdot GMm} = \\frac{R^2 v_0^2}{GM} = R'
    ],
    'hyperbolic functions (S03P01)': [
      '\\cosh^2(x) - \\sinh^2(x) = \\frac14\\left(e^{2x} + e^{-2x} + 2\\right) - \\frac14\\left(e^{2x} + e^{-2x} - 2\\right) = 1',
      '\\sinh(x+y) = \\frac12\\left(e^{x+y} - e^{-(x+y)}\\right) = \\frac12\\left(e^x e^y - e^{-x} e^{-y}\\right)',
      '\\cosh(-x) = \\frac{e^{(-x)} + e^{-(-x)}}{2} = \\frac{e^{-x} + e^x}{2} = \\cosh(x)'
    ],
    'a polynomial at a root (S07P04)': [
      'p(\\sqrt2 + \\sqrt3) = (\\sqrt2+\\sqrt3)^4 - 10(\\sqrt2+\\sqrt3)^2 + 1 = (2 + 2\\sqrt6 + 3)^2 - 10(2 + 2\\sqrt6 + 3) + 1 = (25 + 20\\sqrt6 + 24) - 50 - 20\\sqrt6 + 1 = 0'
    ],
    'Rayleigh quotient (S12P09)': [
      '\\lambda_1 \\le R = \\frac{\\int_0^1 (1-2x)^2\\,dx + \\int_0^1 x(x-x^2)^2\\,dx}{\\int_0^1 (x-x^2)^2\\,dx} = \\frac{\\frac13 + \\frac{1}{60}}{\\frac{1}{30}} = 10.5'
    ],
    'rocket (S10P01)': [
      'v = u\\ln\\frac{M}{m}',
      'p = mv = um\\ln\\frac{M}{m}',
      'K = \\frac12 m v^2 = \\frac12 m\\left(u\\ln\\frac{M}{m}\\right)^2 = \\frac12 u^2 m \\ln^2\\frac{M}{m}',
      'E = K_{max} = \\frac12 u^2 \\frac{M}{e^2} \\cdot 2^2 = 2\\frac{u^2 M}{e^2}'
    ],
    'a rope on platforms (S02P04)': [
      'f(\\theta) = \\frac{\\sin\\theta(\\cos\\theta - \\sin\\theta)}{1 + \\sin\\theta(\\cos\\theta - \\sin\\theta)}',
      'g = \\left[\\sin\\theta(\\cos\\theta - \\sin\\theta)\\right] = \\frac12\\sin 2\\theta - \\frac12(1 - \\cos 2\\theta)'
    ]
  }
  for (const [name, latex] of Object.entries(sets)) {
    it(`marks nothing in ${name}`, () => {
      expect(marked(items(...latex)).filter((line) => !line.startsWith('definition'))).toEqual([])
    })
  }

  // The same working with a slip in it: each must be marked.
  const slips: string[][] = [
    ['\\frac{T}{m} = \\frac59 g', 'a_1 = \\frac{T}{m} - g = \\frac79 g - g'],
    ['\\frac{T}{m} = \\frac59 g', 'a_1 = \\frac{T}{m} - g = \\frac59 g - g = -\\frac59 g'],
    ['v_0^2 = \\frac{GM}{R}', 'E = \\frac12 m v_0^2 - \\frac{GMm}{R} = \\frac12 \\frac{GMm}{R} - \\frac{GMm}{R} = -\\frac{GMm}{R}'],
    ['v_0^2 = \\frac{GM}{R}', 'k = \\frac{R^2 v_0^2}{GM} = R^2'],
    ['v = u\\ln\\frac{M}{m}', 'K = \\frac12 m v^2 = \\frac12 m u \\ln^2\\frac{M}{m}'],
    ['E = K_{max} = \\frac12 u^2 \\frac{M}{e^2} \\cdot 2^2 = 3\\frac{u^2 M}{e^2}'],
    ['\\lambda_1 \\le R = \\frac{\\frac13 + \\frac{1}{60}}{\\frac{1}{30}} = 10.7'],
    ['a + b = c', 'x = a + b + c = 3c'],
    ['F = mg\\sin\\theta - \\mu mg\\cos\\theta = mg(\\sin\\theta + \\mu\\cos\\theta)'],
    ['x = 2A', 'E = \\frac12 k x^2 = \\frac12 k (2A)^2 = kA^2'],
    ['s = (a + b)^2 = a^2 + ab + b^2']
  ]
  for (const latex of slips) {
    it(`marks the slip in ${latex.at(-1)}`, () => {
      expect(checkMath(items(...latex)).filter((finding) => finding.kind !== 'definition')).toHaveLength(1)
    })
  }

  // What real notes write that is not a step to check: each must be left alone.
  const notSteps: [string, string[]][] = [
    ['a list of what is equal', ['q_1 = q_2 = q', 'x_1 = x_3 = x_4 = 0', 'm = M = 1']],
    ['a step that leans on words', ['z = br = r/a', 'mv_c^2 = \\frac{GMm}{R} = \\frac{\\alpha}{R}']],
    ['classes and rows in brackets', ['M(q) = \\lambda q = [x\\cdot q]', 'f(e^1) = [1\\ \\ 0]M = [1\\ \\ 2]']],
    ['the zero vector', ['\\vec{v} + \\vec{0} = \\vec{0} + \\vec{v} = \\vec{v}']],
    ['a cross product of points', ['A\\times d = A\\times(B - A) = A\\times B']],
    ['an approximation', ['U = \\frac{GMm}{R}\\left(1 - \\frac{1}{1 + y/R}\\right) \\approx \\frac{GMm}{R}\\cdot\\frac{y}{R}']],
    ['a slash before a product', ['k = L^2/m\\alpha', 'r_0 = k = \\frac{L^2}{m\\alpha}']],
    ['a log with no base', ['W = Ce^{3\\log x} = Cx^3']],
    ['a time derivative', ['F_f = -bv = -b\\dot x']],
    ['words after an implication', ['va > 0 \\Rightarrow \\text{faster}, \\qquad va < 0 \\Rightarrow \\text{slower}']],
    ['a number from an example long before', ['\\alpha_1 = 2', ...Array.from({ length: 12 }, (_, i) => `c_{${i}} = ${i}`), 'f = \\alpha_1\\beta_1 = 1\\cdot 3']],
    ['an equation set to zero', ['r = 2', 'r(r-1) + 3r + 5 = r^2 + 2r + 5 = 0']],
    ['a matrix acting on a vector', ['A\\vec v = \\lambda\\vec v', '0 = (A^2 + A - (k-1)I)\\vec v = (\\lambda^2 + \\lambda - (k-1))\\vec v']],
    ['polynomials of a matrix', ['A = p(C)', 'B = q(C)', 'AB = (pq)(C) = BA']],
    ['the golden ratio once it is defined', ['\\varphi := \\frac{1 + \\sqrt5}{2}', '\\lambda_+ = \\varphi - 1 = 1/\\varphi']],
    ['a unit vector once it is said to be one', ['u_1^2 + u_2^2 = 1', 'f = \\frac{t^2u_1^2\\cdot tu_2}{t^2u_1^2 + t^2u_2^2} = t u_1^2 u_2']],
    ['a derivative of what was given', ['A = x', 'B = \\frac{3}{x}', 'D = B + \\frac{A\'}{A} = \\frac{4}{x}']]
  ]
  for (const [name, latex] of notSteps) {
    it(`leaves alone ${name}`, () => {
      expect(marked(items(...latex)).filter((line) => !line.startsWith('definition'))).toEqual([])
    })
  }

  it('adds up bounds written apart', () => {
    expect(marked(items('x > 10', 'x < 11', 'y = \\sqrt{(x-10)^2} = x - 10'))).toEqual([])
  })

  it('does not take an integral that does not settle for a number', () => {
    expect(marked(items('A = \\int_0^1 \\frac{1}{\\sqrt{x}}\\,dx = 2', 'B = \\int_0^1 \\ln x\\,dx = -1'))).toEqual([])
    expect(marked(items('C = \\int_0^1 x^2\\,dx = \\frac12'))).toEqual(['unequal: \\frac12'])
  })

  it('checks a line again when whether it goes on from the one before changes', () => {
    const cache = new Map()
    const display = items('a = 2', '= 2 = 3')
    expect(checkMath(display, cache)).toHaveLength(1)
    const inline = display.map((item, index) => (index === 0 ? { ...item, display: false } : item))
    expect(checkMath(inline, cache)).toEqual(checkMath(inline))
  })
})

describe('physics working with derivatives, dots and units', () => {
  const pendulum = ['L = \\frac12 m l^2 \\dot\\theta^2 + m g l\\cos\\theta']

  it('works out partial and time derivatives in Lagrangian mechanics', () => {
    expect(
      marked(
        items(
          ...pendulum,
          '\\frac{\\partial L}{\\partial \\dot\\theta} = m l^2 \\dot\\theta, \\qquad \\frac{\\partial L}{\\partial \\theta} = -m g l \\sin\\theta',
          '\\frac{d}{dt}\\left(\\frac{\\partial L}{\\partial \\dot\\theta}\\right) = \\frac{d}{dt}\\left(m l^2\\dot\\theta\\right) = m l^2 \\ddot\\theta',
          'T = \\frac12 (m_1 + m_2)\\dot x^2, \\quad V = -m_1 g x - m_2 g (l - x)',
          'L_2 = T - V',
          '\\frac{\\partial L_2}{\\partial x} = m_1 g - m_2 g',
          '\\frac{d}{dt}\\left(m r^2 \\dot\\phi\\right) = 2 m r \\dot r \\dot\\phi + m r^2 \\ddot\\phi',
          'E = \\frac12 m\\dot x^2 + \\frac12 k x^2',
          '\\frac{dE}{dt} = m\\dot x\\ddot x + k x\\dot x = \\dot x(m\\ddot x + kx)',
          'y = A\\cos(\\omega t)',
          '\\frac{d^2y}{dt^2} = -A\\omega^2\\cos(\\omega t) = -\\omega^2 y'
        )
      ).filter((line) => !line.startsWith('definition'))
    ).toEqual([])
  })

  const slips: string[][] = [
    [...pendulum, '\\frac{\\partial L}{\\partial \\theta} = m g l \\sin\\theta'],
    [...pendulum, '\\frac{\\partial L}{\\partial \\dot\\theta} = \\frac12 m l^2 \\dot\\theta'],
    ['\\frac{d}{dt}\\left(m r^2 \\dot\\phi\\right) = m r \\dot r \\dot\\phi + m r^2 \\ddot\\phi'],
    ['y = A\\cos(\\omega t)', '\\frac{d^2y}{dt^2} = -A\\omega\\cos(\\omega t)'],
    ['E = \\frac12 m\\dot x^2 + \\frac12 k x^2', '\\frac{dE}{dt} = m\\dot x\\ddot x + k x'],
    // Edison's polar coordinates, with a θ̇ too many.
    [
      '\\hat{\\boldsymbol{\\theta}} = -\\sin \\theta  \\hat{\\mathbf{x}} + \\cos \\theta  \\hat{\\mathbf{y}}',
      '\\dot{\\hat{\\boldsymbol{\\theta}}} = -\\cos \\theta \\dot{\\theta} \\hat{\\mathbf{x}} - \\sin \\theta \\dot{\\theta} \\hat{\\mathbf{y}} = \\dot{\\theta}(-\\cos \\theta \\dot{\\theta}\\hat{\\mathbf{x}} - \\sin \\theta \\dot{\\theta} \\hat{\\mathbf{y}})'
    ],
    ['x = 6.00\\times10^{-3}\\ \\text{m} = 6.00\\ \\text{cm}'],
    ['r = \\frac{1\\,\\mathrm{m}}{1\\,\\mathrm{cm}} = 10'],
    ['\\theta = \\sin^{-1}(0.500) = \\frac{\\pi}{3}']
  ]
  for (const latex of slips) {
    it(`marks the slip in ${latex.at(-1)}`, () => {
      expect(checkMath(items(...latex)).filter((finding) => finding.kind !== 'definition')).toHaveLength(1)
    })
  }

  it('takes what the section defined into derivatives, and keeps a velocity apart from its coordinate', () => {
    expect(marked(items('\\ddot x = \\dot x', '\\frac{d}{dt}(t\\dot x + t^2) = \\dot x + t\\dot x + 2t'))).toEqual([])
    expect(
      marked(items('\\dot x = \\omega x', 'L = \\frac12 m\\dot x^2 + \\frac12 m\\omega^2 x^2', '\\frac{\\partial L}{\\partial x} = m\\omega^2 x')).filter(
        (line) => !line.startsWith('definition')
      )
    ).toEqual([])
  })

  it('reads units written as words, and coordinate unit vectors at right angles', () => {
    expect(
      marked(
        items(
          '\\Delta y = \\frac{(6.00\\times10^{-7})(2.50)}{2.50\\times10^{-4}} = 6.00\\times10^{-3}\\ \\text{m} = 6.00\\ \\text{mm}',
          'hf = (4.136\\times10^{-15}\\ \\text{eV s})(8.0\\times10^{13}\\ \\text{s}^{-1}) \\approx 0.331\\ \\text{eV}',
          '\\hbar\\omega = \\frac{h}{2\\pi}\\omega = h f_0 \\cdot \\frac{\\omega}{2\\pi f_0}',
          '\\theta_0 = \\sin^{-1}(0.5) = \\frac{\\pi}{6}',
          '\\mathbf{v} = \\dot{r} \\hat{\\mathbf{r}} + r \\dot{\\theta} \\hat{\\boldsymbol{\\theta}}',
          'v = |\\mathbf{v}| = \\sqrt{ \\left( \\dot{r} \\right) ^{2} + r^{2}\\left( \\dot{\\theta} \\right)^{2} }'
        )
      ).filter((line) => !line.startsWith('definition'))
    ).toEqual([])
  })

  // What says too little to work a derivative out: each must be left alone.
  const notSteps: [string, string[]][] = [
    ['a unit vector that turns', ['\\frac{d}{dt}\\left(r \\hat r\\right) = \\dot r\\hat r + r\\dot\\theta\\hat\\theta']],
    ['energies nothing gives', ['\\frac{\\partial}{\\partial q}(T - V) = -mg']],
    ['an implicit derivative', ['\\frac{d}{dx}(x^2 + y^2) = 2x + 2y\\frac{dy}{dx}']],
    ['a derivative named in words', ['\\frac{d}{dt}\\left(\\frac12 m v^2\\right) = m v a']],
    ['a function of time written with brackets', ['\\frac{d}{dt} x(t)^2 = 2x(t)\\, v']],
    ['a dot that means a derivative by x', ['\\dot y = 2x', '\\frac{d}{dx}(2\\dot y) = 2']],
    ['a number with its unit in the head of the writer', ['E_2 = -\\frac{13.6}{4} = -3.40\\ \\text{eV}', '\\lambda = \\frac{1240}{0.331} \\approx 3.75\\times10^3\\ \\text{nm}']]
  ]
  for (const [name, latex] of notSteps) {
    it(`leaves alone ${name}`, () => {
      expect(marked(items(...latex)).filter((line) => !line.startsWith('definition'))).toEqual([])
    })
  }
})

describe('numeric equalities in working', () => {
  it('checks a numerical first equality and each continuation, keeping definitions and givens separate', () => {
    expect(marked(items('7+5=13', '7+5=13=10+3', '7+5=12=10+3'))).toEqual(['unequal: 13', 'unequal: 13', 'unequal: 10+3'])
    expect(marked(items('x=7+5', '7+5:=13', '7+5\\overset{!}{=}13', { latex: '7+5=13', given: true }, { latex: '7+5=13', ignored: true }))).toEqual([])
    expect(marked(items('3+5=1\\pmod{7}', '1+2=0\\text{ mod }3'))).toEqual([])
  })
  it('checks finite decimals and fractions exactly, without applying that rule to measured or approximate steps', () => {
    for (const equation of ['0.1+0.2=0.4', '0.10+0.20=0.40', '3/4=0.7', '1/3=0.33', '1.00001=1.00002']) {
      expect(marked(items(equation, 'a='+equation)), equation).toHaveLength(2)
    }
    expect(marked(items('0.1+0.2=0.30', '1/3\\approx0.33', 'a=1/3\\approx0.33', 'd=1.25\\mathrm{m}+1.23\\mathrm{m}=2.5\\mathrm{m}'))).toEqual([])
    expect(marked(items('a=0.1+0.2=0.3=3/10', 'a=10^{20}+1-10^{20}=1'))).toEqual([])
    expect(marked(items('a=10^{20}+1-10^{20}=0'))).toEqual(['unequal: 0'])
  })
  it('checks a direct conversion and leaves dimension mismatches to the unit checker', () => {
    expect(marked(items('1\\mathrm{m}=10\\mathrm{cm}'))).toEqual(['unequal: 10\\mathrm{cm}'])
    expect(marked(items('1\\mathrm{m}=100\\mathrm{cm}', '1\\mathrm{m}=1\\mathrm{s}'))).toEqual([])
    expect(marked(items('1.25\\mathrm{m}+1.23\\mathrm{m}=2.5\\mathrm{m}'))).toEqual([])
  })

  it('keeps recurring digits in the arithmetic and handles degree signs without interpreting composition', () => {
    expect(marked(items('18\\mathrm{km}/3\\mathrm{h}=100\\mathrm{km/h}'))).toEqual(['unequal: 100\\mathrm{km/h}'])
    for (const form of ['\\overline{3}', '\\dot{3}', '\\bar{3}', '\\,\\bar{3}', '\\!\\overline{3}']) {
      expect(marked(items('0.'+form+'=1/3'))).toEqual([])
      expect(marked(items('0.'+form+'=0.3'))).toEqual(['unequal: 0.3'])
    }
    expect(marked(items('y=\\sin 30^\\circ=1','y=\\sin 30^{\\circ}=1/2'))).toEqual(['unequal: 1'])
    expect(marked(items('y=f\\circ g=g\\circ f'))).toEqual([])
  })
  it('leaves a mixed number or product ambiguous until the operation is explicit', () => {
    const skipped: import('../../src/shared/check/steps').Skipped[] = []
    expect(checkMath(items('2\\frac12=1','a=2\\frac{1}{2}=1'),new Map(),skipped)).toEqual([])
    expect(skipped.map(s=>s.detail)).toEqual(['ambiguousMixedNumber','ambiguousMixedNumber'])
    expect(marked(items('2+\\frac12=5/2','2\\cdot\\frac12=1'))).toEqual([])
  })
})

it('preserves rounding when a note counts significant figures, even with cached steps', () => {
  const cache = new Map()
  const measured = items('a=1.25+1.23=2.5')
  expect(checkMath(measured, cache)).toHaveLength(1)
  expect(checkMath(measured, cache, [], true)).toEqual([])
})

it('reports explicit division by zero in a numeric equality', () => {
  expect(marked(items('1/0=0'))).toEqual(['divide-zero: 1/0'])
  expect(marked(items('a=\\frac{3}{2-2}'))).toEqual(['divide-zero: \\frac{3}{2-2}'])
})

it('checks for a missing opposite root in an unrestricted equivalence', () => {
  expect(marked(items('x^2=4\\iff x=2'))).toEqual(['not-implied: x=2'])
  expect(marked(items('x^2=4\\iff x=\\pm 2'))).toEqual([])
  expect(marked(items({ latex: 'x>0', given: true }, 'x^2=4\\iff x=2'))).toEqual([])
  expect(marked(items('v^2=4\\Rightarrow v=2'))).toEqual([])
})
