import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { calloutPositions, toggleCallout } from '../editor/callouts'
import { gridSources } from '../editor/tableControls'

/** Transient layout for one Markdown cell. Neither DOM nodes nor editors
 * survive the handoff. The source line identifies a block within a revision. */
export class MarkdownLayout {
  private source?: string
  private readonly open = new Map<number, boolean>()
  private readonly left = new Map<number, number>()

  private match(source: string): void {
    if (source !== this.source) {
      this.source = source
      this.open.clear()
      this.left.clear()
    }
  }

  preview(root: HTMLElement, source: string): () => void {
    source = source.replace(/\r\n?/g, '\n')
    this.match(source)
    const boxes = root.querySelectorAll<HTMLDetailsElement>('details[data-source-line]')
    const tables = root.querySelectorAll<HTMLElement>('.nb-table')
    for (const box of boxes) box.open = this.open.get(Number(box.dataset.sourceLine)) ?? box.open
    for (const table of tables) table.scrollLeft = this.left.get(Number(table.dataset.sourceLine)) ?? 0
    return () => {
      for (const box of boxes) this.open.set(Number(box.dataset.sourceLine), box.open)
      for (const table of tables) this.left.set(Number(table.dataset.sourceLine), table.scrollLeft)
    }
  }

  restore(state: EditorState): EditorState {
    this.match(state.doc.toString())
    if (!this.open.size) return state
    const changes = calloutPositions(state)
      .filter(({ line, open }) => this.open.has(line) && this.open.get(line) !== open)
      .map(({ from }) => toggleCallout.of(from))
    return changes.length ? state.update({ effects: changes }).state : state
  }

  tables(view: EditorView, save: boolean): void {
    for (const table of view.contentDOM.querySelectorAll<HTMLElement>('.cm-table-preview')) {
      const start = gridSources.get(table)?.()[0]?.from
      if (start === undefined) continue
      const line = view.state.doc.lineAt(start).number
      if (save) this.left.set(line, table.scrollLeft)
      else table.scrollLeft = this.left.get(line) ?? 0
    }
  }

  save(view: EditorView): void {
    this.match(view.state.doc.toString())
    for (const { line, open } of calloutPositions(view.state)) this.open.set(line, open)
    this.tables(view, true)
  }
}
