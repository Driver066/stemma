import { useLayoutEffect, useRef, useState } from 'react'
import type { ComponentProps } from 'react'
import { flushSync } from 'react-dom'
import { EditorView } from '@codemirror/view'
import { CellEditor } from './CellEditor'

const batchSize = 16

/** One queue per notebook. Drain it even when the user never scrolls. */
export class EditorQueue {
  private pending = new Map<Element, () => void>()
  private observer?: IntersectionObserver
  private frame = 0

  private mount = (element: Element): void => {
    const start = this.pending.get(element)
    this.remove(element)
    start?.()
  }

  private remove(element: Element): void {
    this.pending.delete(element)
    this.observer?.unobserve(element)
    if (!this.pending.size) {
      cancelAnimationFrame(this.frame)
      this.frame = 0
    }
  }

  private next = (): void => {
    this.frame = 0
    let count = 0
    for (const element of this.pending.keys()) {
      this.mount(element)
      if (++count === batchSize) break
    }
    if (this.pending.size) this.frame = requestAnimationFrame(this.next)
  }

  add(element: Element, start: () => void): () => void {
    this.observer ??= new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) this.mount(entry.target)
    }, { rootMargin: '500px' })
    this.observer.observe(element)
    this.pending.set(element, start)
    if (!this.frame) this.frame = requestAnimationFrame(this.next)
    return () => this.remove(element)
  }
}

type Props = ComponentProps<typeof CellEditor> & { queue: EditorQueue; index: number; selected: boolean }

/**
 * Start with the first batch and any target of a command or search. Keep the
 * other cells' sources and line boxes in place. Once mounted, an editor never
 * returns to the queue, so scrolling and moving cells preserve their history.
 */
export function StagedEditor({ queue, index, selected, ...props }: Props) {
  const immediate = index < batchSize || selected || props.autoFocus || props.type !== 'code'
  const [stage, setStage] = useState<'queued' | 'preparing' | 'ready'>(immediate ? 'ready' : 'queued')
  const preview = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (stage === 'ready') return
    if (immediate) setStage('ready')
    else if (stage === 'queued') return queue.add(preview.current!, () => setStage('preparing'))
    else {
      // Let the whole batch perform CodeMirror's initial font and selection
      // measurements detached, before inserting any of its DOM into the page.
      const frame = requestAnimationFrame(() => setStage('ready'))
      return () => cancelAnimationFrame(frame)
    }
  }, [stage, immediate, queue])

  // A pointer or Tab can reach a cell before IntersectionObserver has fired.
  const activate = (coords?: { x: number; y: number }): void => {
    const body = preview.current?.parentElement
    flushSync(() => setStage('ready'))
    const dom = body?.querySelector<HTMLElement>('.nb-editor > .cm-editor')
    const view = dom && EditorView.findFromDOM(dom)
    if (!view) return
    const anchor = coords && view.posAtCoords(coords)
    if (anchor != null) view.dispatch({ selection: { anchor } })
    view.focus()
  }
  const ready = immediate || stage === 'ready'
  return (
    <>
      {(ready || stage === 'preparing') && <CellEditor {...props} preparing={!ready} />}
      {!ready && (
        <div
          className="nb-editor"
          ref={preview}
          tabIndex={0}
          onFocus={() => activate()}
          onPointerDown={(event) => activate({ x: event.clientX, y: event.clientY })}
          style={{
            whiteSpace: 'pre', fontFamily: 'var(--font-mono)', fontSize: 'calc(var(--editor-font-size) * 0.875)',
            lineHeight: 1.6, padding: '6px var(--editor-inline-padding, 24px)'
          }}
        >{props.initial}{!props.initial || props.initial.endsWith('\n') ? '\u200b' : null}</div>
      )}
    </>
  )
}
