import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { findFootnotes } from '../../../shared/footnotes'
import type { FootnoteReference, Footnotes } from '../../../shared/footnotes'
import { inlineHtmlStyle, isLineBreakTag, readAnchor, readInlineTag } from '../../../shared/inlineHtml'
import type { InlineHtmlTag } from '../../../shared/inlineHtml'
import { blockIdTag, commentTag, footnoteTag, hashTagTag, highlightTag } from './obsidianSyntax'
import { anchorLabel } from './blockLabels'
import { shownRange } from './previewEditor'
import { selectionTouches } from './reading'
import { rememberJump } from '../navigation/navigate'
import { fromNote, noteCell, noteChanged, wholeNote } from './notePath'

/**
 * How the rest of Obsidian's syntax looks in a note (see obsidianSyntax.ts):
 * highlights, comments, tags, block ids, footnotes, and the HTML that
 * notes use most, such as `<u>`, `<br>` and colored `<span>`s.
 *
 * In live preview the markers hide while the cursor is elsewhere, as for
 * bold text: a footnote reads as a small raised number, and a definition
 * starts with its number. A click on a footnote's number goes to its
 * definition, and a click on a definition's number goes back to where it
 * is first referred to. In the other modes, Cmd-click (Ctrl-click on
 * Windows and Linux) does the same.
 */

export interface MarkupOptions {
  /** Hide markers while the cursor is elsewhere, as live preview does. */
  hideMarks: boolean
}

// --------------------------------------------------------------- Numbers

/** The footnotes of the note being edited, kept up to date. */
export const footnoteField = StateField.define<Footnotes>({
  create: (state) => footnotesOf(state),
  update: (value, tr) =>
    tr.docChanged || tr.effects.some((effect) => effect.is(noteChanged))
      ? // The cell's own edit, which the note has yet to get: the note still has the text before it.
        footnotesOf(tr.state, tr.docChanged && !tr.annotation(fromNote) ? tr.startState : undefined)
      : value
})

/**
 * The footnotes of the note; in a table cell's editor, of the whole note
 * around it, at their places in the note (see cellStart).
 */
function footnotesOf(state: EditorState, before?: EditorState): Footnotes {
  const cell = state.facet(noteCell)
  if (!cell) return findFootnotes(state.doc.toString())
  // The note's editor gets the cell's edits after the cell does.
  return findFootnotes(wholeNote(state, before ? before.doc.length : state.doc.length))
}

/** Where the editor's text starts in the note: not at 0 in a table cell's editor. */
export const cellStart = (state: EditorState): number => state.facet(noteCell)?.start() ?? 0

/** The label of the `[^label]` written at `from`–`to`. */
const labelOf = (state: EditorState, from: number, to: number): string => state.sliceDoc(from + 2, to - 1)

/** Moves the cursor to the definition of `label`. False if there is none. */
export function goToDefinition(view: EditorView, label: string): boolean {
  const cell = view.state.facet(noteCell)
  if (cell) return goToDefinition(cell.main, label)
  const definition = view.state.field(footnoteField, false)?.definitions.get(label)
  if (!definition) return false
  rememberJump(view)
  view.dispatch({
    selection: { anchor: definition.textFrom },
    userEvent: 'select.reveal',
    effects: EditorView.scrollIntoView(definition.from, { y: 'center' })
  })
  view.focus()
  return true
}

export function firstFootnoteReference(state: EditorState, label: string): FootnoteReference | undefined {
  return state.field(footnoteField, false)?.references.find((ref) => ref.label === label)
}

/** Moves the cursor to where `label` is first referred to. False if it is nowhere. */
export function goToReference(view: EditorView, label: string): boolean {
  const cell = view.state.facet(noteCell)
  if (cell) return goToReference(cell.main, label)
  const reference = firstFootnoteReference(view.state, label)
  if (!reference) return false
  rememberJump(view)
  view.dispatch({
    selection: { anchor: reference.to },
    userEvent: 'select.reveal',
    effects: EditorView.scrollIntoView(reference.from, { y: 'center' })
  })
  view.focus()
  return true
}

// --------------------------------------------------------------- Widgets

class FootnoteWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly kind: 'ref' | 'inline' | 'def',
    readonly missing: boolean
  ) {
    super()
  }

  eq(other: FootnoteWidget): boolean {
    return other.text === this.text && other.kind === this.kind && other.missing === this.missing
  }

  toDOM(): HTMLElement {
    const element = document.createElement(this.kind === 'def' ? 'span' : 'sup')
    element.className = `cm-footnote-widget cm-footnote-widget-${this.kind}${this.missing ? ' cm-footnote-missing' : ''}`
    element.textContent = this.kind === 'def' ? `${this.text}.` : this.text
    return element
  }

  ignoreEvent(): boolean {
    return false
  }
}

class LineBreakWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    return document.createElement('br')
  }
}

const hide = Decoration.replace({})
const lineBreak = Decoration.replace({ widget: new LineBreakWidget() })
const refMark = Decoration.mark({ class: 'cm-footnote-ref' })
const inlineMark = Decoration.mark({ class: 'cm-inline-footnote' })
const defLabelMark = Decoration.mark({ class: 'cm-footnote-def' })
const tagMark = Decoration.mark({ class: 'cm-hashtag' })

// ------------------------------------------------------------------ HTML

interface HtmlTag extends InlineHtmlTag {
  from: number
  to: number
}

function readTag(state: EditorState, node: SyntaxNode): HtmlTag | null {
  const tag = readInlineTag(state.sliceDoc(node.from, node.to))
  return tag && { ...tag, from: node.from, to: node.to }
}

// ----------------------------------------------------------------- Build

function build(view: EditorView, { hideMarks }: MarkupOptions): DecorationSet {
  const { state } = view
  const notes = state.field(footnoteField)
  const decorations: Range<Decoration>[] = []
  const touched = (from: number, to: number): boolean =>
    selectionTouches(state, from, to)
  const lineTouched = (pos: number): boolean => {
    const line = state.doc.lineAt(pos)
    return touched(line.from, line.to)
  }
  /** The HTML tags of each block, to be paired once the block is done. */
  const htmlByBlock = new Map<number, HtmlTag[]>()

  for (const visible of view.visibleRanges) {
    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      enter(ref) {
        const { name, from, to } = ref
        switch (name) {
          case 'Highlight':
            if (hideMarks && !touched(from, to)) {
              for (let child = ref.node.firstChild; child; child = child.nextSibling) {
                if (child.name === 'HighlightMark') decorations.push(hide.range(child.from, child.to))
              }
            }
            return
          case 'FootnoteRef': {
            const label = labelOf(state, from, to)
            const number = notes.numbers.get(label)
            if (hideMarks && !touched(from, to)) {
              const widget = new FootnoteWidget(number === undefined ? label : String(number), 'ref', number === undefined)
              decorations.push(Decoration.replace({ widget }).range(from, to))
            } else {
              decorations.push(refMark.range(from, to))
            }
            return false
          }
          case 'InlineFootnote': {
            // In the footnote's own preview, render its contents without folding them back into a number.
            const shown = state.field(shownRange, false)?.range
            if (shown && from < shown.from && shown.to < to) return
            // A view plugin may not replace a line break: a footnote over two lines stays as written.
            if (hideMarks && !touched(from, to) && !state.sliceDoc(from, to).includes('\n')) {
              const number = notes.inlineNumbers.get(cellStart(state) + from)
              const widget = new FootnoteWidget(String(number ?? '*'), 'inline', false)
              decorations.push(Decoration.replace({ widget }).range(from, to))
              return false
            }
            decorations.push(inlineMark.range(from, to))
            return
          }
          case 'FootnoteDefLabel': {
            const label = state.sliceDoc(from + 2, to - 2)
            const number = notes.numbers.get(label)
            if (hideMarks && !lineTouched(from) && number !== undefined) {
              const end = state.sliceDoc(to, to + 1) === ' ' ? to + 1 : to
              decorations.push(Decoration.replace({ widget: new FootnoteWidget(String(number), 'def', false) }).range(from, end))
            } else {
              decorations.push(defLabelMark.range(from, to))
            }
            return false
          }
          case 'HashTag':
            decorations.push(tagMark.range(from, to))
            return
          case 'BlockId':
            if (hideMarks && !lineTouched(from)) {
              // With the space before it.
              const start = from > 0 && state.sliceDoc(from - 1, from) === ' ' ? from - 1 : from
              decorations.push(hide.range(start, to))
            }
            return
          case 'HTMLTag': {
            if (!hideMarks) return
            const tag = readTag(state, ref.node)
            if (!tag) return
            if (isLineBreakTag(tag)) {
              if (!touched(from, to)) decorations.push(lineBreak.range(from, to))
              return
            }
            const block = ref.node.parent?.from ?? 0
            const list = htmlByBlock.get(block) ?? []
            list.push(tag)
            htmlByBlock.set(block, list)
            return
          }
        }
        return undefined
      }
    })
  }

  // Formatting tags in pairs: their text takes the tag's look, and the tags
  // hide while the cursor is elsewhere.
  for (const tags of htmlByBlock.values()) {
    const open: HtmlTag[] = []
    for (const tag of tags) {
      if (!tag.closing) {
        open.push(tag)
        continue
      }
      const index = open.map((item) => item.name).lastIndexOf(tag.name)
      if (index === -1) continue
      const start = open[index]
      open.splice(index)
      if (start.name === 'a') {
        const text = state.sliceDoc(start.from, tag.to)
        const id = readAnchor(text)
        if (id && !touched(start.from, tag.to)) decorations.push(anchorLabel(id).range(start.from, tag.to))
        continue
      }
      const style = inlineHtmlStyle(start.name, start.attributes)
      if (style === null || touched(start.from, tag.to)) continue
      // A view plugin may not replace a line break, which a tag may hold, as in `<span` and `style=…>` on two lines.
      if (state.sliceDoc(start.from, start.to).includes('\n') || state.sliceDoc(tag.from, tag.to).includes('\n')) continue
      decorations.push(hide.range(start.from, start.to), hide.range(tag.from, tag.to))
      if (style !== '' && start.to < tag.from) {
        decorations.push(Decoration.mark({ attributes: { style } }).range(start.to, tag.from))
      }
    }
  }
  return Decoration.set(decorations, true)
}

// ---------------------------------------------------------------- Clicks

const isMac = /Mac/.test(navigator.platform)

/** The footnote node at `pos`, if there is one. */
function footnoteNodeAt(view: EditorView, pos: number): SyntaxNode | null {
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, side); node; node = node.parent) {
      if (node.name === 'FootnoteRef' || node.name === 'FootnoteDefLabel') return node
    }
  }
  return null
}

function clickHandler(hideMarks: boolean): Extension {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      if (event.button !== 0 || event.shiftKey || event.altKey) return false
      const target = event.target as HTMLElement | null
      const widget = target?.closest('.cm-footnote-widget-ref, .cm-footnote-widget-def')
      const marked = target?.closest('.cm-footnote-ref, .cm-footnote-def')
      const withKey = isMac ? event.metaKey : event.ctrlKey
      const element = widget && hideMarks ? widget : marked && withKey ? marked : null
      if (!element) return false
      const node = footnoteNodeAt(view, view.posAtDOM(element))
      if (!node) return false
      const done =
        node.name === 'FootnoteRef'
          ? goToDefinition(view, labelOf(view.state, node.from, node.to))
          : goToReference(view, view.state.sliceDoc(node.from + 2, node.to - 2))
      if (!done) return false
      event.preventDefault()
      return true
    }
  })
}

// ---------------------------------------------------------------- Styles

const colors = HighlightStyle.define([
  { tag: highlightTag, backgroundColor: 'var(--highlight)', borderRadius: '2px' },
  { tag: commentTag, color: 'var(--text-faint)' },
  { tag: footnoteTag, color: 'var(--accent)' },
  { tag: hashTagTag, color: 'var(--accent)' },
  { tag: blockIdTag, color: 'var(--text-faint)' }
])

// Scope these styles to the active mode. A base theme would keep styling
// the same marks in plain source after switching from Live Preview.
const theme = EditorView.theme({
  '.cm-footnote-widget': { color: 'var(--accent)', cursor: 'pointer', fontSize: '0.75em', padding: '0 1px' },
  '.cm-footnote-widget-ref, .cm-footnote-widget-inline': { lineHeight: '0' },
  '.cm-footnote-widget-def': { fontSize: '0.85em', marginRight: '6px', fontVariantNumeric: 'tabular-nums' },
  '.cm-footnote-widget:hover': { textDecoration: 'underline' },
  '.cm-footnote-missing': { opacity: '0.6' },
  '.cm-hashtag': {
    backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)',
    borderRadius: '10px',
    padding: '0 6px'
  }
})

/** Obsidian's highlights, comments, tags, block ids, footnotes and HTML in a note. */
export function obsidianMarkup(options: MarkupOptions & { colored: boolean }): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet

      constructor(view: EditorView) {
        this.decorations = build(view, options)
      }

      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        ) {
          this.decorations = build(update.view, options)
        }
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
  return [footnoteField, plugin, clickHandler(options.hideMarks), options.colored ? [syntaxHighlighting(colors), theme] : []]
}
