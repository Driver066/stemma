import { Minus, QrCode, RefreshCw, Tablet, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { drawingName, isTextNote, serializeScene } from '../../../shared/drawing'
import type { IpadStatus } from '../../../shared/ipad'
import { INK_HEIGHT, INK_WIDTH } from '../../../shared/ipad'
import { insertDrawing } from '../drawing/insertDrawing'
import { describeError } from '../errors'
import { openPath, toasts } from '../fileOps'
import { t, useLocale } from '../i18n'
import { canLeaveIpad, inkDrawing, markIpadUnsaved, mergeUpdate, showIpad } from './board'
import { drawInk } from './ink'
import './desktop.css'

function Preview({ strokes, preview }: IpadStatus) {
  const paper = useRef<HTMLCanvasElement>(null)
  const live = useRef<HTMLCanvasElement>(null)
  const drawn = useRef<IpadStatus['strokes']>([])
  useEffect(() => {
    const ctx = paper.current!.getContext('2d')!
    // Keep the rasterized sheet on append. Only erasing or reordering needs
    // a full repaint, even after hundreds of lines.
    const last = drawn.current
    const extend = last.length <= strokes.length && last.every((line, index) => strokes[index] === line)
    if (!extend) ctx.clearRect(0, 0, INK_WIDTH, INK_HEIGHT)
    for (let i = extend ? last.length : 0; i < strokes.length; i++) drawInk(ctx, strokes[i])
    drawn.current = strokes
  }, [strokes])
  useEffect(() => {
    const ctx = live.current!.getContext('2d')!
    ctx.clearRect(0, 0, INK_WIDTH, INK_HEIGHT)
    if (preview) drawInk(ctx, preview)
  }, [preview])
  return (
    <div className="ipad-preview" data-strokes={strokes.length} data-preview={!!preview}>
      <canvas ref={paper} width={INK_WIDTH} height={INK_HEIGHT} />
      <canvas ref={live} width={INK_WIDTH} height={INK_HEIGHT} />
      {!strokes.length && !preview && <span>{t('ipad.blank')}</span>}
    </div>
  )
}

/** A nonmodal sheet: typing, changing tabs and selecting an insertion point still work. */
export function IpadBoard({ activePath }: { activePath: string | null }) {
  useLocale()
  const [open, setOpen] = useState(false)
  const [mini, setMini] = useState(false)
  const [addresses, setAddresses] = useState<string[]>([])
  const [address, setAddress] = useState('')
  const [status, setStatus] = useState<IpadStatus | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const phase = status?.phase
  const hasInk = !!status?.strokes.length
  const closed = phase === 'closed'

  async function refresh() {
    setError('')
    try {
      const available = await window.stemma.ipad.addresses()
      setAddresses(available)
      setAddress(available[0] ?? '')
    } catch (e) { setError(describeError(e)) }
  }

  useEffect(() => showIpad.subscribe(() => {
    if (!open) void refresh()
    setOpen(true)
    setMini(false)
  }), [open])

  useEffect(() => {
    if (!open) return
    const unlisten = window.stemma.ipad.onChange((change) => {
      setStatus((last) => last && mergeUpdate(last, change))
    })
    return () => {
      unlisten()
      markIpadUnsaved(false)
      void window.stemma.ipad.stop()
    }
  }, [open])

  const dirty = hasInk || !!status?.preview || !!status?.pending || phase === 'offline'
  useEffect(() => {
    markIpadUnsaved(dirty)
  }, [dirty])

  if (!open) return null

  function dismiss() {
    setOpen(false)
    setError('')
    setStatus(null)
    markIpadUnsaved(false)
  }

  async function run(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await task() } catch (e) { setError(describeError(e)) } finally { setBusy(false) }
  }

  function end() {
    void run(async () => {
      if (phase !== 'offline' && await window.stemma.ipad.finish()) return
      if (window.confirm(t('ipad.incomplete'))) await window.stemma.ipad.stop()
    })
  }

  async function save(insert: boolean) {
    if (!status || !hasInk) return
    const scene = inkDrawing(status.strokes)
    if (insert && activePath) {
      if (!await insertDrawing(activePath, scene)) {
        setError(t('ipad.insertFailed'))
        return
      }
    } else {
      const saved = await window.stemma.drafts.saveAs(drawingName(new Date()), serializeScene(scene))
      if (!saved) return
      if (saved.inWorkspace) openPath(saved.inWorkspace)
      toasts.publish(t('drafts.saved', { file: saved.path }))
    }
    dismiss()
  }

  if (mini) return (
    <button type="button" className="ipad-mini" onClick={() => setMini(false)}>
      <Tablet size={16} /> {phase ? t(`ipad.${phase}`) : t('ipad.connect')}
    </button>
  )

  return (
    <section className="ipad-dialog" role="dialog" aria-label={t('ipad.connect')}>
      <header>
        <Tablet size={18} />
        <strong>{t('ipad.title')}</strong>
        <button type="button" className="icon-button" title={t('ipad.hide')} aria-label={t('ipad.hide')} onClick={() => setMini(true)}>
          <Minus size={16} />
        </button>
        <button type="button" className="icon-button" title={t('tabMenu.close')} aria-label={t('tabMenu.close')} disabled={busy}
          onClick={() => { if (canLeaveIpad()) dismiss() }}>
          <X size={16} />
        </button>
      </header>
      {(!status || (closed && !hasInk)) && <>
        {closed && <p role="status">{t('ipad.expired')}</p>}
        <p>{t('ipad.explain')}</p>
        <div className="ipad-network">
          <label htmlFor="ipad-host">{t('ipad.host')}</label>
          <select id="ipad-host" disabled={busy || !addresses.length} value={address} onChange={(e) => setAddress(e.target.value)}>
            {addresses.map((host) => <option key={host}>{host}</option>)}
          </select>
          <button type="button" className="icon-button" title={t('ipad.refresh')} aria-label={t('ipad.refresh')} onClick={() => void refresh()}><RefreshCw size={15} /></button>
        </div>
        {!addresses.length && <p>{t('ipad.noAddress')}</p>}
        <p className="ipad-trust">{t('ipad.trust')}</p>
        <footer>
          <button type="button" className="settings-button settings-button-primary" disabled={!address || busy}
            onClick={() => void run(async () => setStatus(await window.stemma.ipad.start(address)))}>
            <QrCode size={15} />{t('ipad.qr')}
          </button>
        </footer>
      </>}
      {phase === 'pairing' && status && <>
        <p>{t('ipad.scan')}</p>
        <QRCodeSVG className="ipad-qr" value={status.url} size={210} level="M" marginSize={4} title={t('ipad.qr')} />
        <code className="ipad-url">{status.url}</code>
        <p className="muted">{t('ipad.troubleshoot')}</p>
      </>}
      {phase === 'waiting' && <p>{t('ipad.peer', { peer: status?.peer ?? '' })}</p>}
      {status && phase !== 'pairing' && phase !== 'waiting' && (!closed || hasInk) && <>
        <div className="ipad-state" role="status" data-phase={phase}>
          {t(`ipad.${status.phase}`)}
          {status.pending > 0 && !closed && <span>{t('ipad.pending', { count: String(status.pending) })}</span>}
        </div>
        <Preview {...status} />
        {phase === 'offline' && <p>{t('ipad.reconnect')}</p>}
        {closed && <p>{t(activePath && isTextNote(activePath) ? 'ipad.after' : 'ipad.needNote')}</p>}
      </>}
      {status && !closed && <footer>
        <button type="button" className="settings-button" disabled={busy} onClick={end}>{t(phase === 'online' && busy ? 'ipad.finishing' : 'ipad.end')}</button>
        {phase === 'waiting' && <button type="button" className="settings-button settings-button-primary" disabled={busy}
          onClick={() => void run(() => window.stemma.ipad.approve())}>{t('ipad.allow')}</button>}
      </footer>}
      {closed && hasInk && <footer>
        <button type="button" className="settings-button" disabled={busy} onClick={() => void run(() => save(false))}>{t('ipad.save')}</button>
        <button type="button" className="settings-button settings-button-primary" disabled={busy || !activePath || !isTextNote(activePath)}
          onClick={() => void run(() => save(true))}>{t('drafts.drawing.insert')}</button>
      </footer>}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
