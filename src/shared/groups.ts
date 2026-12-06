/**
 * Small finite groups written as a course writes them, and their Cayley
 * tables: ℤ/n, (ℤ/n)^×, S_n, A_n, D_{2n}, Q_8, V_4, cyclic groups C_n, and
 * groups of permutations given by generators, ⟨(1 2 3), (1 2)⟩.
 *
 * D_{2n} is as in Dummit and Foote: the 2n symmetries of a regular n-gon,
 * so D_8 is the square's. Its elements are 1, r, …, r^{n-1}, s, sr, …,
 * sr^{n-1}, with rs = sr^{-1}. Permutations compose as functions do, right
 * to left: στ is τ, then σ.
 */

export interface FiniteGroup {
  /** The group as it was written, for the table's corner. */
  name: string
  /** Each element in LaTeX, the identity first. */
  elements: string[]
  /** The index of the product of the elements at `a` and `b`, in that order. */
  times(a: number, b: number): number
  /** The operation, as `+` or `\cdot`, for the table's corner. */
  symbol: string
}

/** The most elements a table is made for. */
export const MAX_ORDER = 24

export class GroupError extends Error {
  constructor(readonly reason: 'unknown' | 'large') {
    super(reason)
  }
}

type Permutation = number[]

/** `(1\,2\,3)(4\,5)` as cycles, or null when it is not one. */
export function readCycles(text: string): number[][] | null {
  const written = text.replace(/\\[,;:! ]|~|\\quad|\\left|\\right/g, ' ').trim()
  if (/^(?:\\(?:mathrm|operatorname)\s*\{\s*id\s*\}|e|1|\(\s*\))$/.test(written)) return []
  const cycles: number[][] = []
  const pattern = /\(\s*([^()]*?)\s*\)/g
  let rest = written
  for (let match = pattern.exec(written); match; match = pattern.exec(written)) {
    const parts = match[1].includes(',') ? match[1].split(',') : /\s/.test(match[1].trim()) ? match[1].trim().split(/\s+/) : match[1].trim().split('')
    const numbers = parts.map((part) => part.trim()).filter((part) => part !== '')
    if (numbers.length === 0 || numbers.some((part) => !/^\d+$/.test(part))) return null
    cycles.push(numbers.map(Number))
    rest = rest.replace(match[0], ' ')
  }
  if (rest.replace(/\\circ/g, '').trim() !== '' || cycles.length === 0) return null
  return cycles
}

/** A permutation of 1…n from cycles, as an array where p[i] is where i goes. */
function fromCycles(cycles: number[][], n: number): Permutation {
  // Cycles are composed right to left, as functions are.
  let p: Permutation = Array.from({ length: n + 1 }, (_, i) => i)
  for (const cycle of [...cycles].reverse()) {
    const c: Permutation = Array.from({ length: n + 1 }, (_, i) => i)
    for (let k = 0; k < cycle.length; k++) c[cycle[k]] = cycle[(k + 1) % cycle.length]
    p = compose(c, p)
  }
  return p
}

/** σ∘τ: τ first. */
function compose(sigma: Permutation, tau: Permutation): Permutation {
  return tau.map((image) => sigma[image])
}

/** A permutation in cycle notation, without the points it fixes; the identity is 1. */
export function cycleLatex(p: Permutation): string {
  const seen = new Set<number>()
  const cycles: string[] = []
  for (let start = 1; start < p.length; start++) {
    if (seen.has(start) || p[start] === start) continue
    const cycle: number[] = []
    for (let at = start; !seen.has(at); at = p[at]) {
      seen.add(at)
      cycle.push(at)
    }
    cycles.push(`(${cycle.join('\\,')})`)
  }
  return cycles.length === 0 ? '1' : cycles.join('')
}

function permutationGroup(name: string, generators: Permutation[], n: number): FiniteGroup {
  const identity: Permutation = Array.from({ length: n + 1 }, (_, i) => i)
  const key = (p: Permutation): string => p.join(',')
  const found = new Map<string, Permutation>([[key(identity), identity]])
  const queue = [identity]
  while (queue.length > 0) {
    const p = queue.shift()!
    for (const g of generators) {
      const q = compose(p, g)
      if (!found.has(key(q))) {
        if (found.size >= MAX_ORDER) throw new GroupError('large')
        found.set(key(q), q)
        queue.push(q)
      }
    }
  }
  const elements = [...found.values()].sort((a, b) => order(a) - order(b) || cycleLatex(a).localeCompare(cycleLatex(b)))
  elements.unshift(...elements.splice(elements.findIndex((p) => key(p) === key(identity)), 1))
  const index = new Map(elements.map((p, i) => [key(p), i]))
  return { name, elements: elements.map(cycleLatex), times: (a, b) => index.get(key(compose(elements[a], elements[b])))!, symbol: '\\circ' }
}

function order(p: Permutation): number {
  let q = p
  for (let k = 1; k <= 1000; k++) {
    if (q.every((image, i) => image === i)) return k
    q = compose(q, p)
  }
  return Infinity
}

function cyclic(name: string, n: number, additive: boolean, generator = 'x'): FiniteGroup {
  const power = (k: number): string => (k === 0 ? '1' : k === 1 ? generator : `${generator}^{${k}}`)
  return {
    name,
    elements: Array.from({ length: n }, (_, k) => (additive ? String(k) : power(k))),
    times: (a, b) => (a + b) % n,
    symbol: additive ? '+' : '\\cdot'
  }
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

function units(name: string, n: number): FiniteGroup {
  const members = Array.from({ length: n }, (_, k) => k).filter((k) => gcd(k, n) === 1 && (n > 1 || k === 0))
  const index = new Map(members.map((k, i) => [k, i]))
  return { name, elements: members.map(String), times: (a, b) => index.get((members[a] * members[b]) % n)!, symbol: '\\cdot' }
}

function dihedral(name: string, n: number): FiniteGroup {
  // s^j r^k is (j, k); r^k s = s r^{-k}.
  const elements: string[] = []
  for (let j = 0; j < 2; j++) {
    for (let k = 0; k < n; k++) {
      const r = k === 0 ? '' : k === 1 ? 'r' : `r^{${k}}`
      elements.push(j === 0 ? r || '1' : `s${r}`)
    }
  }
  return {
    name,
    elements,
    times: (a, b) => {
      const [j1, k1] = [Math.floor(a / n), a % n]
      const [j2, k2] = [Math.floor(b / n), b % n]
      // (s^{j1} r^{k1})(s^{j2} r^{k2}) = s^{j1+j2} r^{(-1)^{j2} k1 + k2}
      const k = (((j2 === 1 ? -k1 : k1) + k2) % n + n) % n
      return ((j1 + j2) % 2) * n + k
    },
    symbol: '\\cdot'
  }
}

function quaternions(name: string): FiniteGroup {
  const names = ['1', '-1', 'i', '-i', 'j', '-j', 'k', '-k']
  // Each element as a sign and a unit 1, i, j, k.
  const unitTimes: [number, number][][] = [
    [[1, 0], [1, 1], [1, 2], [1, 3]],
    [[1, 1], [-1, 0], [1, 3], [-1, 2]],
    [[1, 2], [-1, 3], [-1, 0], [1, 1]],
    [[1, 3], [1, 2], [-1, 1], [-1, 0]]
  ]
  return {
    name,
    elements: names,
    times: (a, b) => {
      const [sa, ua] = [a % 2 === 0 ? 1 : -1, Math.floor(a / 2)]
      const [sb, ub] = [b % 2 === 0 ? 1 : -1, Math.floor(b / 2)]
      const [sign, unit] = unitTimes[ua][ub]
      return unit * 2 + (sa * sb * sign === 1 ? 0 : 1)
    },
    symbol: '\\cdot'
  }
}

function klein(name: string): FiniteGroup {
  return { name, elements: ['1', 'a', 'b', 'c'], times: (a, b) => a ^ b, symbol: '\\cdot' }
}

function symmetric(name: string, n: number, alternating: boolean): FiniteGroup {
  if (n < 1) throw new GroupError('unknown')
  const generators: Permutation[] = []
  if (n >= 2) {
    if (alternating) {
      for (let k = 3; k <= n; k++) generators.push(fromCycles([[1, 2, k]], n))
    } else {
      generators.push(fromCycles([[1, 2]], n))
      if (n >= 3) generators.push(fromCycles([Array.from({ length: n }, (_, i) => i + 1)], n))
    }
  }
  return permutationGroup(name, generators.length > 0 ? generators : [fromCycles([], n)], n)
}

/** A subscript written `_3` or `_{12}`, as a number. */
const SUB = String.raw`_\s*(?:\{\s*(\d+)\s*\}|(\d))`
const Z = String.raw`(?:\\mathbb\s*\{\s*Z\s*\}|\\Z(?![a-zA-Z])|\\mathbf\s*\{\s*Z\s*\})`
const TIMES = String.raw`\^\s*(?:\{\s*\\times\s*\}|\\times|\{\s*\*\s*\}|\*)`

/** The group written in `latex`, as `S_3` or `(\mathbb{Z}/8\mathbb{Z})^\times`. Throws a GroupError when it is none it knows. */
export function readGroup(latex: string): FiniteGroup {
  const name = latex.trim()
  const factors = splitProduct(name)
  if (factors.length > 1) {
    const groups = factors.map(readGroup)
    if (groups.reduce((size, group) => size * group.elements.length, 1) > MAX_ORDER) throw new GroupError('large')
    return { ...groups.reduce(direct), name }
  }
  return readOne(name)
}

/** `G \times H` as its factors; the `\times` of `(\mathbb{Z}/n)^\times` is not one. */
function splitProduct(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '(' || char === '{' || char === '[') depth++
    else if (char === ')' || char === '}' || char === ']') depth--
    else if (depth === 0 && text.startsWith('\\times', i) && !/[a-zA-Z]/.test(text[i + 6] ?? '') && !/\^\s*$/.test(text.slice(0, i))) {
      out.push(text.slice(start, i))
      start = i + 6
    }
  }
  out.push(text.slice(start))
  return out.map((each) => each.trim())
}

/** G × H: pairs, multiplied place by place. */
function direct(g: FiniteGroup, h: FiniteGroup): FiniteGroup {
  const size = h.elements.length
  const elements = g.elements.flatMap((a) => h.elements.map((b) => `(${a}, ${b})`))
  return {
    name: `${g.name} \\times ${h.name}`,
    elements,
    times: (a, b) => g.times(Math.floor(a / size), Math.floor(b / size)) * size + h.times(a % size, b % size),
    symbol: g.symbol === '+' && h.symbol === '+' ? '+' : '\\cdot'
  }
}

/** How many units there are modulo n, φ(n): the order of (ℤ/n)^×, not n. */
function unitCount(n: number): number {
  if (n > 100000) return Infinity
  let count = 0
  for (let k = 1; k <= n; k++) {
    let [a, b] = [k, n]
    while (b !== 0) [a, b] = [b, a % b]
    if (a === 1) count++
  }
  return count
}

function readOne(name: string): FiniteGroup {
  const text = name.replace(/\\left|\\right/g, '').replace(/\s+/g, ' ')
  const number = (match: RegExpExecArray, at: number): number => Number(match[at] ?? match[at + 1])
  const sized = (group: () => FiniteGroup, order: number): FiniteGroup => {
    if (order > MAX_ORDER) throw new GroupError('large')
    return group()
  }
  let match: RegExpExecArray | null
  if ((match = new RegExp(String.raw`^\(\s*${Z}\s*/\s*(\d+)\s*(?:${Z})?\s*\)\s*${TIMES}$`).exec(text)) ||
      (match = new RegExp(String.raw`^${Z}\s*${SUB}\s*${TIMES}$`).exec(text))) {
    const n = match[2] !== undefined && !/\//.test(text) ? number(match, 1) : Number(match[1])
    return sized(() => units(name, n), unitCount(n))
  }
  if ((match = /^U\s*\(\s*(\d+)\s*\)$/.exec(text))) {
    const n = Number(match[1])
    return sized(() => units(name, n), unitCount(n))
  }
  if ((match = new RegExp(String.raw`^${Z}\s*/\s*(\d+)\s*(?:${Z})?$`).exec(text))) {
    const n = Number(match[1])
    return sized(() => cyclic(name, n, true), n)
  }
  if ((match = new RegExp(String.raw`^${Z}\s*${SUB}$`).exec(text))) {
    const n = number(match, 1)
    return sized(() => cyclic(name, n, true), n)
  }
  if ((match = new RegExp(String.raw`^C\s*${SUB}$`).exec(text))) {
    const n = number(match, 1)
    return sized(() => cyclic(name, n, false), n)
  }
  if ((match = new RegExp(String.raw`^([SA])\s*${SUB}$`).exec(text))) {
    const n = number(match, 2)
    const order = Array.from({ length: n }, (_, i) => i + 1).reduce((a, b) => a * b, 1) / (match[1] === 'A' && n > 1 ? 2 : 1)
    return sized(() => symmetric(name, n, match![1] === 'A'), order)
  }
  if ((match = new RegExp(String.raw`^D\s*${SUB}$`).exec(text))) {
    const m = number(match, 1)
    // D_{2n} as in Dummit and Foote; an odd subscript can only mean the n-gon.
    const n = m % 2 === 0 ? m / 2 : m
    if (n < 2) throw new GroupError('unknown')
    return sized(() => dihedral(name, n), 2 * n)
  }
  if (new RegExp(String.raw`^Q\s*${SUB}$`).test(text) && /8/.test(text)) return quaternions(name)
  if (/^V(?:\s*_\s*\{?\s*4\s*\}?)?$/.test(text)) return klein(name)
  const generated = /^(?:\\langle|⟨)(.*)(?:\\rangle|⟩)$/.exec(text)
  if (generated) {
    const generators = splitGenerators(generated[1]).map((each) => readCycles(each))
    if (generators.length === 0 || generators.some((cycles) => cycles === null)) throw new GroupError('unknown')
    const n = Math.max(1, ...generators.flatMap((cycles) => cycles!.flat()))
    return permutationGroup(name, generators.map((cycles) => fromCycles(cycles!, n)), n)
  }
  throw new GroupError('unknown')
}

/** The generators in `⟨a, b⟩`: split at commas outside brackets. */
function splitGenerators(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    else if (text[i] === ')') depth--
    else if (text[i] === ',' && depth === 0) {
      out.push(text.slice(start, i))
      start = i + 1
    }
  }
  out.push(text.slice(start))
  return out.map((each) => each.trim()).filter((each) => each !== '')
}

/** The Cayley table of a group as a Markdown table: row times column. */
export function cayleyTable(group: FiniteGroup): string {
  const cell = (latex: string): string => `$${latex}$`
  const header = `| ${cell(group.symbol)} | ${group.elements.map(cell).join(' | ')} |`
  const rule = `| ${group.elements.map(() => '---').concat('---').join(' | ')} |`
  const rows = group.elements.map((row, a) => `| ${cell(row)} | ${group.elements.map((_, b) => cell(group.elements[group.times(a, b)])).join(' | ')} |`)
  return [header, rule, ...rows].join('\n')
}

/** What a side of a step about permutations works out to: a permutation, or a number, as a sign or an order. */
export type PermutationValue = { kind: 'permutation'; p: Permutation } | { kind: 'number'; value: number }

/**
 * Works out a product of permutations in cycle notation, as
 * `(1\,2\,3)(1\,2)^{-1}`, or `\operatorname{sgn}` or `\operatorname{ord}` of
 * one; null when `text` is anything else.
 */
export function permutationValue(text: string): PermutationValue | null {
  try {
    return new PermutationReader(text).whole()
  } catch {
    return null
  }
}

/** The permutation as a list long enough for `n` points. */
function widened(p: Permutation, n: number): Permutation {
  return Array.from({ length: n + 1 }, (_, i) => p[i] ?? i)
}

/** Whether two values of `permutationValue` are the same, 1 standing for the identity. */
export function samePermutationValue(a: PermutationValue, b: PermutationValue): boolean {
  const asPermutation = (value: PermutationValue): Permutation | null =>
    value.kind === 'permutation' ? value.p : value.value === 1 ? [0] : null
  if (a.kind === 'number' && b.kind === 'number') return a.value === b.value
  const [p, q] = [asPermutation(a), asPermutation(b)]
  if (!p || !q) return false
  const n = Math.max(p.length, q.length) - 1
  return widened(p, n).every((image, i) => image === widened(q, n)[i])
}

/** A value of `permutationValue` in LaTeX. */
export function permutationValueLatex(value: PermutationValue): string {
  return value.kind === 'permutation' ? cycleLatex(value.p) : String(value.value)
}

class PermutationReader {
  private at = 0
  private readonly text: string

  constructor(written: string) {
    this.text = written
      .replace(/\\left|\\right|\\bigl|\\bigr|\\Bigl|\\Bigr/g, '')
      .replace(/\\[,;:! ]|~|\\quad/g, ' ')
      .replace(/\\(?:operatorname|mathrm|text)\s*\{\s*(sgn|sign|ord|id)\s*\}/g, '\\$1 ')
      .trim()
  }

  private space(): void {
    while (this.at < this.text.length && /\s/.test(this.text[this.at])) this.at++
  }

  private peek(): string {
    this.space()
    return this.text[this.at] ?? ''
  }

  private word(): string | null {
    this.space()
    const match = /^\\[a-zA-Z]+/.exec(this.text.slice(this.at))
    return match ? match[0] : null
  }

  whole(): PermutationValue {
    const value = this.number() ?? this.function()
    if (value) {
      if (this.peek() !== '') throw new Error('more')
      return value
    }
    const p = this.product()
    if (this.peek() !== '') throw new Error('more')
    return { kind: 'permutation', p }
  }

  /** A number alone, as the `-1` a sign is. */
  private number(): PermutationValue | null {
    const match = /^\s*(-?\s*\d+)\s*$/.exec(this.text.slice(this.at))
    if (!match) return null
    this.at = this.text.length
    return { kind: 'number', value: Number(match[1].replace(/\s/g, '')) }
  }

  private function(): PermutationValue | null {
    const word = this.word()
    if (word === '\\sgn' || word === '\\sign' || word === '\\ord') {
      this.at += word.length
      const p = this.argument()
      return { kind: 'number', value: word === '\\ord' ? order(p) : sign(p) }
    }
    if (this.peek() === '|' || this.word() === '\\lvert' || this.word() === '\\vert') {
      const open = this.peek() === '|' ? '|' : (this.word() as string)
      this.at += open.length
      const p = this.product()
      const close = this.peek() === '|' ? '|' : this.word()
      if (close !== '|' && close !== '\\rvert' && close !== '\\vert') throw new Error('bar')
      this.at += close.length
      return { kind: 'number', value: order(p) }
    }
    return null
  }

  /** The permutation a function is of: one in parentheses, or a cycle itself. */
  private argument(): Permutation {
    if (this.peek() === '{') {
      this.at++
      const p = this.product()
      if (this.peek() !== '}') throw new Error('brace')
      this.at++
      return p
    }
    return this.product()
  }

  private product(): Permutation {
    let p: Permutation = [0]
    let count = 0
    for (;;) {
      const next = this.peek()
      if (next === '' || next === ')' || next === '}' || next === '|') break
      const word = this.word()
      if (word === '\\circ' || word === '\\cdot') {
        this.at += word.length
        continue
      }
      if (word === '\\rvert' || word === '\\vert') break
      const factor = this.power(this.atom())
      const n = Math.max(p.length, factor.length) - 1
      p = compose(widened(p, n), widened(factor, n))
      count++
    }
    if (count === 0) throw new Error('empty')
    return p
  }

  private atom(): Permutation {
    const next = this.peek()
    if (next === '(') {
      this.at++
      const inside = /^[\s\d,]*\)/.exec(this.text.slice(this.at))
      if (inside) {
        const body = inside[0].slice(0, -1).trim()
        this.at += inside[0].length
        if (body === '') return [0]
        const parts = body.includes(',') ? body.split(',').map((part) => part.trim()) : /\s/.test(body) ? body.split(/\s+/) : body.split('')
        if (parts.some((part) => !/^\d+$/.test(part))) throw new Error('cycle')
        const points = parts.map(Number)
        if (new Set(points).size !== points.length || points.some((point) => point < 1)) throw new Error('cycle')
        return fromCycles([points], Math.max(...points))
      }
      const p = this.product()
      if (this.peek() !== ')') throw new Error('paren')
      this.at++
      return p
    }
    const word = this.word()
    if (word === '\\id') {
      this.at += word.length
      return [0]
    }
    if (next === 'e' && !/[a-zA-Z]/.test(this.text[this.at + 1] ?? '')) {
      this.at++
      return [0]
    }
    throw new Error('atom')
  }

  private power(p: Permutation): Permutation {
    if (this.peek() !== '^') return p
    this.at++
    let exponent: string
    if (this.peek() === '{') {
      const close = this.text.indexOf('}', this.at)
      if (close < 0) throw new Error('brace')
      exponent = this.text.slice(this.at + 1, close)
      this.at = close + 1
    } else {
      this.space()
      exponent = this.text[this.at] ?? ''
      this.at++
    }
    const k = Number(exponent.replace(/\s/g, ''))
    if (!Number.isInteger(k) || Math.abs(k) > 1000) throw new Error('exponent')
    const base = k < 0 ? inverse(p) : p
    let result: Permutation = Array.from({ length: p.length }, (_, i) => i)
    for (let i = 0; i < Math.abs(k); i++) result = compose(result, base)
    return result
  }
}

function inverse(p: Permutation): Permutation {
  const q = [...p]
  p.forEach((image, i) => (q[image] = i))
  return q
}

function sign(p: Permutation): number {
  const seen = new Set<number>()
  let even = true
  for (let start = 1; start < p.length; start++) {
    if (seen.has(start)) continue
    let length = 0
    for (let at = start; !seen.has(at); at = p[at]) {
      seen.add(at)
      length++
    }
    if (length % 2 === 0) even = !even
  }
  return even ? 1 : -1
}
