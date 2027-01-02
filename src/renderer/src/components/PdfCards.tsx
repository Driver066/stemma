import { Copy, Ellipsis, ScanEye, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { OCR_MODES, type OcrMode } from '../../../shared/formulaOcr'
import { blankRegion, extent, plane, relativePoint, type Region } from '../../../shared/imageTape'
import { literalExcerpt } from '../../../shared/studyCards'
import type { Citation, Face } from '../../../shared/studyCards'
import type { PageRect } from '../../../shared/synctex'
import { showActions } from '../actions'
import { keepImage, pictureLink } from '../cards/media'
import { sendToCard } from '../cards/selection'
import { dragCrop, grips, type Drag } from '../editor/imageCrop'
import { describeError } from '../errors'
import { notices } from '../fileOps'
import { recognizeFormula } from '../formulaOcr/request'
import { t } from '../i18n'
import { drawPart, type RegionPageView } from './PdfRegionPicker'
import './pdfCards.css'

interface Page extends RegionPageView {
  viewport: RegionPageView['viewport'] & {
    viewBox: number[]
    convertToPdfPoint(x: number, y: number): number[]
  }
}
interface Props {
  selecting: boolean
  pdf: string
  pageView: (number: number) => Page | undefined
  exit: () => void
}
interface Box { page: number; area: Region }
interface TextClip { text: string; citations: Citation[]; rect: DOMRect }

function bounds(page: HTMLElement) {
  const rect = page.getBoundingClientRect()
  return { x: rect.left + page.clientLeft, y: rect.top + page.clientTop, width: page.clientWidth, height: page.clientHeight }
}

function pixels(area: Region, page: HTMLElement): Region {
  const w = page.clientWidth / extent, h = page.clientHeight / extent
  return { x: area.x * w, y: area.y * h, width: area.width * w, height: area.height * h }
}

/** Store PDF points relative to the unrotated page, as for SyncTeX highlights. */
function rectangle({ viewport }: Page, box: Region): PageRect {
  const { viewBox } = viewport
  const [x, y] = viewport.convertToPdfPoint(box.x, box.y)
  const [u, v] = viewport.convertToPdfPoint(box.x + box.width, box.y + box.height)
  return { left: Math.min(x, u) - viewBox[0], top: viewBox[3] - Math.max(y, v), width: Math.abs(u - x), height: Math.abs(v - y) }
}

function selectedText(container: HTMLElement, { pdf, pageView }: Props): TextClip | undefined {
  const selection = window.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed || !container.contains(selection.anchorNode) ||
      !container.contains(selection.focusNode) || !selection.toString().trim()) return
  const range = selection.getRangeAt(0)
  const citations: Citation[] = []
  const fragments = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0)
  for (const el of container.querySelectorAll<HTMLElement>('.page[data-page-number]')) {
    if (!range.intersectsNode(el)) continue
    const page = Number(el.dataset.pageNumber)
    const view = pageView(page)
    if (!view) continue
    const b = bounds(el)
    const rects = fragments.filter((r) => r.left >= b.x - 2 && r.top >= b.y - 2 &&
      r.right <= b.x + b.width + 2 && r.bottom <= b.y + b.height + 2)
      .map((r) => rectangle(view, { x: r.left - b.x, y: r.top - b.y, width: r.width, height: r.height }))
    if (rects.length) citations.push({ pdf, page, rects })
  }
  if (citations.length) return { text: selection.toString().trim(), citations, rect: fragments[fragments.length - 1] }
}

export function PdfCards(props: Props) {
  const { selecting, pageView, pdf, exit } = props
  const layer = useRef<HTMLDivElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  const [box, choose] = useState<Box>()
  const [clip, select] = useState<TextClip>()
  const [drawing, drag] = useState(false)
  const [busy, pending] = useState(false)
  const [feedback, message] = useState('')
  const start = useRef<{ page: number; area: Region; mode: Drag; x: number; y: number } | null>(null)
  const [, redraw] = useState(0)
  const view = box && pageView(box.page)
  const part = view && box && pixels(box.area, view.div)
  const frame = layer.current?.getBoundingClientRect()
  const page = view && bounds(view.div)
  const region = part && page && frame && { left: part.x + page.x - frame.x, top: part.y + page.y - frame.y,
    width: part.width, height: part.height }
  const target = region ?? (clip && frame && { left: clip.rect.left - frame.x, top: clip.rect.top - frame.y,
    width: clip.rect.width, height: clip.rect.height })
  useLayoutEffect(() => {
    const host = layer.current!
    const container = host.parentElement!.querySelector<HTMLElement>('.pdf-container')!
    const update = () => {
      if (!selecting) select(selectedText(container, props))
      else redraw((n) => n + 1)
    }
    const observer = new ResizeObserver(update)
    observer.observe(host)
    if (view) observer.observe(view.div)
    if (toolbar.current) observer.observe(toolbar.current)
    container.addEventListener('scroll', update)
    if (!selecting) document.addEventListener('selectionchange', update)
    return () => {
      observer.disconnect()
      container.removeEventListener('scroll', update)
      document.removeEventListener('selectionchange', update)
    }
  }, [view?.div, !!target, drawing, selecting, pdf])
  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => message(''), 1800)
    return () => clearTimeout(timer)
  }, [feedback])

  function down(event: PointerEvent<HTMLDivElement>) {
    if (!selecting || event.button !== 0 || busy || !event.isPrimary) return
    const at = event.target as HTMLElement
    if (at.closest('.pdf-card-actions')) return
    const editing = !!at.closest('.pdf-card-box') && box
    const element = editing ? view?.div : [...layer.current!.parentElement!.querySelectorAll<HTMLElement>('.page[data-page-number]')]
      .find((node) => {
        const b = bounds(node)
        return event.clientX >= b.x && event.clientX <= b.x + b.width && event.clientY >= b.y && event.clientY <= b.y + b.height
      })
    if (!element) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = relativePoint(bounds(element), event.clientX, event.clientY)
    const page = Number(element.dataset.pageNumber)
    start.current = { ...point, page, area: editing ? box.area : blankRegion, mode: editing ? (at.dataset.grip as Drag || 'move') : 'draw' }
    message('')
    drag(true)
    if (!editing) choose(undefined)
  }

  function move(event: PointerEvent<HTMLDivElement>, done = false) {
    const action = start.current
    if (!action) return
    const el = pageView(action.page)?.div
    if (done) { start.current = null; drag(false) }
    if (!el) return
    const end = relativePoint(bounds(el), event.clientX, event.clientY)
    const area = dragCrop(action.area, plane, action.mode, action, end)
    const p = pixels(area, el)
    if (p.width >= 4 && p.height >= 4) choose({ area, page: action.page })
    else if (action.mode === 'draw') choose(undefined)
  }

  const take = async (action: Face | 'image' | 'copy' | OcrMode) => {
    if (busy) return
    if (clip && (action === 'front' || action === 'back')) {
      sendToCard.publish({ text: literalExcerpt(clip.text), citations: clip.citations, face: action, source: pdf })
      window.getSelection()?.removeAllRanges()
      select(undefined)
      return
    }
    if (!view || !part || !box) return
    pending(true)
    const citations = [{ pdf, page: box.page, rects: [rectangle(view, part)] }]
    try {
      const data = await drawPart(view, part)
      if (!layer.current) return
      if (!data) throw new Error(t('cards.imageFailed'))
      if (action === 'copy') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([Uint8Array.from(data)], { type: 'image/png' }) })])
        message(t('cards.copied'))
      } else if (action === 'image' || action === 'front' || action === 'back') {
        const path = await keepImage(data, pdf)
        if (!layer.current) return
        sendToCard.publish({ face: action === 'image' ? 'front' : action, text: pictureLink(path), source: pdf,
          picture: action === 'image' ? { path, regions: [] } : undefined, citations })
        message(t('cards.added'))
      } else {
        recognizeFormula({ kind: 'picture', data, mode: action, pdf: { path: pdf, page: box.page } }, null,
          (face, text) => sendToCard.publish({ face, text, source: pdf, citations }))
      }
    } catch (error) { notices.publish(describeError(error)) } finally { pending(false) }
  }
  const width = toolbar.current?.offsetWidth ?? 310, height = toolbar.current?.offsetHeight ?? 40
  const visible = frame && target && !drawing && target.top + target.height > 0 && target.top < frame.height
  return <div ref={layer} className="pdf-card-layer" data-selecting={selecting} tabIndex={-1}
    onPointerDown={down} onPointerMove={move} onPointerUp={(e) => move(e, true)}
    onPointerCancel={() => { start.current = null; drag(false) }}
    onWheel={(e) => {
      if (!selecting || drawing) return
      const container = layer.current?.parentElement?.querySelector('.pdf-container')
      container?.scrollBy(e.deltaX, e.deltaY)
    }}>
    {region && <div className="pdf-card-box" style={region}>{grips.map((grip) =>
      <i key={grip} className="region-grip" data-grip={grip}/>)}</div>}
    {visible && <div ref={toolbar} className="pdf-card-actions" role="toolbar" aria-label={t('cards.area')}
      onMouseDown={(e) => e.preventDefault()} style={{
        left: Math.max(4, Math.min(frame.width - width - 4, target.left + (target.width - width) / 2)),
        top: Math.max(4, target.top + target.height + height + 10 <= frame.height ? target.top + target.height + 8 :
          target.top > height + 10 ? target.top - height - 8 : frame.height - height - 5)
      }}>
      <button type="button" disabled={busy} onClick={() => void take('front')}>{t('cards.toFront')}</button>
      <button type="button" disabled={busy} onClick={() => void take('back')}>{t('cards.toBack')}</button>
      {box && <>
        <button type="button" disabled={busy} title={t('cards.makeMask')} aria-label={t('cards.makeMask')} onClick={() => void take('image')}>
          <ScanEye size={15}/>{t('cards.occlusion')}</button>
        <button type="button" disabled={busy} title={t('browser.copyImage')} aria-label={t('browser.copyImage')} onClick={() => void take('copy')}><Copy size={15}/></button>
        <button type="button" disabled={busy} aria-haspopup="menu" title={t('cards.convert')} aria-label={t('cards.convert')}
          onClick={(e) => void showActions(e, OCR_MODES.map((mode) => ({ label: t(`ocr.mode.${mode}`), run: () => take(mode) })))}>
          <Ellipsis size={15}/></button>
        <button type="button" title={t('cards.exit')} aria-label={t('cards.exit')} onClick={exit}><X size={14}/></button>
      </>}
      {feedback && <span role="status">{feedback}</span>}
    </div>}
  </div>
}
