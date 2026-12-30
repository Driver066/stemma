import { syntaxTree } from '@codemirror/language'
import type { EditorState, Text } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'

export interface Stop {
  line: number
  last: number
  text: string
  comment: boolean
}

const comments = new Set(['Comment', 'LineComment', 'BlockComment', 'comment', 'lineComment', 'blockComment'])
const declarations = new Set([
  'FunctionDeclaration', 'MethodDeclaration', 'ClassDeclaration', 'InterfaceDeclaration',
  'EnumDeclaration', 'NamespaceDeclaration', 'TypeAliasDeclaration', 'FunctionDefinition', 'ClassDefinition'
])
const rules = new Set(['RuleSet', 'MediaStatement', 'SupportsStatement', 'KeyframesStatement', 'AtRule'])
const containers = new Set(['Object', 'Array', 'ObjectExpression', 'ArrayExpression'])
const yamlGroups = new Set(['BlockMapping', 'FlowMapping', 'BlockSequence', 'FlowSequence'])
const isArray = (node: SyntaxNode) => node.name === 'Array' || node.name === 'ArrayExpression'

function snippet(doc: Text, node: SyntaxNode): string {
  return doc.sliceString(node.from, Math.min(node.to, node.from + 160)).trim()
}

function commentTitle(doc: Text, node: SyntaxNode): string {
  const line = doc.lineAt(node.from)
  if (node.from - line.from > 160 || doc.sliceString(line.from, node.from).trim()) return ''
  return snippet(doc, node)
    .replace(/^(?:<!--|\/\*+|\/\/+|--+|#+|;+|!+|%+)\s*/, '')
    .split('\n')[0].replace(/(?:\*\/|-->)$/, '').replace(/^\*\s*/, '').trim()
}

function jsonLabel(doc: Text, node: SyntaxNode): string {
  const raw = snippet(doc, node)
  if (!raw.startsWith('"')) return raw
  try {
    return JSON.parse(raw) || '""'
  } catch {
    return raw
  }
}

// Give an array record a useful name without walking all its fields or looking
// inside strings and nested objects. Prefer a short name over a numeric id.
function recordName(doc: Text, node: SyntaxNode): string {
  if (isArray(node)) return ''
  let id = ''
  let left = 8
  for (let child = node.firstChild; child && left-- > 0; child = child.nextSibling) {
    if (child.name !== 'Property') continue
    const field = child.firstChild
    const value = child.lastChild
    if (!field || !value || value.from <= field.from || !['String', 'Number'].includes(value.name)) continue
    const key = jsonLabel(doc, field)
    if (key === 'name') return jsonLabel(doc, value)
    if (key === 'id') id = jsonLabel(doc, value)
  }
  return id
}

/** Collect enclosing scopes as well as visible definitions from the incremental
 * syntax tree. Never parse the whole document, including for a minified file. */
export function textStopsIn(state: EditorState, from: number, to: number, format: string): Stop[] {
  const { doc } = state
  const stops: Stop[] = []
  const json = format === 'JSON' || format === 'JSONC'
  const sections = format === 'TOML' || format === 'INI'
  const arrays = new Map<number, number>()
  let section: Stop | undefined

  function add(node: SyntaxNode, text: string, comment = false): void {
    if (!text) return
    const line = doc.lineAt(node.from).number
    const last = doc.lineAt(Math.max(node.from, node.to - 1)).number
    const previous = stops.at(-1)
    if (previous?.line === line) {
      if (!comment && (previous.comment || previous.text === format)) {
        previous.text = text
        previous.comment = false
      }
      previous.last = Math.max(previous.last, last)
      return
    }
    if (comment && previous?.comment && previous.last + 1 === line) {
      previous.last = last
      return
    }
    stops.push({ line, last, text, comment })
  }

  syntaxTree(state).iterate({
    from, to,
    enter(ref) {
      const { name } = ref
      if (ref.to <= from || ref.from >= to) return false
      if (comments.has(name)) {
        add(ref.node, commentTitle(doc, ref.node), true)
        return false
      }

      if (json) {
        // Count only the array's own commas, including those after scalar items.
        // An array starting outside the window cannot be numbered locally.
        if (name === ',') {
          const parent = ref.node.parent
          if (parent && arrays.has(parent.from)) arrays.set(parent.from, arrays.get(parent.from)! + 1)
        }
        if (name !== 'Property' && !containers.has(name)) return
        if (ref.to <= doc.lineAt(ref.from).to) return false
        const node = ref.node
        if (name === 'Property') {
          // Visit the key before any intervening JSONC comments.
          const key = node.firstChild
          const value = node.lastChild
          if (key && value && containers.has(value.name) && value.to > doc.lineAt(value.from).to) {
            add(node, jsonLabel(doc, key))
          }
          return
        }
        const parent = node.parent
        if (isArray(node) && node.from >= from) arrays.set(node.from, 0)
        if (parent && isArray(parent)) {
          const label = '[' + (arrays.get(parent.from) ?? '…') + ']'
          add(node, (label + ' ' + recordName(doc, node)).trim())
        } else if (parent?.type.isTop) {
          add(node, format)
        }
        return
      }

      if (format === 'YAML' && (name === 'Pair' || name === 'Item')) {
        const node = ref.node
        let value = node.lastChild
        while (value?.name === 'Anchored' || value?.name === 'Tagged') value = value.lastChild
        if (!value || !yamlGroups.has(value.name) || node.to <= doc.lineAt(node.from).to) return
        if (name === 'Pair' && node.firstChild) add(node, snippet(doc, node.firstChild))
        if (name === 'Item') add(node, snippet(doc, node).split('\n')[0].replace(/:$/, ''))
        return
      }

      if (name === 'Element') {
        const tag = ref.node.firstChild
        if (tag?.name === 'OpenTag' && ref.to > doc.lineAt(ref.from).to) {
          add(ref.node, snippet(doc, tag).split('\n')[0])
        }
        return
      }

      if (rules.has(name)) {
        const block = ref.node.lastChild
        if (block && (block.name === 'Block' || block.name === 'KeyframeList')) {
          const label = doc.sliceString(ref.from, Math.min(block.from, ref.from + 160)).replace(/\s+/g, ' ').trim()
          add(ref.node, label)
        }
        return
      }

      if (sections && (name === 'heading' || name === 'atom')) {
        const title = snippet(doc, ref.node)
        if (title.startsWith('[') && title.endsWith(']')) {
          if (section) section.last = doc.lineAt(ref.from).number - 1
          add(ref.node, title)
          section = stops.at(-1)
          if (section) section.last = doc.lineAt(to).number
        }
        return
      }

      // Variable definitions alone include loop variables and scalar fields.
      // Keep functions bound to names, including arrows and object methods.
      if (name === 'VariableDeclaration' || name === 'PropertyDeclaration' || name === 'Property') {
        const node = ref.node
        if (!node.getChild('ArrowFunction') && !node.getChild('FunctionExpression') &&
            !node.getChild('ClassExpression') && !node.getChild('ParamList')) return
      } else if (name === 'variableName.definition' || name === 'tagName') {
        const prev = ref.node.prevSibling
        if (prev?.name !== 'keyword' || !/^(?:class|struct|enum|trait|interface|fn|def|fun|func|protocol)$/.test(snippet(doc, prev))) return
      } else if (!declarations.has(name)) return
      add(ref.node, snippet(doc, ref.node).split('\n')[0].replace(/[:{;]\s*$/, '').trim())
    }
  })
  return stops
}
