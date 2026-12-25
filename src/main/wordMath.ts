import { DOMParser } from '@xmldom/xmldom'
import katex from 'katex'
import * as word from 'docx'

/** Translate KaTeX's presentation MathML, never user-supplied XML, to editable Word equations. */
function components(node: Element): word.MathComponent[] {
  // A bold vector and a scalar, or a blackboard-bold set and a variable, are distinct.
  if (node.hasAttribute('mathvariant')) throw new Error('Unsupported math variant')
  const elements = Array.from(node.childNodes).filter((n): n is Element => n.nodeType === 1)
  const at = (index: number): word.MathComponent[] => components(elements[index])
  switch (node.localName) {
    case 'math':
    case 'mrow':
    case 'mstyle':
      return elements.flatMap(components)
    case 'semantics':
      return at(0)
    case 'mi':
    case 'mn':
    case 'mo':
    case 'mtext':
    case 'ms':
      return [new word.MathRun(node.textContent ?? '')]
    case 'mspace':
      return [new word.MathRun(' ')]
    case 'mfrac':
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
