import { bracketMatching, syntaxTree } from '@codemirror/language'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { bracketAt, MAX_BRACKET_SOURCE, texBrackets } from '../../../shared/texBrackets'
import type { TexBracket } from '../../../shared/texBrackets'
import { mathAt } from './snippets/context'

/**
 * Colors the parts of the TeX inside a formula, so that its structure can
 * be read from the source: commands, the braces and brackets that group,
 * superscripts and subscripts, numbers, the separators of a matrix, and
 * the names of environments. Brackets take a color for each level they
 * are nested at ("rainbow brackets"; the colors are left out when the
 * setting is off), and the bracket at the cursor is shown with the one it
 * pairs with.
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

/** Brackets cycle through this many colors, one for each level. */
export const RAINBOW_LEVELS = 6

const depthMarks = Array.from({ length: RAINBOW_LEVELS }, (_, level) => Decoration.mark({ class: `cm-tex-bracket cm-tex-depth-${level}` }))
const unmatchedMark = Decoration.mark({ class: 'cm-tex-bracket cm-tex-unmatched' })

/** The mark of a bracket: the color of its level, or of a mistake for a brace left alone. */
function bracketMark(bracket: TexBracket): Decoration {
  return bracket.strict && bracket.partner === -1 ? unmatchedMark : depthMarks[bracket.depth % RAINBOW_LEVELS]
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
        // Brackets are paired over the whole formula, for their levels, unless it is very long.
        const whole = to - from <= MAX_BRACKET_SOURCE
        const base = whole ? from : start
        const brackets = texBrackets(doc.sliceString(base, whole ? to : end))
        const bracketStarts = new Set<number>()
        for (const bracket of brackets) {
          const at = base + bracket.from
          if (at < start || at >= end) continue
          bracketStarts.add(at)
          decorations.push(bracketMark(bracket).range(at, base + bracket.to))
        }
        for (const token of texTokens(doc.sliceString(start, end))) {
          // A bracket takes the color of its level in place of the color of brackets or commands.
          if ((token.token === 'brace' || token.token === 'command') && bracketStarts.has(start + token.from)) continue
          decorations.push(marks[token.token].range(start + token.from, start + token.to))
        }
        return false
      }
    })
  }
  return Decoration.set(decorations, true)
}

const matchingMark = Decoration.mark({ class: 'cm-matchingBracket' })
const nonmatchingMark = Decoration.mark({ class: 'cm-nonmatchingBracket' })

/**
 * The bracket at each cursor in a formula with the one it pairs with, as
 * TeX pairs them (see texBrackets). A brace without a partner is shown as
 * a mistake; another bracket without one, as in `\left\{ … \right.`, is not.
 */
function matchDecorations(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = []
  if (state.readOnly) return Decoration.none
  for (const range of state.selection.ranges) {
    if (!range.empty) continue
    const math = mathAt(state, range.head)
    if (!math || math.to - math.from > MAX_BRACKET_SOURCE) continue
    const brackets = texBrackets(state.sliceDoc(math.from, math.to))
    const index = bracketAt(brackets, range.head - math.from)
    if (index === -1) continue
    const bracket = brackets[index]
    if (bracket.partner === -1) {
      if (bracket.strict) decorations.push(nonmatchingMark.range(math.from + bracket.from, math.from + bracket.to))
      continue
    }
    const partner = brackets[bracket.partner]
    decorations.push(matchingMark.range(math.from + bracket.from, math.from + bracket.to))
    decorations.push(matchingMark.range(math.from + partner.from, math.from + partner.to))
  }
  return Decoration.set(decorations, true)
}

/** Also in the plain source mode, which has no colors but takes `bracketMatchingOutsideMath`. */
export const mathBracketMatching = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = matchDecorations(view.state)
    }
    update(update: ViewUpdate): void {
      if (update.docChanged || update.selectionSet || syntaxTree(update.startState) !== syntaxTree(update.state)) {
        this.decorations = matchDecorations(update.state)
      }
    }
  },
  { decorations: (plugin) => plugin.decorations }
)

/**
 * CodeMirror's bracket matching, left to `mathHighlight` inside formulas:
 * there it would pair `[0, 1)` as a mistake and take `\{` for a brace.
 * Editors that show math use this in place of `bracketMatching()`.
 */
export function bracketMatchingOutsideMath(): Extension {
  return bracketMatching({
    renderMatch(match, state) {
      if (state.readOnly || (mathAt(state, match.start.from) && mathAt(state, match.start.to))) return []
      const mark = match.matched ? matchingMark : nonmatchingMark
      const decorations = [mark.range(match.start.from, match.start.to)]
      if (match.end) decorations.push(mark.range(match.end.from, match.end.to))
      return decorations
    }
  })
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
  mathBracketMatching,
  // Ahead of the color of math as a whole, also while the cursor is in it.
  EditorView.baseTheme({
    '.cm-line .cm-tex-command, .cm-line .cm-tex-command span': { color: 'var(--syntax-keyword)' },
    '.cm-line .cm-tex-environment, .cm-line .cm-tex-environment span': { color: 'var(--syntax-function)' },
    '.cm-line .cm-tex-brace, .cm-line .cm-tex-brace span': { color: 'var(--text-muted)' },
    '.cm-line .cm-tex-script, .cm-line .cm-tex-script span': { color: 'var(--syntax-number)', fontWeight: '600' },
    '.cm-line .cm-tex-number, .cm-line .cm-tex-number span': { color: 'var(--syntax-string)' },
    '.cm-line .cm-tex-separator, .cm-line .cm-tex-separator span': { color: 'var(--syntax-number)', fontWeight: '600' },
    '.cm-line .cm-tex-comment, .cm-line .cm-tex-comment span': { color: 'var(--syntax-comment)', fontStyle: 'italic' },
    // The colors of the levels are in styles.css, which leaves them out when the setting is off.
    '.cm-line .cm-tex-bracket, .cm-line .cm-tex-bracket span': { color: 'var(--text-muted)' },
    '.cm-line .cm-tex-unmatched, .cm-line .cm-tex-unmatched span': { color: 'var(--danger)', fontWeight: '600' }
  })
]
