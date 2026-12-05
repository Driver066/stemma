import { syntaxTree } from '@codemirror/language'
import { StateEffect } from '@codemirror/state'
import type { Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { findMarkdownLinks, findWikiLinks, resolveMarkdownAddress, resolveWikiTarget } from '../../../shared/links'
import { fileListChanges, workspaceFiles } from '../links/fileIndex'
import { openMarkdownLink, openWikiLink } from '../links/openLink'
import { notePath } from './notePath'

/**
 * Links between notes in the editor. Wiki links are shown as links, dimmer
 * when the note they name does not exist. In live preview their brackets
 * are hidden while the cursor is elsewhere, and a click follows them; in
 * every mode Cmd-click (Ctrl-click on Windows and Linux) does. Markdown
 * links to files of the workspace are followed the same way.
 */

const filesChanged = StateEffect.define<null>()

class SeparatorWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span')
    span.className = 'cm-wikilink-separator'
    span.textContent = ' › '
    return span
  }
}

const hide = Decoration.replace({})
const separator = Decoration.replace({ widget: new SeparatorWidget() })

function linkMark(missing: boolean, rendered: boolean): Decoration {
  const classes = ['cm-wikilink']
  if (missing) classes.push('cm-wikilink-missing')
  if (rendered) classes.push('cm-link-rendered')
  return Decoration.mark({ class: classes.join(' ') })
}

const fileLinkMark = Decoration.mark({ class: 'cm-filelink' })
const fileLinkMarkRendered = Decoration.mark({ class: 'cm-filelink cm-link-rendered' })

function build(view: EditorView, hideMarks: boolean): DecorationSet {
  const { state } = view
  const from = state.facet(notePath)()
  const files = workspaceFiles()
  const decorations: Range<Decoration>[] = []
  const touched = (start: number, end: number): boolean =>
    state.selection.ranges.some((range) => range.from <= end && range.to >= start)

  for (const visible of view.visibleRanges) {
    syntaxTree(state).iterate({
      from: visible.from,
      to: visible.to,
      enter(ref) {
        if (ref.name === 'WikiLink' || ref.name === 'Embed') {
          const [link] = findWikiLinks(state.doc.sliceString(ref.from, ref.to))
          if (!link) return false
          const at = ref.from
          const missing = resolveWikiTarget(link.target, from, files) === null
          const rendered = hideMarks && !touched(ref.from, ref.to)
          decorations.push(linkMark(missing, rendered).range(ref.from, ref.to))
          if (!rendered) return false
          const targetFrom = at + link.targetFrom
          const targetTo = at + link.targetTo
          if (link.alias !== null && link.alias !== '') {
            // Only the shown text remains.
            decorations.push(hide.range(ref.from, ref.to - 2 - link.alias.length))
            decorations.push(hide.range(ref.to - 2, ref.to))
          } else {
            decorations.push(hide.range(ref.from, targetFrom))
            if (link.heading !== null) {
              // [[note#heading]] reads "note › heading"; [[#heading]] just "heading".
              const hash = targetTo
              decorations.push((link.target === '' ? hide : separator).range(hash, hash + 1))
            }
            // A `|` with nothing after it.
            const closeFrom = ref.to - 2
            const end = link.alias === '' ? closeFrom - 1 : closeFrom
            decorations.push(hide.range(end, ref.to))
          }
          return false
        }
        if (ref.name === 'Link' || ref.name === 'Image') {
          const text = state.doc.sliceString(ref.from, ref.to)
          const [link] = findMarkdownLinks(text)
          if (!link || resolveMarkdownAddress(link.address, from, files) === null) return false
          const rendered = hideMarks && !touched(ref.from, ref.to)
          decorations.push((rendered ? fileLinkMarkRendered : fileLinkMark).range(ref.from, ref.to))
          return false
        }
        return undefined
      }
    })
  }
  return Decoration.set(decorations, true)
}

/** The wiki link or Markdown link node at `pos`, if there is one. */
function linkNodeAt(view: EditorView, pos: number): SyntaxNode | null {
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(pos, side); node; node = node.parent) {
      if (node.name === 'WikiLink' || node.name === 'Embed' || node.name === 'Link' || node.name === 'Image') {
        return node
      }
    }
  }
  return null
}

/** Follows the link written between `from` and `to`. True if it was a link that can be followed. */
export function followLinkAt(view: EditorView, from: number, to: number): boolean {
  const text = view.state.doc.sliceString(from, to)
  const notePathNow = view.state.facet(notePath)()
  const [wiki] = findWikiLinks(text)
  if (wiki && wiki.from === 0) {
    void openWikiLink(wiki.target, wiki.heading, notePathNow)
    return true
  }
  const [markdown] = findMarkdownLinks(text)
  if (markdown) {
    void openMarkdownLink(markdown.address, notePathNow)
    return true
  }
  return false
}

const isMac = /Mac/.test(navigator.platform)

function clickHandler(hideMarks: boolean): Extension {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      if (event.button !== 0 || event.shiftKey || event.altKey) return false
      const element = (event.target as HTMLElement | null)?.closest('.cm-wikilink, .cm-filelink')
      if (!element) return false
      const withKey = isMac ? event.metaKey : event.ctrlKey
      const rendered = hideMarks && element.closest('.cm-link-rendered') !== null
      if (!withKey && !rendered) return false
      const pos = view.posAtDOM(element)
      const node = linkNodeAt(view, pos)
      if (!node || !followLinkAt(view, node.from, node.to)) return false
      event.preventDefault()
      return true
    }
  })
}

const theme = EditorView.baseTheme({
  '.cm-wikilink, .cm-wikilink span, .cm-filelink, .cm-filelink span': { color: 'var(--accent)' },
  '.cm-wikilink-missing, .cm-wikilink-missing span': { opacity: '0.65' },
  '.cm-link-rendered': { cursor: 'pointer' },
  '.cm-link-rendered:hover': { textDecoration: 'underline' },
  '.cm-wikilink-separator': { color: 'var(--text-faint)' }
})

/** Wiki links and file links in a note; with `hideMarks`, as in live preview. */
export function wikiLinks(hideMarks: boolean): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet
      stop: () => void
      destroyed = false

      constructor(view: EditorView) {
        this.decorations = build(view, hideMarks)
        // Whether a link leads somewhere can change when files come and go.
        this.stop = fileListChanges.subscribe(() => {
          queueMicrotask(() => {
            if (!this.destroyed) view.dispatch({ effects: filesChanged.of(null) })
          })
        })
      }

      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          update.transactions.some((tr) => tr.effects.some((effect) => effect.is(filesChanged))) ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        ) {
          this.decorations = build(update.view, hideMarks)
        }
      }

      destroy(): void {
        this.destroyed = true
        this.stop()
      }
    },
    { decorations: (plugin) => plugin.decorations }
  )
  return [plugin, clickHandler(hideMarks), theme]
}
