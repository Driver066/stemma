import { Crop as CropIcon, RotateCcw, RotateCw, ScanLine, Maximize, Undo2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { dragCrop, grips, turnCrop, turned, whole, type Crop, type Drag, type Point, type Size } from '../editor/imageCrop'
import { imageEdits, type ImageEdit } from '../editor/imageEdit'
import { describeError } from '../errors'
import { recordEvent } from '../exercises/facts'
import { OCR_MAX_SIDE } from '../formulaOcr/picture'
import { t, useLocale } from '../i18n'
import { cropPng, drawCrop } from './imageCanvas'
import './imageEdit.css'

export function ImageEditDialog() {
  const [edit, setEdit] = useState<ImageEdit | null>(null)
  useEffect(() => imageEdits.subscribe(setEdit), [])
  return edit && <EditPicture edit={edit} close={() => setEdit(null)} />
}

function EditPicture({ edit, close }: { edit: ImageEdit; close(): void }) {
  useLocale()
  const dialog = useRef<HTMLDialogElement>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    const photo = new Image()
    photo.crossOrigin = 'anonymous'
    photo.src = edit.url
    void photo.decode().then(
      () => { if (element.open) setImage(photo) },
      () => { if (element.open) setError(t('viewer.cannotShow', { file: edit.file })) }
    )
    return () => element.close()
  }, [edit])

  async function finish(box: Crop, turns: number, scan: boolean, ocr: boolean) {
    if (!image || busy) return
    setBusy(true)
    setError('')
    try {
      const size = turned(image, turns)
      const cropped = box.width !== size.width || box.height !== size.height
      const data = await cropPng(image, turns, box, scan, ocr ? OCR_MAX_SIDE : Infinity)
      if (!dialog.current?.open) return
      if (ocr) {
        edit.recognize(data)
        if (cropped) recordEvent('image-pick-formula')
      } else {
        await edit.save(data, box.width * image.naturalHeight !== box.height * image.naturalWidth)
        if (cropped && dialog.current?.open) recordEvent('image-crop')
      }
      close()
    } catch (reason) {
      setError(describeError(reason))
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="image-edit" aria-labelledby="image-edit-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) close() }}>
      <header>
        <CropIcon size={20} aria-hidden="true" />
        <h2 id="image-edit-title">{t('imageEdit.title')}</h2>
        <span title={edit.file}>{edit.file}</span>
      </header>
      {error && <p role="alert">{error}</p>}
      {image ? <Tools image={image} busy={busy} finish={finish} close={close} /> :
        <footer>
          {!error && <span>{t('preview.loading')}</span>}
          <button className="dialog-button" onClick={close}>{t('dialog.cancel')}</button>
        </footer>}
    </dialog>
  )
}

function Tools({ image, busy, finish, close }: {
  image: HTMLImageElement
  busy: boolean
  finish(box: Crop, turns: number, scan: boolean, ocr: boolean): void
  close(): void
}) {
  const [box, setBox] = useState(() => whole(image))
  const [turns, setTurns] = useState(0)
  const [scan, setScan] = useState(false)
  const [original, setOriginal] = useState(false)
  const size = turned(image, turns)
  const full = box.width === size.width && box.height === size.height
  const changed = !full || turns !== 0 || scan
  const source = useRef<HTMLCanvasElement>(null)
  const result = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ id: number; start: Point; mode: Drag; initial: Crop } | null>(null)
  useLayoutEffect(() => { source.current?.parentElement?.focus() }, [])
  useLayoutEffect(() => {
    drawCrop(source.current!, image, turns, whole(turned(image, turns)), false, 1280)
  }, [image, turns])
  useLayoutEffect(() => {
    if (original) drawCrop(result.current!, image, 0, whole(image), false, 1280)
    else drawCrop(result.current!, image, turns, box, scan, 1280)
  }, [image, turns, box, scan, original])

  const update = (next: Crop) => {
    setBox(next)
    setOriginal(false)
  }
  const turn = (right: boolean) => {
    update(turnCrop(box, size, right))
    setTurns((turns + (right ? 1 : 3)) % 4)
  }
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (busy || drag.current || event.button !== 0 || !event.isPrimary) return
    const target = event.target as HTMLElement
    const grip = grips.find((name) => name === target.dataset.grip)
    const mode = grip ?? (!full && target.closest('.image-edit-box') ? 'move' : 'draw')
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, start: point(event, size), mode, initial: box }
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current
    if (busy || !gesture || gesture.id !== event.pointerId) return
    const end = point(event, size)
    if (gesture.mode === 'draw' && (end.x === gesture.start.x || end.y === gesture.start.y)) return
    update(dragCrop(gesture.initial, size, gesture.mode, gesture.start, end))
  }
  const keys = (event: KeyboardEvent) => {
    if (busy || drag.current) return
    const step = event.altKey ? 10 : 1
    const x = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    const y = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    if (!x && !y) return
    event.preventDefault()
    update(dragCrop(box, size, event.shiftKey ? 'se' : 'move', { x: 0, y: 0 }, { x, y }))
  }
  const width = (n: number) => 100 * n / size.width + '%'
  const height = (n: number) => 100 * n / size.height + '%'
  const frame = { left: width(box.x), top: height(box.y), width: width(box.width), height: height(box.height) }
  return (
    <>
      <div className="image-edit-tools">
        <button disabled={busy} onClick={() => turn(false)}><RotateCcw />{t('pdfTools.rotateLeft')}</button>
        <button disabled={busy} onClick={() => turn(true)}><RotateCw />{t('pdfTools.rotateRight')}</button>
        <button disabled={busy || full} onClick={() => update(whole(size))}><Maximize />{t('imageEdit.full')}</button>
        <label title={t('pdfTools.scanHint')}>
          <input type="checkbox" checked={scan} disabled={busy} onChange={(event) => { setScan(event.target.checked); setOriginal(false) }} />
          {t('pdfTools.scan')}
        </label>
        <button disabled={busy || !changed} onClick={() => { update(whole(image)); setTurns(0); setScan(false) }}>
          <Undo2 />{t('imageEdit.reset')}
        </button>
      </div>
      <div className="image-edit-panes">
        <section>
          <div className="image-edit-caption">
            {t('imageEdit.selection')}
            <output>{box.width} × {box.height} px</output>
          </div>
          <div className="image-edit-stage">
            <div className="image-edit-source" tabIndex={0} role="group" aria-label={t('imageEdit.selection')}
              aria-describedby="image-edit-help" style={{ width: 'min(100cqw, ' + 100 * size.width / size.height + 'cqh)', aspectRatio: String(size.width / size.height) }}
              onPointerDown={start} onPointerMove={move} onLostPointerCapture={() => { drag.current = null }}
              onPointerCancel={() => { if (drag.current) update(drag.current.initial) }} onKeyDown={keys}>
              <canvas ref={source} />
              {!full && <div className="image-edit-shade"><div style={frame} /></div>}
              <div className="image-edit-box" data-full={full} style={frame}>
                {grips.map((grip) => <span key={grip} data-grip={grip} />)}
              </div>
            </div>
          </div>
        </section>
        <section>
          <div className="image-edit-caption">
            {t('imageEdit.preview')}
            <button aria-pressed={original} disabled={busy} onClick={() => setOriginal(!original)}>{t('imageEdit.original')}</button>
          </div>
          <div className="image-edit-stage"><canvas ref={result} /></div>
        </section>
      </div>
      <p id="image-edit-help">{t('imageEdit.help')}</p>
      <footer>
        <button className="dialog-button" disabled={busy} onClick={() => finish(box, turns, scan, true)} title={t('imageEdit.ocrHint')}>
          <ScanLine aria-hidden="true" size={16} />{t('imageEdit.ocr')}
        </button>
        <button className="dialog-button" disabled={busy} onClick={close}>{t('dialog.cancel')}</button>
        <button className="dialog-button" disabled={busy || !changed} data-primary="true"
          title={t('imageEdit.saveHint')} onClick={() => finish(box, turns, scan, false)}>{t('imageEdit.save')}</button>
      </footer>
    </>
  )
}

function point(event: PointerEvent<HTMLDivElement>, size: Size): Point {
  const rect = event.currentTarget.getBoundingClientRect()
  return {
    x: Math.round((event.clientX - rect.left) / rect.width * size.width),
    y: Math.round((event.clientY - rect.top) / rect.height * size.height)
  }
}
