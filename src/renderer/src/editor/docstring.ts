import { indentUnit, ensureSyntaxTree } from '@codemirror/language'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { cleanDoc, unquote } from '../../../shared/functions'
import { parseDoc } from '../../../shared/docstrings'
import type { DocItem } from '../../../shared/docstrings'

/** Only the first statement of a module, class or function can be its docstring. */
function firstStatement(body: SyntaxNode): SyntaxNode | null {
  let first = body.firstChild
  while (first && (first.name === ':' || first.name === 'Comment')) first = first.nextSibling
  return first?.name === 'StatementGroup' ? first.firstChild : first
}

export function isDocLiteral(node: SyntaxNode): boolean {
  const statement = node.parent
  if (statement?.firstChild?.from !== node.from) return false
  if (statement?.name !== 'ExpressionStatement' || node.nextSibling) return false
  const parent = statement.parent
  const body = parent?.name === 'StatementGroup' ? parent.parent : parent
  if (!body || (body.name !== 'Script' && !['FunctionDefinition', 'ClassDefinition'].includes(body.parent?.name ?? ''))) return false
  return firstStatement(body)?.from === statement.from
}

export interface DocTarget {
  name: string
  params: DocItem[]
  doc: string
  change(text: string): TransactionSpec
}

function parameters(state: EditorState, definition: SyntaxNode): DocItem[] {
  const result: DocItem[] = []
  const list = definition.getChild('ParamList')
  for (const node of list?.getChildren('VariableName') ?? []) {
    let previous = node.prevSibling
    while (previous?.name === 'Comment') previous = previous.prevSibling
    const prev = previous?.name
    // A default such as x=DEFAULT can also be a direct child of ParamList.
    if (prev !== '(' && prev !== ',' && prev !== '*' && prev !== '**') continue
    const name = state.sliceDoc(node.from, node.to)
    if (prev === '(' && (name === 'self' || name === 'cls')) continue
    result.push({ name: (prev.startsWith('*') ? prev : '') + name, text: '' })
  }
  return result
}

/** Keep TeX readable as a raw literal when possible. A raw string cannot end in an odd backslash. */
export function docLiteral(text: string, indent: string): string {
  const multiline = text.includes('\n')
  const raw = text.includes('\\') && !text.includes('"""') && (multiline || !/["\\]$/.test(text))
  const body = raw ? text : text.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  const lines = body.split('\n').map((line, i) => i && line ? indent + line : line)
  // Otherwise cleandoc strips the extra indentation from an Args-only docstring.
  const ownLine = multiline && text.split('\n').slice(1).every((line) => !line || /^\s/.test(line))
  return (raw ? 'r' : '') + '"""' + (ownLine ? '\n' + indent : '') + lines.join('\n') + (multiline ? '\n' + indent : '') + '"""'
}

/** The innermost definition at the cursor. Never replace an arbitrary string in its body. */
export function docTarget(state: EditorState): DocTarget | null {
  if (state.readOnly) return null
  const pos = state.selection.main.head
  const tree = ensureSyntaxTree(state, state.doc.length, 100)
  if (!tree) return null
  let node: SyntaxNode | null = tree.resolve(pos, pos === state.doc.length ? -1 : 1)
  while (node && node.name !== 'FunctionDefinition' && node.name !== 'ClassDefinition' && node.name !== 'DecoratedStatement') node = node.parent
  if (node?.name === 'DecoratedStatement') node = node.getChild('FunctionDefinition') ?? node.getChild('ClassDefinition')
  const name = node?.getChild('VariableName')
  const body = node?.getChild('Body')
  const colon = body?.getChild(':')
  if (!node || !name || !body || !colon) return null
  const line = state.doc.lineAt(colon.to)
  const outer = /^\s*/.exec(state.doc.lineAt(node.from).text)![0]
  const first = firstStatement(body)
  const empty = !first || first.type.isError
  if (empty && first && first.to > first.from) return null
  // Backslash continuations after the colon are part of the inline suite.
  // When expanding the suite, remove them along with its horizontal space.
  const inline = !empty && (first.from <= line.to ||
    /^(?:[ \t]*\\\n)+[ \t]*$/.test(state.sliceDoc(colon.to, first.from)))
  const start = empty ? line.to : first.from
  const indent = empty || inline ? outer + state.facet(indentUnit) : state.sliceDoc(state.doc.lineAt(start).from, start)
  if (/\S/.test(indent)) return null
  let end = start
  let doc = ''
  if (first?.name === 'ExpressionStatement' && !first.firstChild?.nextSibling) {
    const expression = first.firstChild
    // A compound or malformed literal is safer to leave to the source editor.
    if (expression?.name === 'ContinuedString' || expression?.name === 'ParenthesizedExpression') return null
    if (expression?.name === 'String') {
      const literal = state.sliceDoc(expression.from, expression.to)
      if (!/^[rRuU]?("""|'''|"|')[\s\S]*?\1$/.test(literal) || expression.getChild('⚠')) return null
      if (!/^[rR]/.test(literal) && /\\(?![\\nt"'\n])/.test(literal.replaceAll('\\\\', ''))) return null
      doc = cleanDoc(unquote(literal))
      end = first.to
    }
  }
  const from = inline ? colon.to : start
  return {
    name: state.sliceDoc(name.from, name.to),
    params: parameters(state, node),
    doc,
    change(text) {
      const literal = docLiteral(text, indent)
      const insert = (empty || inline ? '\n' + indent : '') + literal + (end === start && !empty ? '\n' + indent : '')
      return { changes: { from, to: end, insert }, scrollIntoView: true, userEvent: 'input.docstring' }
    }
  }
}

export type DocStyle = 'Google' | 'NumPy' | 'reStructuredText'
export interface Draft {
  description: string
  params: DocItem[]
  returns: DocItem
  raises: DocItem[]
  examples: string
}

function indented(text: string): string {
  return text.split('\n').map((line) => line ? '    ' + line : line).join('\n')
}

export function formatDoc(draft: Draft, style: DocStyle): string {
  const sections = [draft.description.trim()]
  const params = draft.params.filter((p) => p.text.trim() || p.type?.trim())
  const raises = draft.raises.filter((p) => p.name?.trim())
  const value = draft.returns
  const examples = draft.examples.trimEnd()
  const numpy = style === 'NumPy'
  function section(heading: string, items: string[]): void {
    if (!items.length) return
    const body = items.join('\n')
    sections.push(numpy ? heading + '\n' + '-'.repeat(heading.length) + '\n' + body : heading + ':\n' + indented(body))
  }
  const continued = (text: string): string => text.trim() ? '\n' + indented(text.trim()) : ''
  const inline = (text: string): string => indented(text.trim()).trimStart()
  if (style === 'reStructuredText') {
    const fields: string[] = []
    for (const p of params) {
      fields.push(`:param ${p.name}: ${inline(p.text)}`.trimEnd())
      if (p.type) fields.push(`:type ${p.name}: ${p.type}`)
    }
    if (value.text.trim()) fields.push(`:returns: ${inline(value.text)}`)
    if (value.type) fields.push(`:rtype: ${value.type}`)
    for (const p of raises) fields.push(`:raises ${p.name}: ${inline(p.text)}`.trimEnd())
    sections.push(fields.join('\n'))
    if (examples) sections.push('Examples::\n\n' + indented(examples))
  } else {
    section(numpy ? 'Parameters' : 'Args', params.map((p) => numpy
      ? p.name + (p.type ? ' : ' + p.type : '') + continued(p.text)
      : (p.name + (p.type ? ' (' + p.type + ')' : '') + ': ' + inline(p.text)).trimEnd()))
    if (value.text.trim() || value.type) {
      const type = value.type ?? ''
      const result = numpy
        ? (type ? type + continued(value.text) : indented(value.text.trim()))
        : ((type ? type + ': ' : '') + inline(value.text)).trimEnd()
      section('Returns', [result])
    }
    section('Raises', raises.map((p) => numpy ? p.name + continued(p.text) : (p.name + ': ' + inline(p.text)).trimEnd()))
    if (examples) section('Examples', [examples])
  }
  return sections.filter(Boolean).join('\n\n')
}

/** Only start in fields when they can reproduce every line of the existing docstring. */
export function initialDraft(target: DocTarget): { style: DocStyle; draft: Draft; freeform: boolean } {
  const { doc } = target
  const parts = parseDoc(doc)
  const style = /^-{3,}$/m.test(doc) ? 'NumPy' : /^(?::\w+\b|Examples::)/m.test(doc) ? 'reStructuredText' : 'Google'
  const params = [...parts.params]
  for (const param of target.params) {
    if (!params.some((p) => p.name?.split(/,\s*/).includes(param.name!))) params.push(param)
  }
  const draft = {
    description: [parts.summary, parts.details].filter(Boolean).join('\n\n'),
    params,
    returns: parts.returns[0] ?? { text: '' },
    raises: parts.raises,
    examples: parts.examples.join('\n\n')
  }
  return { style, draft, freeform: formatDoc(draft, style) !== doc }
}
