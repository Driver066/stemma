import { isolateHistory } from '@codemirror/commands'
import { syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { labFence, readLab, writeLab } from '../../../shared/lab/session'
import type { Kind, Session } from '../../../shared/lab/session'
import { Lab } from '../lab/Lab'
import { t } from '../i18n'
import { isReading, selectionTouches } from './reading'

interface Block {
  kind: Kind
  from: number
  to: number
  start: number
  end: number
  source: string
  below: boolean
  locked: boolean
}

// Preserve the active component (clock, wire in progress, focus) when a
// gesture writes its result. Undo or a manual edit starts a fresh bench.
interface Mount { root: Root; widget: LabWidget; expected?: string; revision: number }
const mounted = new WeakMap<HTMLElement, Mount>()

class LabWidget extends WidgetType {
  constructor(readonly block: Block) { super() }

  eq(other: LabWidget): boolean {
    const a = this.block, b = other.block
    return a.kind === b.kind && a.from === b.from && a.to === b.to && a.start === b.start &&
      a.end === b.end && a.source === b.source && a.below === b.below && a.locked === b.locked
  }

  toDOM(view: EditorView) {
    const dom = document.createElement('div')
    dom.className = 'cm-lab'
    mounted.set(dom, { root: createRoot(dom), widget: this, revision: 0 })
    this.updateDOM(dom, view)
    return dom
  }

  updateDOM(dom: HTMLElement, view: EditorView) {
    const host = mounted.get(dom)
    if (!host) return false
    const b = this.block, previous = host.widget.block
    if (previous.kind !== b.kind || (previous.source !== b.source && host.expected !== b.source)) host.revision++
    host.widget = this
    host.expected = undefined
    const data = readLab(b.kind, b.source)
    const active = () => mounted.get(dom)?.widget === this && !view.state.readOnly && !isReading(view.state)
    const edit = () => {
      if (!active()) return
      view.dispatch({ selection: { anchor: b.start }, scrollIntoView: true })
      view.focus()
    }
    const save = (next: Session) => {
      if (!active()) return
      const source = writeLab(next)
      if (source === b.source) return
      host.expected = source
      view.dispatch({ changes: { from: b.start, to: b.end, insert: source + '\n' }, annotations: isolateHistory.of('full'), userEvent: 'input.lab' })
    }
    const insert = (table: string) => {
      if (!active()) return
      view.dispatch({ changes: { from: b.to, insert: '\n\n' + table + '\n' }, annotations: isolateHistory.of('full'), userEvent: 'input.table' })
    }
    host.root.render(data
      ? <Lab key={host.revision} data={data} save={save} edit={!b.below && !b.locked ? edit : undefined} insert={insert} locked={b.locked} />
      : <div className="lab-error" role="alert">{t('lab.invalid')}</div>)
    return true
  }

  ignoreEvent() { return true }

  destroy(dom: HTMLElement) {
    const host = mounted.get(dom)
    mounted.delete(dom)
    if (host) queueMicrotask(() => host.root.unmount())
  }
}

function build(state: EditorState): DecorationSet {
  const ranges: Range<Decoration>[] = []
  const { doc } = state
  syntaxTree(state).iterate({ enter(node) {
    if (node.name !== 'FencedCode') return
    const info = node.node.getChild('CodeInfo')
    const kind = info && labFence(doc.sliceString(info.from, info.to))
    if (!kind || node.node.getChildren('CodeMark').length < 2) return false
    const first = doc.lineAt(node.from), last = doc.lineAt(node.to)
    // Only rewrite complete top-level blocks, never quote/list prefixes.
    if (first.from !== node.from || last.number <= first.number) return false
    const start = first.to + 1, end = last.from
    const source = doc.sliceString(start, Math.max(start, end - 1))
    const below = selectionTouches(state, node.from, node.to) || !readLab(kind, source)
    const widget = new LabWidget({ kind, from: node.from, to: node.to, start, end, source, below,
      locked: state.readOnly || isReading(state) })
    ranges.push(below ? Decoration.widget({ widget, block: true, side: 1 }).range(last.to)
      : Decoration.replace({ widget, block: true }).range(first.from, last.to))
    return false
  } })
  return Decoration.set(ranges, true)
}

export const labPreview = StateField.define<DecorationSet>({
  create: build,
  update(value, tr) {
    return tr.docChanged || tr.selection || tr.reconfigured || isReading(tr.state) !== isReading(tr.startState) ||
      syntaxTree(tr.startState) !== syntaxTree(tr.state) ? build(tr.state) : value
  },
  provide: field => EditorView.decorations.from(field)
})
