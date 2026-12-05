import { syntaxTree } from '@codemirror/language'
import type { Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'

/**
 * Colors the parts of the TeX inside a formula, so that its structure can
 * be read from the source: commands, the braces and brackets that group,
 * superscripts and subscripts, numbers, the separators of a matrix, and
 * the names of environments.
 */

export type TexToken = 'command' | 'environment' | 'brace' | 'script' | 'number' | 'separator' | 'comment'

/** The tokens of a piece of TeX, as offsets into it. Exported for tests. */
export function texTokens(source: string): { from: number; to: number; token: TexToken }[] {
  const tokens: { from: number; to: number; token: TexToken }[] = []
  const pattern =
    /(\\(?:begin|end))(\s*\{)([^{}\n]*)(\})|\\[A-Za-z]+\*?|\\\\|\\[^A-Za-z\s]|[{}()[\]]|[\^_]|\d+(?:\.\d+)?|&|%[^\n]*/g
  for (const match of source.matchAll(pattern)) {
    const at = match.index
    const text = match[0]
    if (match[1] !== undefined) {
      // \begin{matrix}: the command, its braces and the environment's name.
      const open = at + match[1].length
      const name = open + match[2].length
      const close = name + match[3].length
      tokens.push({ from: at, to: open, token: 'command' })
      tokens.push({ from: name - 1, to: name, token: 'brace' })
      if (match[3]) tokens.push({ from: name, to: close, token: 'environment' })
      tokens.push({ from: close, to: close + 1, token: 'brace' })
      continue
    }
    let token: TexToken
    if (text === '\\\\' || text === '&') token = 'separator'
    else if (text.startsWith('\\')) token = /^\\[{}]$/.test(text) ? 'brace' : 'command'
    else if (text.startsWith('%')) token = 'comment'
    else if (text === '^' || text === '_') token = 'script'
    else if (/^\d/.test(text)) token = 'number'
    else token = 'brace'
    tokens.push({ from: at, to: at + text.length, token })
  }
  return tokens
}

const marks: Record<TexToken, Decoration> = {
  command: Decoration.mark({ class: 'cm-tex-command' }),
  environment: Decoration.mark({ class: 'cm-tex-environment' }),
  brace: Decoration.mark({ class: 'cm-tex-brace' }),
  script: Decoration.mark({ class: 'cm-tex-script' }),
  number: Decoration.mark({ class: 'cm-tex-number' }),
  separator: Decoration.mark({ class: 'cm-tex-separator' }),
  comment: Decoration.mark({ class: 'cm-tex-comment' })
}

function build(view: EditorView): DecorationSet {
  const decorations: Range<Decoration>[] = []
  const { doc } = view.state
  let done = -1
  for (const visible of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from: visible.from,
      to: visible.to,
      enter(node) {
        if (node.name !== 'InlineMath' && node.name !== 'BlockMath') return
        if (node.from <= done) return false
        done = node.from
        const children = node.node.getChildren('MathMark')
        const from = children[0]?.to ?? node.from
        const to = children.length > 1 ? children[children.length - 1].from : node.to
        // A long block is colored only where it is on screen.
        const start = Math.max(from, doc.lineAt(Math.max(from, visible.from)).from)
        const end = Math.min(to, doc.lineAt(Math.min(to, visible.to)).to)
        if (end <= start) return false
        for (const token of texTokens(doc.sliceString(start, end))) {
          decorations.push(marks[token.token].range(start + token.from, start + token.to))
        }
        return false
      }
    })
  }
  return Decoration.set(decorations, true)
}

export const mathHighlight = [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      constructor(view: EditorView) {
        this.decorations = build(view)
      }
      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          update.viewportChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        ) {
          this.decorations = build(update.view)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations }
  ),
  // Ahead of the color of math as a whole, also while the cursor is in it.
  EditorView.baseTheme({
    '.cm-line .cm-tex-command, .cm-line .cm-tex-command span': { color: 'var(--syntax-keyword)' },
    '.cm-line .cm-tex-environment, .cm-line .cm-tex-environment span': { color: 'var(--syntax-function)' },
    '.cm-line .cm-tex-brace, .cm-line .cm-tex-brace span': { color: 'var(--text-muted)' },
    '.cm-line .cm-tex-script, .cm-line .cm-tex-script span': { color: 'var(--syntax-number)', fontWeight: '600' },
    '.cm-line .cm-tex-number, .cm-line .cm-tex-number span': { color: 'var(--syntax-string)' },
    '.cm-line .cm-tex-separator, .cm-line .cm-tex-separator span': { color: 'var(--syntax-number)', fontWeight: '600' },
    '.cm-line .cm-tex-comment, .cm-line .cm-tex-comment span': { color: 'var(--syntax-comment)', fontStyle: 'italic' }
  })
]
