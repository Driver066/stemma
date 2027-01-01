import { syntaxTree } from '@codemirror/language'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, highlightActiveLine, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { baseName } from '../../../shared/paths'
import { onLocaleChange, t } from '../i18n'
import { getSettings, subscribeSettings, updateSettings } from '../settings'
import { DEFINITIONS } from './focus'
import { HeadingPathView } from './headingPath'
import { jsonPath } from './jsonEditing'
import { latexIndex } from './latexLandmarks'
import { notePath } from './notePath'
import { textStopsIn, type Stop } from './textLandmarks'

// Use the editor's incremental parser. Never infer a definition inside a
// string, or rescan a large source file on every keystroke.
const comments = new Set(['Comment', 'LineComment', 'BlockComment'])
const scanWindow = 40_000
function stopsIn(state: EditorState, from: number, to: number): Stop[] {
  const { doc } = state
  const stops: Stop[] = []
  syntaxTree(state).iterate({
    from,
    to,
    enter(node) {
      const comment = comments.has(node.name)
      if (!comment && !DEFINITIONS.has(node.name)) return
      const line = doc.lineAt(node.from)
      const text = doc.sliceString(line.from, Math.min(line.to, line.from + 160)).trim()
      if (comment && !text.startsWith('#') && !text.startsWith('//') && !text.startsWith('/*')) return
      const previous = stops.at(-1)
      if (previous && (previous.line === line.number || (comment && previous.comment && previous.last + 1 >= line.number))) {
        previous.last = Math.max(previous.last, doc.lineAt(node.to).number)
        return
      }
      const label = comment ? text.replace(/^(?:#+|\/\/+|\/\*+)\s*/, '') : text.replace(/[:{]\s*$/, '')
      if (label) stops.push({ line: line.number, last: doc.lineAt(node.to).number, text: label, comment })
    }
  })
  return stops
}

class LandmarkView {
  decorations: DecorationSet = Decoration.none
  private stops: Stop[] = []
  private byLine = new Map<number, Stop>()
  private range = { from: 0, to: 0 }
  private readonly path?: ReturnType<typeof jsonPath>
  private readonly headings?: HeadingPathView
  private readonly bar: HTMLDivElement
  private readonly file = document.createElement('span')
  private readonly scope = document.createElement('span')
  private readonly toggle = document.createElement('button')
  private readonly trail = document.createElement('nav')
  private readonly unsubscribe: () => void
  private readonly untranslate: () => void
  private displayed = ''

  constructor(private readonly view: EditorView, private readonly format: string | null) {
    if (format === 'JSON' || format === 'JSONC') {
      this.path = jsonPath(view, format === 'JSONC')
      this.bar = this.path.strip
    } else {
      this.bar = document.createElement('div')
      this.file.className = 'code-filename'
      this.scope.className = 'code-scope'
      this.bar.append(this.file, this.scope)
      if (format === 'LaTeX' && getSettings().headingPath) this.headings = new HeadingPathView(view, this.bar)
      view.dom.prepend(this.bar)
    }
    this.bar.classList.add('code-context')
    this.toggle.className = 'code-navigation-toggle'
    this.toggle.type = 'button'
    this.toggle.addEventListener('click', () => {
      void updateSettings({ codeNavigator: !getSettings().codeNavigator })
    })
    this.trail.className = 'code-trail'
    this.bar.append(this.toggle)
    view.dom.append(this.trail)
    this.unsubscribe = subscribeSettings(() => this.visibility())
    this.untranslate = onLocaleChange(() => {
      this.displayed = ''
      this.paint()
    })
    this.read()
    this.paint()
  }

  update(update: ViewUpdate): void {
    this.path?.update(update)
    this.headings?.update(update)
    const { state, startState } = update
    const { from, to } = update.view.viewport
    const read = update.docChanged || syntaxTree(startState) !== syntaxTree(state) || from < this.range.from || to > this.range.to
    if (read) this.read()
    if (read || update.viewportChanged || update.selectionSet || this.file.textContent !== baseName(state.facet(notePath)()))
      this.paint()
  }

  private read(): void {
    const { state, viewport } = this.view
    this.range = {
      from: Math.max(0, viewport.from - scanWindow),
      to: Math.min(state.doc.length, viewport.to + scanWindow)
    }
    if (this.format === 'LaTeX' || this.format === 'BibTeX') {
      this.stops = latexIndex(state, this.format === 'BibTeX').stops
    } else {
      this.stops = this.format
        ? textStopsIn(state, this.range.from, this.range.to, this.format)
        : stopsIn(state, this.range.from, this.range.to)
    }
    this.byLine = new Map(this.stops.map((stop) => [stop.line, stop]))
  }

  private visibility(): void {
    const enabled = getSettings().codeNavigator
    this.trail.hidden = !enabled || this.stops.length === 0
    this.toggle.hidden = !!this.format && this.stops.length === 0
    if (this.toggle.getAttribute('aria-pressed') !== String(enabled)) this.toggle.setAttribute('aria-pressed', String(enabled))
  }

  private paint(): void {
    const { state, visibleRanges } = this.view
    const { doc } = state
    const cursor = doc.lineAt(state.selection.main.head).number
    const current = this.stops.findLast((stop) => !stop.comment && stop.line <= cursor && cursor <= stop.last)
    const at = this.stops.findLastIndex((stop) => stop.line <= cursor)
    const start = Math.max(0, Math.min(at - 2, this.stops.length - 5))
    const shown = this.stops.slice(start, start + 5)
    const file = baseName(state.facet(notePath)())
    if (this.file.textContent !== file) this.file.textContent = file
    const scope = current?.text ?? t('code.module')
    if (this.scope.textContent !== scope) {
      this.scope.textContent = scope
      this.scope.title = scope
    }
    if (!this.displayed) {
      this.toggle.title = t('code.toggleNavigator')
      this.toggle.setAttribute('aria-label', this.toggle.title)
      this.trail.setAttribute('aria-label', t('settings.codeNavigator'))
    }
    this.visibility()

    // After a LaTeX environment ends, the enclosing section is active again.
    const active = this.format === 'LaTeX' && current && !this.stops[at]?.comment
      ? this.stops.lastIndexOf(current, at) : at
    const key = JSON.stringify([active - start, shown.map(({ line, text }) => [line, text])])
    if (key !== this.displayed) {
      this.displayed = key
      this.trail.replaceChildren()
      shown.forEach((stop, i) => {
        if (i) this.trail.append(document.createElement('i'))
        const b = document.createElement('button')
        b.type = 'button'
        b.dataset.line = String(stop.line)
        if (stop.line >= 10_000) b.dataset.long = ''
        b.textContent = String(stop.line).padStart(2, '0')
        b.title = t('code.landmark', { line: String(stop.line), name: stop.text })
        b.setAttribute('aria-label', b.title)
        if (i + start === active) b.setAttribute('aria-current', 'location')
        b.onclick = () => {
          const anchor = this.view.state.doc.line(stop.line).from
          this.view.dispatch({
            selection: { anchor },
            effects: EditorView.scrollIntoView(anchor, { y: 'center' }),
            userEvent: 'select'
          })
          this.view.focus()
        }
        this.trail.append(b)
      })
    }
    const marks: Range<Decoration>[] = []
    let last = 0
    for (const visible of visibleRanges) {
      const end = doc.lineAt(visible.to).number
      for (let n = Math.max(last + 1, doc.lineAt(visible.from).number); n <= end; n++) {
        const stop = this.byLine.get(n)
        const classes = []
        if (stop) classes.push(stop.comment ? 'code-section' : 'code-definition')
        if (current && current.line <= n && n <= current.last) classes.push('code-in-scope')
        if (classes.length) marks.push(Decoration.line({ class: classes.join(' ') }).range(doc.line(n).from))
        last = n
      }
    }
    this.decorations = Decoration.set(marks)
  }

  destroy(): void {
    this.unsubscribe()
    this.untranslate()
    this.trail.remove()
    this.headings?.destroy()
    if (this.path) this.path.destroy()
    else this.bar.remove()
  }
}

// Data files have a source view but no definition or scope syntax.
export function codeLandmarks(format: string | null): Extension {
  return [
    highlightActiveLine(),
    format === 'CSV' || format === 'TSV' || format === 'LOG' || format === 'DAT' ? []
      : ViewPlugin.define(view => new LandmarkView(view, format), { decorations: plugin => plugin.decorations })
  ]
}
