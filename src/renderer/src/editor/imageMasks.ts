import type { EditorView } from '@codemirror/view'
import type { EditorState } from '@codemirror/state'
import { blankRegion, extent, imageTapeAt, plane, regionStyle, relativePoint, tapeText } from '../../../shared/imageTape'
import type { Region } from '../../../shared/imageTape'
import { dragCrop } from './imageCrop'
import { embedAt } from './imageResize'

export function afterImage(state: EditorState, from: number) {
  const { regions, length } = imageTapeAt(state.sliceDoc(from, state.doc.lineAt(from).to))
  return { from, to: from + length, regions }
}

export function fillMasks(wrap: HTMLElement, tag: string): void {
  const frame = wrap.querySelector<HTMLElement>('.cm-image-frame')
  if (!frame || frame.dataset.tapeText === tag) return
  frame.dataset.tapeText = tag
  frame.querySelectorAll('.picture-cover').forEach((item) => item.remove())
  for (const [index, region] of imageTapeAt(tag).regions.entries()) {
    const cover = document.createElement('span')
    cover.className = 'picture-cover'
    cover.dataset.mask = String(index)
    Object.assign(cover.style, regionStyle(region))
    frame.append(cover)
  }
}

export function paintMask(view: EditorView, wrap: HTMLElement, event: PointerEvent) {
  const node = embedAt(view, wrap)
  const frame = wrap.querySelector<HTMLElement>('.cm-image-frame')
  if (!node || !frame) return
  const { from, to, regions } = afterImage(view.state, node.to)
  const rect = frame.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const start = relativePoint(rect, event.clientX, event.clientY)
  const cover = document.createElement('span')
  cover.className = 'picture-cover'
  cover.style.pointerEvents = 'none'
  frame.append(cover)
  let box: Region = blankRegion
  return {
    move(e: PointerEvent) {
      box = dragCrop(blankRegion, plane, 'draw', start, relativePoint(rect, e.clientX, e.clientY))
      Object.assign(cover.style, regionStyle(box))
    },
    cancel: () => cover.remove(),
    change: () => box.width * rect.width < extent * 3 || box.height * rect.height < extent * 3 ? [] :
      [{ from, to, insert: tapeText([...regions, box]) }]
  }
}

/** All covers swept in one gesture, including on other images, form a single undo. */
export function eraseMasks(view: EditorView, covers: Set<HTMLElement>) {
  const edits = new Map<number, { to: number; regions: Region[]; removed: Set<number> }>()
  for (const cover of covers) {
    const wrap = cover.closest<HTMLElement>('.cm-embed-image')
    const node = wrap && embedAt(view, wrap)
    if (!node) continue
    const entry = edits.get(node.to) ?? { ...afterImage(view.state, node.to), removed: new Set<number>() }
    entry.removed.add(Number(cover.dataset.mask))
    edits.set(node.to, entry)
  }
  return Array.from(edits, ([from, { to, regions, removed }]) => ({
    from, to, insert: tapeText(regions.filter((_, i) => !removed.has(i)))
  }))
}
