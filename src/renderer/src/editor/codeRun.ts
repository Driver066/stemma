import { syntaxTree } from '@codemirror/language'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, keymap, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { MapMode, Prec, StateEffect, StateField } from '@codemirror/state'
import { runLanguageOfFence } from '../../../shared/run'
import type { RunAction, RunLanguage } from '../../../shared/run'
import type { MessageKey } from '../../../shared/i18n'
import { translate } from '../i18n'

/**
 * The code blocks of a note as things that can be run: where each one is,
 * what language it is in and its code, and the buttons on its first line
 * that run it, check it or copy it.
 */

export interface CodeBlock {
  from: number
  to: number
  /** Start of the closing fence, or null for a block open to the end of the note. */
  close: number | null
  /** The line number of the opening fence. */
  fenceLine: number
  /** The line number of the first line of code, which is the line after the fence. */
  codeLine: number
  /** The word after the fence, such as "python". */
  info: string
  language: RunLanguage | null
  /** The code, without the quote marks and indentation that the note puts before it. */
  code: string
  /** What the note puts before the opening fence on its line, as quote marks or a list marker. */
  prefix: string
}

/** Removes what a quote or a list puts before the lines of a block, as on its first line. */
/**
 * The containers of a fence's prefix, outermost first: a quote mark, or a
 * list marker (or indentation) whose lines go on indented as wide as it is,
 * as in `> - `, `- > ` and `- - ` alike.
 */
function prefixParts(prefix: string): string[] {
  return (prefix.match(/[ \t]*>[ \t]?|[ \t]*(?:(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$))?[ \t]*/g) ?? []).filter((part) => part !== '')
}

/**
 * The prefix of the lines after a fence that opens with `prefix`: quote marks
 * stay where they are, and each list marker becomes spaces as wide, so
 * `- > ` goes on as `  > `, `> 1. ` as `>    ` and `- - ` as four spaces.
 */
export function continuationPrefix(prefix: string): string {
  return prefixParts(prefix)
    .map((part) => (part.includes('>') ? part : ' '.repeat(part.length)))
    .join('')
}

export function stripper(prefix: string): (line: string) => string {
  const parts = prefixParts(prefix).map((part): number | 'quote' => (part.includes('>') ? 'quote' : part.length))
  return (line) => {
    let text = line
    for (const part of parts) {
      if (part === 'quote') {
        const quote = /^[ \t]*>[ \t]?/.exec(text)
        if (quote) text = text.slice(quote[0].length)
        continue
      }
      let removed = 0
      while (removed < part && (text[removed] === ' ' || text[removed] === '\t')) removed++
      text = text.slice(removed)
    }
    return text
  }
}

function blockOf(state: EditorState, node: { from: number; to: number; node: import('@lezer/common').SyntaxNode }): CodeBlock {
  const { doc } = state
  const first = doc.lineAt(node.from)
  const marks = node.node.getChildren('CodeMark')
  const infoNode = node.node.getChild('CodeInfo')
  const info = infoNode ? doc.sliceString(infoNode.from, infoNode.to) : ''
  const closed = marks.length >= 2
  const lastCodeLine = closed ? doc.lineAt(node.to).number - 1 : doc.lineAt(node.to).number
  const prefix = doc.sliceString(first.from, marks[0]?.from ?? first.from)
  const strip = stripper(prefix)
  const lines: string[] = []
  for (let number = first.number + 1; number <= lastCodeLine; number++) {
    lines.push(strip(doc.line(number).text))
  }
  return {
    from: node.from,
    to: node.to,
    close: marks[1]?.from ?? null,
    fenceLine: first.number,
    codeLine: first.number + 1,
    info,
    language: runLanguageOfFence(info),
    code: lines.length > 0 ? lines.join('\n') + '\n' : '',
    prefix
  }
}

/** The code blocks that overlap the stretch from `from` to `to`. */
export function codeBlocksIn(state: EditorState, from = 0, to = state.doc.length): CodeBlock[] {
  const blocks: CodeBlock[] = []
  syntaxTree(state).iterate({
    from,
    to,
    enter(node) {
      if (node.name !== 'FencedCode') return
      blocks.push(blockOf(state, node))
      return false
    }
  })
  return blocks
}

/** The code block that holds `pos`, from its fence to its closing fence. */
export function codeBlockAt(state: EditorState, pos: number): CodeBlock | null {
  return codeBlocksIn(state, pos, pos).find((block) => block.from <= pos && pos <= block.to) ?? null
}

/** The content of one fenced block, excluding markers and selections spanning two regions. */
export function selectedBlock(state: EditorState, allowFenceCaret = false): CodeBlock | null {
  if (state.selection.ranges.length !== 1) return null
  const { from, to } = state.selection.main
  const block = codeBlockAt(state, from)
  // Keep the existing keyboard shortcut when the caret is on the fence itself.
  if (allowFenceCaret && from === to) return block
  if (!block || block.codeLine > state.doc.lines || from < state.doc.line(block.codeLine).from) return null
  const end = block.close === null ? block.to : state.doc.lineAt(block.close).from - 1
  if (to > end) return null
  const line = state.doc.lineAt(from)
  if (from < line.to - stripper(block.prefix)(line.text).length) return null
  return block
}

/** The code block whose first line of code is line `codeLine`. */
export function codeBlockStartingAt(state: EditorState, codeLine: number): CodeBlock | null {
  if (codeLine < 2 || codeLine - 1 > state.doc.lines) return null
  const fence = state.doc.line(codeLine - 1)
  return codeBlocksIn(state, fence.from, fence.to).find((block) => block.fenceLine === codeLine - 1) ?? null
}

/** Follow the actual fences through edits, even when another block takes the old line. */
interface BlockMark {
  key: symbol
  from: number
  close: number | null
}

export const markRunBlock = StateEffect.define<BlockMark>()

export const runBlockMark = StateField.define<BlockMark | null>({
  create: () => null,
  update(mark, transaction) {
    for (const effect of transaction.effects) if (effect.is(markRunBlock)) return effect.value
    if (!mark || !transaction.docChanged) return mark
    // TrackAfter drops a mark when its first backtick or tilde is deleted.
    const { changes } = transaction
    const from = changes.mapPos(mark.from, 1, MapMode.TrackAfter)
    const close = mark.close === null ? null : changes.mapPos(mark.close, 1, MapMode.TrackAfter)
    if (from === null || (mark.close !== null && close === null)) return null
    return { key: mark.key, from, close }
  }
})

/** Reject a split or merged block, even when the opening fence survives. */
export function markedRunBlock(state: EditorState, key: symbol): CodeBlock | null {
  const mark = state.field(runBlockMark, false)
  if (mark?.key !== key) return null
  const block = codeBlockAt(state, mark.from)
  return block?.from === mark.from && block.close === mark.close ? block : null
}

export interface CodeRunHandlers {
  run(block: CodeBlock, action: RunAction): void
}

const ICONS = {
  run: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor" stroke="none"/>',
  check: '<path d="M3.5 8.5l3 3 6-7" fill="none"/>',
  copy: '<rect x="5.5" y="5.5" width="7" height="8" rx="1.5" fill="none"/><path d="M3.5 10.5v-7a1 1 0 0 1 1-1h5.5" fill="none"/>'
} as const

function button(kind: keyof typeof ICONS, label: MessageKey, title: MessageKey): HTMLButtonElement {
  const node = document.createElement('button')
  node.type = 'button'
  node.className = `cm-code-action cm-code-action-${kind}`
  translate(node, { title, 'aria-label': label })
  node.innerHTML =
    `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" stroke="currentColor" ` +
    `stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[kind]}</svg>`
  node.append(translate(document.createElement('span'), { text: label }))
  // The editor keeps its cursor and selection when a button is pressed.
  node.addEventListener('mousedown', (event) => event.preventDefault())
  return node
}

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    document.body.append(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
}

class ActionsWidget extends WidgetType {
  constructor(
    private readonly fenceLine: number,
    private readonly language: RunLanguage | null,
    private readonly handlers: CodeRunHandlers
  ) {
    super()
  }

  eq(other: ActionsWidget): boolean {
    return other.fenceLine === this.fenceLine && other.language === this.language
  }

  toDOM(view: EditorView): HTMLElement {
    const bar = document.createElement('span')
    bar.className = 'cm-code-actions'
    bar.setAttribute('role', 'toolbar')
    // The block as it is now: the widget can outlive edits to the code.
    const current = (): CodeBlock | null => {
      const line = view.state.doc.line(Math.min(this.fenceLine, view.state.doc.lines))
      // The end of the line: in a quote, its start is the quote's, not the block's.
      return codeBlockAt(view.state, line.to)
    }
    if (this.language) {
      const run = button('run', 'run.blockAlone', this.language === 'java'
        ? 'run.javaBlockHint'
        : this.language === 'python' ? 'run.pythonBlockHint' : 'run.blockHint')
      run.addEventListener('click', () => {
        const block = current()
        if (block) this.handlers.run(block, 'run')
      })
      const check = button('check', 'run.check', 'run.checkHint')
      check.addEventListener('click', () => {
        const block = current()
        if (block) this.handlers.run(block, 'check')
      })
      bar.append(run, check)
    }
    const copy = button('copy', 'run.copy', 'run.copy')
    copy.addEventListener('click', () => {
      const block = current()
      if (!block) return
      void copyText(block.code).then(() => {
        const label = copy.querySelector('span')
        if (!label) return
        translate(label, { text: 'run.copied' })
        copy.dataset.done = 'true'
        setTimeout(() => {
          translate(label, { text: 'run.copy' })
          delete copy.dataset.done
        }, 1200)
      })
    })
    bar.append(copy)
    return bar
  }

  ignoreEvent(): boolean {
    return true
  }
}

const fenceLineDecoration = Decoration.line({ class: 'cm-code-fence' })

function build(view: EditorView, handlers: CodeRunHandlers): DecorationSet {
  const decorations: Range<Decoration>[] = []
  const seen = new Set<number>()
  for (const visible of view.visibleRanges) {
    for (const block of codeBlocksIn(view.state, visible.from, visible.to)) {
      if (seen.has(block.fenceLine)) continue
      seen.add(block.fenceLine)
      const line = view.state.doc.line(block.fenceLine)
      decorations.push(fenceLineDecoration.range(line.from))
      decorations.push(
        Decoration.widget({
          widget: new ActionsWidget(block.fenceLine, block.language, handlers),
          side: 1
        }).range(line.to)
      )
    }
  }
  return Decoration.set(decorations, true)
}

/**
 * Buttons on the first line of each code block of a note, and the keys
 * Mod-Enter, which runs the block that holds the cursor, and Shift-Mod-Enter,
 * which checks it.
 */
export function codeRun(handlers: CodeRunHandlers): Extension {
  const atCursor = (action: RunAction) => (view: EditorView): boolean => {
    const block = selectedBlock(view.state, true)
    if (!block?.language) return false
    handlers.run(block, action)
    return true
  }
  return [
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet
        constructor(view: EditorView) {
          this.decorations = build(view, handlers)
        }
        update(update: ViewUpdate): void {
          if (
            update.docChanged ||
            update.viewportChanged ||
            syntaxTree(update.startState) !== syntaxTree(update.state)
          ) {
            this.decorations = build(update.view, handlers)
          }
        }
      },
      { decorations: (plugin) => plugin.decorations }
    ),
    Prec.high(
      keymap.of([
        { key: 'Mod-Enter', run: atCursor('run') },
        { key: 'Shift-Mod-Enter', run: atCursor('check') }
      ])
    ),
    EditorView.baseTheme({
      '.cm-code-fence': { position: 'relative' },
      '.cm-code-actions': {
        position: 'absolute',
        top: '2px',
        right: '6px',
        display: 'inline-flex',
        gap: '2px',
        fontFamily: 'var(--font-ui)',
        fontSize: '12px',
        lineHeight: '1',
        userSelect: 'none'
      },
      '.cm-code-action': {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '3px 7px',
        border: 'none',
        borderRadius: '5px',
        background: 'transparent',
        color: 'var(--text-muted)',
        font: 'inherit',
        cursor: 'pointer',
        opacity: '0.75'
      },
      '.cm-code-action:hover': { background: 'var(--hover)', color: 'var(--text)', opacity: '1' },
      '.cm-code-action-run': { color: 'var(--accent)' },
      '.cm-code-action[data-done]': { color: 'var(--icon-green)' }
    })
  ]
}
