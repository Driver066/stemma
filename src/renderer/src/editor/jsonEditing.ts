import { syntaxTree } from '@codemirror/language'
import { forceLinting, linter } from '@codemirror/lint'
import type { Diagnostic } from '@codemirror/lint'
import type { EditorState, Extension, Range, Text } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'
import type { ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { format, ParseErrorCode, visit } from 'jsonc-parser'
import { MAX_FILE_BYTES } from '../../../shared/fileLimits'
import { getLocale, onLocaleChange } from '../i18n'
import { notices } from '../notifications'
import { notePath } from './notePath'
import { statusOf } from './registry'

const tooLarge = () => getLocale() === 'zh-CN' ? '格式化后的文件过大，已保留原文。' : 'The formatted file would be too large. The file is unchanged.'

const errors: Record<ParseErrorCode, [string, string]> = {
  [ParseErrorCode.InvalidSymbol]: ['Unexpected symbol.', '无法识别的符号。'],
  [ParseErrorCode.InvalidNumberFormat]: ['Invalid number.', '数字格式不正确。'],
  [ParseErrorCode.PropertyNameExpected]: ['Expected a double-quoted property name.', '此处需要用双引号括起的键名。'],
  [ParseErrorCode.ValueExpected]: ['Expected a JSON value.', '此处需要一个 JSON 值。'],
  [ParseErrorCode.ColonExpected]: ['Missing a colon after the property name.', '键名后缺少冒号。'],
  [ParseErrorCode.CommaExpected]: ['Missing a comma before this item.', '此项前缺少逗号。'],
  [ParseErrorCode.CloseBraceExpected]: ['Missing a closing brace }.', '缺少右花括号 }。'],
  [ParseErrorCode.CloseBracketExpected]: ['Missing a closing bracket ].', '缺少右方括号 ]。'],
  [ParseErrorCode.EndOfFileExpected]: ['Unexpected text after the JSON value.', 'JSON 值后有多余的内容。'],
  [ParseErrorCode.InvalidCommentToken]: ['JSON does not allow comments.', 'JSON 不允许注释。'],
  [ParseErrorCode.UnexpectedEndOfComment]: ['Unterminated comment.', '注释尚未结束。'],
  [ParseErrorCode.UnexpectedEndOfString]: ['Unterminated string.', '字符串缺少结束引号。'],
  [ParseErrorCode.UnexpectedEndOfNumber]: ['Incomplete number.', '数字不完整。'],
  [ParseErrorCode.InvalidUnicode]: ['Invalid Unicode escape.', 'Unicode 转义不正确。'],
  [ParseErrorCode.InvalidEscapeCharacter]: ['Invalid escape character.', '转义字符不正确。'],
  [ParseErrorCode.InvalidCharacter]: ['Invalid character.', '无效字符。']
}

/** Validate the source without deserializing values or allocating another syntax tree. */
export function jsonDiagnostics(text: string, comments: boolean, formatting = false): Diagnostic[] {
  const found: Diagnostic[] = []
  const zh = getLocale() === 'zh-CN'
  const source = comments ? 'JSONC' : 'JSON'
  // Bound the work of the formatter before it allocates indentation strings.
  // In particular, a compact array at depth d adds O(d) spaces per comma.
  let depth = 0
  let indentBytes = 0
  function open(): void { indentBytes += depth++ * 2 }
  function close(): void { indentBytes += --depth * 2 }
  function line(): void { indentBytes += depth * 2 + 1 }
  try {
    visit(text, {
      ...formatting && {
        onObjectBegin: open, onArrayBegin: open, onObjectEnd: close, onArrayEnd: close,
        onSeparator(char: string) { if (char === ',') line() },
        onComment: line
      },
      onError(code, from, length) {
        if (found.length >= 50 || found.at(-1)?.from === from) return
        const message = errors[code][zh ? 1 : 0]
        found.push({ from, to: from + length, severity: 'error', source, message })
      }
    }, { disallowComments: !comments, allowTrailingComma: comments })
  } catch (error) {
    // Extremely deep documents can exhaust the parser's recursion limit.
    if (!(error instanceof RangeError)) throw error
    const message = zh ? '嵌套太深，无法检查 JSON。' : 'This JSON is nested too deeply to check.'
    found.push({ from: 0, to: 0, severity: 'warning', source, message })
  }
  if (indentBytes > MAX_FILE_BYTES) found.push({ from: 0, to: 0, severity: 'warning', source, message: tooLarge() })
  return found
}

/** Only edit whitespace. JSON.parse/stringify could round numbers or erase duplicate keys and comments. */
export function formatJson(view: EditorView, comments: boolean): boolean {
  const text = view.state.doc.toString()
  if (view.state.readOnly) return false
  const first = jsonDiagnostics(text, comments, true)[0]
  if (first) {
    notices.publish(first.message)
    forceLinting(view)
    return false
  }
  const edits = format(text, undefined, { insertSpaces: true, tabSize: 2, insertFinalNewline: text.endsWith('\n') })
  if (edits.length) {
    // Keep a compact file editable if expanding it would exceed the workspace's read limit.
    const crlf = statusOf(view.state.facet(notePath)())?.lineBreak === '\r\n'
    let bytes = new TextEncoder().encode(text).length + (crlf ? view.state.doc.lines - 1 : 0)
    for (const edit of edits) {
      bytes += edit.content.length - edit.length
      if (crlf) {
        const removed = text.slice(edit.offset, edit.offset + edit.length)
        bytes += edit.content.split('\n').length - removed.split('\n').length
      }
    }
    if (bytes > MAX_FILE_BYTES) {
      notices.publish(tooLarge())
      return false
    }
    // Map the selection as if we applied each edit. Building the formatted text in
    // one pass avoids thousands of editor document updates on minified arrays.
    let pos = 0
    const chunks: string[] = []
    const changes = view.state.changes(edits.map(({ offset, length, content }) => {
      chunks.push(text.slice(pos, offset), content)
      pos = offset + length
      return { from: offset, to: pos, insert: content }
    }))
    chunks.push(text.slice(pos))
    view.dispatch({
      changes: { from: 0, to: text.length, insert: chunks.join('') },
      selection: view.state.selection.map(changes, 1),
      userEvent: 'input.format',
      scrollIntoView: true
    })
  }
  view.focus()
  return true
}

interface Crumb {
  label: string
  from: number
  index?: number
}

// The parser node names differ between JSON and JSONC (a single JS expression).
const array = (node: SyntaxNode) => node.name === 'Array' || node.name === 'ArrayExpression'
function keyOf(node: SyntaxNode): SyntaxNode | null {
  const key = node.name === 'Property' ? node.firstChild : null
  return key?.name === 'PropertyName' || key?.name === 'String' ? key : null
}

// Reuse an item's index while moving inside it or to a following sibling, even
// when the item contains a large object and the array has thousands of siblings.
const indices = new WeakMap<Text, Map<number, number>>()
function indexOfItem(doc: Text, item: SyntaxNode): number {
  let seen = indices.get(doc)
  if (!seen) indices.set(doc, seen = new Map())
  const cursor = item.cursor()
  let count = 0
  do {
    // The '[' itself may be another array's item at the same offset.
    if (cursor.name === '[') break
    const earlier = seen.get(cursor.from)
    if (earlier !== undefined) {
      count += earlier
      break
    }
    if (cursor.name === ',') count++
  } while (cursor.prevSibling())
  seen.set(item.from, count)
  return count
}

/** Follow the editor's incremental syntax tree, not a fresh parse on every cursor move. */
export function jsonPathAt(state: EditorState, at = state.selection.main.head): Crumb[] {
  const tree = syntaxTree(state)
  const { doc } = state
  // Going to the start of an indented line should show the first field of that line.
  const pos = at + /^[ \t]*/.exec(doc.sliceString(at, at + 512))![0].length
  let node: SyntaxNode | null = tree.resolveInner(pos, 1)
  if ([',', '}', ']'].includes(node.name) || node.from < pos) node = tree.resolveInner(pos, -1)
  if (node.name === ',') node = tree.resolveInner(node.from, -1)
  const path: Crumb[] = []
  for (; node; node = node.parent) {
    const key = keyOf(node)
    if (key) {
      const raw = doc.sliceString(key.from, Math.min(key.to, key.from + 256))
      let label: string
      try {
        label = JSON.parse(raw) || '""'
      } catch {
        label = raw + (raw.length < key.to - key.from ? '…' : '')
      }
      path.push({ label, from: key.from })
    } else if (node.parent && array(node.parent) && !['[', ']', ',', 'LineComment', 'BlockComment'].includes(node.name)) {
      const index = indexOfItem(doc, node)
      path.push({ label: '[' + index + ']', index, from: node.from })
    }
  }
  return path.reverse()
}

// A single header for the path, formatting and (outside focus mode) code navigation.
export function jsonPath(view: EditorView, comments: boolean) {
  const bar = document.createElement('nav')
  const strip = document.createElement('div')
  strip.className = 'cm-json-strip'
  bar.className = 'cm-json-path'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'text-format-json'
  button.addEventListener('click', () => formatJson(view, comments))
  strip.append(bar, button)
  // Reserve space above the scroller, so neither the first line nor its line number is obscured.
  view.dom.insertBefore(strip, view.scrollDOM)
  let shown = ''
  let frame = 0
  function draw(): void {
    const zh = getLocale() === 'zh-CN'
    const path = jsonPathAt(view.state)
    const current = JSON.stringify([zh, path])
    if (current === shown) return
    shown = current
    button.textContent = zh ? '格式化' : 'Format'
    button.title = zh ? '格式化 JSON 文档' : 'Format JSON document'
    bar.setAttribute('aria-label', zh ? '光标处的 JSON 路径' : 'JSON path at cursor')
    bar.replaceChildren()
    path.unshift({ label: comments ? 'JSONC' : 'JSON', from: 0 })
    for (const { label, index, from } of path) {
      if (bar.childElementCount) {
        const separator = document.createElement('span')
        separator.className = 'cm-heading-path-separator'
        separator.textContent = '›'
        bar.append(separator)
      }
      const crumb = document.createElement('button')
      crumb.type = 'button'
      crumb.className = 'cm-heading-path-crumb'
      crumb.textContent = label
      crumb.title = index === undefined ? label : zh ? '第 ' + (index + 1) + ' 项' : 'Item ' + (index + 1)
      crumb.addEventListener('click', () => {
        view.dispatch({ selection: { anchor: from }, effects: EditorView.scrollIntoView(from, { y: 'center' }), userEvent: 'select.reveal' })
        view.focus()
      })
      bar.append(crumb)
    }
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => { bar.scrollLeft = bar.scrollWidth })
  }
  draw()
  const unsubscribe = onLocaleChange(draw)
  return {
    strip,
    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || syntaxTree(update.startState) !== syntaxTree(update.state)) draw()
    },
    destroy() {
      unsubscribe()
      cancelAnimationFrame(frame)
      strip.remove()
    }
  }
}

// JSONC strings and property names share a syntax tag, so mark the key by its role.
function visibleKeys(view: EditorView) {
  const keys: Range<Decoration>[] = []
  const tree = syntaxTree(view.state)
  const mark = Decoration.mark({ class: 'cm-json-key' })
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({ from, to, enter(ref) {
      if (ref.name !== 'Property') return
      const key = keyOf(ref.node)
      if (key && key.from >= from && key.from < to && key.to > key.from) keys.push(mark.range(key.from, key.to))
    } })
  }
  return Decoration.set(keys)
}

const keyColors = ViewPlugin.define((view) => ({
  decorations: visibleKeys(view),
  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) {
      this.decorations = visibleKeys(view)
    }
  }
}), { decorations: plugin => plugin.decorations })

const theme = EditorView.theme({
  '.cm-json-key, .cm-json-key span': { color: 'var(--syntax-keyword)' },
  '.cm-json-strip:not(.code-context)': {
    display: 'flex', alignItems: 'center', flex: 'none', padding: '0 8px', height: '26px',
    borderBottom: '1px solid var(--border)', font: '12.5px var(--font-ui)', whiteSpace: 'nowrap'
  },
  '.cm-json-path': {
    minWidth: '0', whiteSpace: 'nowrap',
    display: 'flex', flex: 1, alignItems: 'center', gap: '2px',
    overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none'
  },
  '.text-format-json': {
    padding: '2px 8px', border: 'none', borderRadius: '5px', flex: 'none', whiteSpace: 'nowrap',
    color: 'var(--text-muted)', background: 'transparent', cursor: 'pointer', font: 'inherit'
  },
  '.text-format-json:hover': { background: 'var(--hover)', color: 'var(--text)' },
  '.cm-json-path .cm-heading-path-crumb': { flexShrink: '0' },
  '&:has(> .cm-json-strip:not(.code-context)) .cm-panels.cm-panels-top': { top: '26px' }
})

export function jsonEditing(comments: boolean, preview: boolean, focus: boolean): Extension {
  return [
    theme,
    keyColors,
    !preview && focus ? ViewPlugin.define(view => jsonPath(view, comments)) : [],
    preview ? [] : linter(view => jsonDiagnostics(view.state.doc.toString(), comments), { delay: 450 })
  ]
}
