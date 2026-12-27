import { DOMParser } from '@xmldom/xmldom'
import katex from 'katex'
import * as word from 'docx'

// docx exposes fractions and scripts directly. Build the remaining Office Math
// structures with its XML builder, using only fixed names and escaped values.
function omml(name: string, children: word.XmlComponent[]): word.BuilderElement {
  return new word.BuilderElement({ name: 'm:' + name, children })
}

function value(name: string, val: string): word.BuilderElement {
  return new word.BuilderElement({ name: 'm:' + name, attributes: { value: { key: 'm:val', value: val } } })
}

function childrenOf(node: Element): Element[] {
  return Array.from(node.childNodes).filter((n): n is Element => n.nodeType === 1)
}

function matrix(table: Element): word.MathComponent {
  // An augmented matrix's dividing line can change its meaning. Leave it
  // in TeX if Word's plain matrix cannot represent it.
  if (['columnlines', 'rowlines', 'frame'].some((key) => table.hasAttribute(key))) throw new Error('Ruled array')
  const rows = childrenOf(table).map((row) => {
    const cells = childrenOf(row)
    if (row.localName !== 'mtr' || cells.some((c) => c.localName !== 'mtd')) throw new Error('Unsupported row')
    return cells
  })
  const width = rows.reduce((max, row) => Math.max(row.length, max), 0)
  if (!width || width > 63 || width * rows.length > 10000) throw new Error('Unsupported matrix size')
  const alignment = (table.getAttribute('columnalign') ?? '').split(/\s+/)
  const columns = Array.from({ length: width }, (_, i) => {
    const align = alignment[i]
    return omml('mc', [omml('mcPr', [
      value('count', '1'), value('mcJc', align === 'left' || align === 'right' ? align : 'center')
    ])])
  })
  return omml('m', [
    omml('mPr', [value('plcHide', '1'), omml('mcs', columns)]),
    ...rows.map((row) => omml('mr', columns.map((_, i) =>
      omml('e', row[i] ? childrenOf(row[i]).flatMap(components) : []))))
  ])
}

function symbol(node: Element): word.MathRun {
  const text = node.textContent ?? ''
  switch (node.getAttribute('mathvariant')) {
    case null:
    case '': return new word.MathRun(node.localName === 'mtext' ? { text, normalText: true } : text)
    case 'normal': return new word.MathRun({ text, style: 'plain' })
    case 'italic': return new word.MathRun({ text, style: 'italic' })
    case 'bold': return new word.MathRun({ text, style: 'bold' })
    case 'bold-italic': return new word.MathRun({ text, style: 'boldItalic' })
    case 'double-struck': return new word.MathRun({ text, script: 'doubleStruck' })
    case 'fraktur': return new word.MathRun({ text, script: 'fraktur' })
    case 'script': return new word.MathRun({ text, script: 'script' })
    case 'sans-serif': return new word.MathRun({ text, script: 'sansSerif' })
    case 'monospace': return new word.MathRun({ text, script: 'monospace' })
    default: throw new Error('Unsupported math variant')
  }
}

function fenced(elements: Element[]): word.MathComponent[] {
  const first = elements[0]?.getAttribute('fence') === 'true'
  const last = elements.at(-1)?.getAttribute('fence') === 'true'
  if (!first && !last) return elements.flatMap(components)
  const left = first ? elements[0].textContent ?? '' : ''
  const right = last ? elements[elements.length - 1].textContent ?? '' : ''
  // Word uses plain vertical bars for determinants and norms.
  const delimiter = (s: string) => s === '∣' ? '|' : s === '∥' ? '‖' : s
  return [omml('d', [
    omml('dPr', [value('begChr', delimiter(left)), value('endChr', delimiter(right)), value('grow', '1')]),
    omml('e', elements.slice(first ? 1 : 0, last ? -1 : undefined).flatMap(components))
  ])]
}

/** Translate KaTeX's presentation MathML, never user-supplied XML, to editable Word equations. */
function components(node: Element): word.MathComponent[] {
  const elements = childrenOf(node)
  if (elements.length && node.hasAttribute('mathvariant')) throw new Error('Unsupported group variant')
  const at = (index: number): word.MathComponent[] => components(elements[index])
  switch (node.localName) {
    case 'mtable':
      return [matrix(node)]
    case 'mrow':
      return fenced(elements)
    case 'math':
    case 'mstyle':
      return elements.flatMap(components)
    case 'semantics':
      return at(0)
    case 'mi':
    case 'mn':
    case 'mo':
    case 'mtext':
    case 'ms':
      return [symbol(node)]
    case 'mspace':
      return [new word.MathRun(' ')]
    case 'munder':
      if (node.hasAttribute('accentunder')) break
      return [new word.MathLimitLower({ children: at(0), limit: at(1) })]
    case 'munderover':
      return [new word.MathLimitUpper({
        children: [new word.MathLimitLower({ children: at(0), limit: at(1) })], limit: at(2)
      })]
    case 'mover': {
      if (node.getAttribute('accent') !== 'true' || elements[1]?.localName !== 'mo') break
      const mark = elements[1].textContent ?? ''
      if (mark === '‾') return [omml('bar', [omml('barPr', [value('pos', 'top')]), omml('e', at(0))])]
      const accents = new Map([['⃗', '\u20D7'], ['^', '\u0302'], ['ˉ', '\u0305'], ['˙', '\u0307'], ['¨', '\u0308'], ['~', '\u0303']])
      const accent = accents.get(mark)
      if (!accent) break
      return [omml('acc', [omml('accPr', [value('chr', accent)]), omml('e', at(0))])]
    }
    case 'mfrac':
      if (node.getAttribute('linethickness') === '0px') {
        return [omml('f', [omml('fPr', [value('type', 'noBar')]), omml('num', at(0)), omml('den', at(1))])]
      }
      if (node.hasAttribute('linethickness')) break
      return [new word.MathFraction({ numerator: at(0), denominator: at(1) })]
    case 'msub':
      return [new word.MathSubScript({ children: at(0), subScript: at(1) })]
    case 'msup':
      return [new word.MathSuperScript({ children: at(0), superScript: at(1) })]
    case 'msubsup':
      return [new word.MathSubSuperScript({ children: at(0), subScript: at(1), superScript: at(2) })]
    case 'mroot':
      return [new word.MathRadical({ children: at(0), degree: at(1) })]
    case 'msqrt':
      return [new word.MathRadical({ children: elements.flatMap(components) })]
  }
  throw new Error('Unsupported equation')
}

export function wordEquation(tex: string, displayMode: boolean): word.Math | null {
  try {
    const xml = katex.renderToString(tex, { displayMode, output: 'mathml', trust: false, maxExpand: 500 })
    const math = new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('math')[0]
    return new word.Math({ children: components(math) })
  } catch {
    return null
  }
}
