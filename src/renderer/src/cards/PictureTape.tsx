import { Eraser, Eye, EyeOff, Hand, Maximize2, Minus, Plus, Redo2, SquareDashed, Undo2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { blankRegion, extent, plane, regionStyle, relativePoint, swept } from '../../../shared/imageTape'
import type { Region } from '../../../shared/imageTape'
import { createChannel } from '../events'
import { dragCrop, grips } from '../editor/imageCrop'
import type { Drag } from '../editor/imageCrop'
import { describeError } from '../errors'
import { t, useLocale } from '../i18n'
import { PanelHelp } from '../panels/PanelHeader'
import './pictureTape.css'

type Change = (regions: Region[]) => void
interface Props {
  url: string
  regions: Region[]
  change?: Change
  answered?: boolean
  onFullyRevealed?: () => void
}
export const pictureEdits = createChannel<Props>()

export function PictureTapeDialog() {
  const [picture, setPicture] = useState<Props>()
  useEffect(() => pictureEdits.subscribe(setPicture), [])
  return picture && <TapeModal {...picture} close={() => setPicture(undefined)} />
}

function TapeModal({ url, regions, change, answered, close, visible, flip }: Props & {
  close: () => void; visible?: number[]; flip?: (i: number) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, update] = useState(regions)
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="picture-modal" aria-label={t('cards.imageTape')} onCancel={close}
    onKeyDown={(e) => e.stopPropagation()}>
    <div className="picture-modal-body">
      <div className="picture-title"><strong>{t(change ? 'cards.imageTape' : 'cards.occlusion')}</strong>
        <button type="button" aria-label={t('panels.closeHelp')} onClick={close}><X size={17}/></button></div>
      <PictureTape url={url} regions={draft} change={change ? update : undefined}
        expanded answered={answered} visible={visible} flip={flip}/>
      {error && <span role="alert">{error}</span>}
      {change && <div className="picture-buttons">
        <button className="dialog-button" type="button" onClick={close}>{t('dialog.cancel')}</button>
        <button className="dialog-button" type="button" data-primary="true" onClick={() => {
          try { change(draft); close() } catch (e) { setError(describeError(e)) }
        }}>{t('dialog.save')}</button>
      </div>}
    </div>
  </dialog>
}

/** The same editor in a note dialog and in the sidebar. A gesture is one history entry. */
export function PictureTape({ url, regions, change, expanded, answered, visible, flip, onFullyRevealed }: Props & {
  expanded?: boolean; visible?: number[]; flip?: (i: number) => void
}) {
  useLocale()
  const [large, enlarge] = useState(false)
  const [zoom, scale] = useState(1)
  const [tool, select] = useState<'tape' | 'erase' | 'pan'>(change ? 'tape' : 'pan')
  const [all, show] = useState(false)
  const [opened, reveal] = useState<number[]>([])
  const [focus, choose] = useState(-1)
  const [preview, draw] = useState<Region[]>()
  const [undo, past] = useState<Region[][]>([])
  const [redo, future] = useState<Region[][]>([])
  const board = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const gesture = useRef<((e: ReactPointerEvent, end: boolean) => void) | null>(null)
  const toggle = flip ?? ((i: number) => {
    const next = opened.includes(i) ? opened.filter((n) => n !== i) : [...opened, i]
    reveal(next)
    // Only a review advances. A preview and the note can still re-cover every label.
    if (onFullyRevealed && next.length === regions.length) {
      enlarge(false)
      onFullyRevealed()
    }
  })
  const commit = (next: Region[]) => {
    if (!change || next === regions) return
    past([...undo.slice(-49), regions])
    future([])
    change(next)
    reveal([])
  }
  function history(back: boolean) {
    const stack = back ? undo : redo
    if (!stack.length || !change) return
    past(back ? undo.slice(0, -1) : [...undo, regions])
    future(back ? [...redo, regions] : redo.slice(0, -1))
    choose(-1)
    reveal([])
    change(stack[stack.length - 1])
  }
  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || gesture.current) return
    const target = e.target as HTMLElement
    const hit = target.closest<HTMLElement>('[data-cover]')
    const id = hit ? Number(hit.dataset.cover) : -1
    if (!change && hit) return
    if (!change && !expanded) return
    e.preventDefault()
    const frame = board.current!.getBoundingClientRect()
    const x = e.clientX, y = e.clientY
    const start = relativePoint(frame, x, y)
    const pan = scroller.current!
    const left = pan.scrollLeft, top = pan.scrollTop
    const mode = (target.dataset.grip ?? (hit ? 'move' : 'draw')) as Drag
    const removed = new Set<number>()
    let previous = start
    choose(tool === 'tape' ? id : -1)
    const handle = (ev: ReactPointerEvent, end: boolean) => {
      if (ev.pointerId !== e.pointerId) return
      if (end) { gesture.current = null; draw(undefined) }
      if (tool === 'pan') {
        pan.scrollLeft = left + x - ev.clientX
        pan.scrollTop = top + y - ev.clientY
        return
      }
      const point = relativePoint(frame, ev.clientX, ev.clientY)
      let next
      if (tool === 'erase') {
        regions.forEach((r, i) => { if (swept(r, previous, point)) removed.add(i) })
        previous = point
        if (!removed.size) return
        next = regions.filter((_, i) => !removed.has(i))
      } else {
        const box = dragCrop(regions[id] ?? blankRegion, plane, mode, start, point)
        if (box.width * frame.width < extent * 3 || box.height * frame.height < extent * 3) return
        if (id >= 0 && ev.clientX === x && ev.clientY === y) return
        next = id < 0 ? [...regions, box] : regions.map((r, i) => i === id ? box : r)
        if (id < 0) choose(regions.length)
      }
      if (end) commit(next)
      else draw(next)
    }
    gesture.current = handle
    e.currentTarget.setPointerCapture(e.pointerId)
    handle(e, false)
  }
  const action = (name: string, Icon: typeof Eye, run: () => void, disabled = false, pressed?: boolean) =>
    <button type="button" className="icon-button" aria-pressed={pressed} title={name} aria-label={name}
      onClick={run} disabled={disabled}><Icon size={16}/></button>
  return <div className="picture-tape" data-expanded={!!expanded} onKeyDown={(e) => {
    if (change && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault(); e.stopPropagation(); history(!e.shiftKey)
    }
  }}>
    <div className="picture-bar">
      {change && <>
        {action(t('tape.tape'), SquareDashed, () => select('tape'), false, tool === 'tape')}
        {action(t('tape.erase'), Eraser, () => select('erase'), false, tool === 'erase')}
        {action(t(all ? 'tape.hide' : 'tape.show'), all ? EyeOff : Eye, () => show(!all), false, all)}
        {action(t('cards.undo'), Undo2, () => history(true), !undo.length)}
        {action(t('cards.redo'), Redo2, () => history(false), !redo.length)}
        <PanelHelp title={t('cards.imageTape')} help={t('cards.dragHelp')}/>
      </>}
      {expanded ? <>
        {action(t('cards.pan'), Hand, () => select('pan'), false, tool === 'pan')}
        {action(t('cards.smaller'), Minus, () => scale(Math.max(.5, zoom - .25)), zoom <= .5)}
        <button type="button" onClick={() => scale(1)}>{Math.round(zoom * 100)}%</button>
        {action(t('cards.larger'), Plus, () => scale(Math.min(6, zoom + .25)), zoom >= 6)}
      </> : <button type="button" className="picture-expand" onClick={() => enlarge(true)}>
        <Maximize2 size={14}/>{t(change ? 'cards.enlarge' : 'cards.zoom')}</button>}
    </div>
    <div className="picture-scroll" ref={scroller}>
      <div ref={board} className="picture-canvas" style={{ width: zoom * 100 + '%' }} data-operation={tool}
        onPointerDown={down} onPointerMove={(e) => gesture.current?.(e, false)}
        onPointerUp={(e) => gesture.current?.(e, true)} onPointerCancel={() => { gesture.current = null; draw(undefined) }}>
        <img src={url} draggable={false} alt={t('cards.occlusion')}/>
        {!answered && (preview ?? regions).map((r, i) => {
          const shown = change ? all : (visible ?? opened).includes(i)
          const props = { 'data-cover': i, className: 'picture-cover icon-button', 'data-peek': shown, style: regionStyle(r) }
          if (!change) return <button key={i} type="button" {...props}
            aria-pressed={shown} aria-label={t(shown ? 'tape.cover' : 'tape.reveal') + ' ' + (i + 1)} onClick={() => toggle(i)}/>
          return <div {...props} data-active={tool === 'tape' && focus === i} key={i}>
            {tool === 'tape' && grips.map((grip) => <i key={grip} className="region-grip" data-grip={grip}/>)}
          </div>
        })}
      </div>
    </div>
    {large && <TapeModal url={url} regions={regions} answered={answered} visible={opened} flip={toggle}
      change={change ? commit : undefined} close={() => enlarge(false)}/>}
  </div>
}
