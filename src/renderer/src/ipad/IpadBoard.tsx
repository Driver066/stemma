import { ChevronLeft, ChevronRight, QrCode, RefreshCw, Unplug } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { drawingName, isTextNote, serializeScene } from '../../../shared/drawing'
import type { IpadStatus } from '../../../shared/ipad'
import { insertDrawing } from '../drawing/insertDrawing'
import { describeError } from '../errors'
import { openPath, toasts } from '../fileOps'
import { t, useLocale } from '../i18n'
import { PanelHeader } from '../panels/PanelHeader'
import { inkPages, markIpadUnsaved, mergeUpdate } from './board'
import { IpadPreview } from './IpadPreview'
import './desktop.css'

interface BoardProps {
  activePath: string | null
  slot: HTMLDivElement | null
  active: boolean
}

/** The panel can be hidden or moved without ending a session or losing unsaved ink. */
export function IpadBoard({ activePath, slot, active }: BoardProps) {
  useLocale()
  const [addresses, setAddresses] = useState<string[]>([])
  const [address, setAddress] = useState('')
  const [status, setStatus] = useState<IpadStatus | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const phase = status?.phase
  // Browsing pages here never changes the page under the Pencil.
  const [review, setReview] = useState<number | null>(null)
  const hasInk = !!status?.pages.some(page => page.length)
  const closed = phase === 'closed'
  const current = status?.page ?? 0
  const viewed = review ?? (closed && status && hasInk && !status.strokes.length
    ? status.pages.findIndex(page => page.length) : current)
  const readyToPair = !status || (closed && !hasInk)

  async function refresh() {
    setError('')
    try {
      const available = await window.stemma.ipad.addresses()
      setAddresses(available)
      setAddress(current => available.includes(current) ? current : available[0] ?? '')
    } catch (e) { setError(describeError(e)) }
  }

  useEffect(() => {
    if (active && readyToPair) void refresh()
  }, [active, readyToPair])

  useEffect(() => {
    const unlisten = window.stemma.ipad.onChange((change) => {
      setStatus((last) => last && mergeUpdate(last, change))
    })
    return () => {
      unlisten()
      markIpadUnsaved(false)
      void window.stemma.ipad.stop()
    }
  }, [])

  const dirty = hasInk || (!closed && (!!status?.preview || !!status?.pending || phase === 'offline'))
  useEffect(() => {
    markIpadUnsaved(dirty)
  }, [dirty])

  if (!slot) return null

  // Reachable only after the server has closed, and after saving or confirming discard.
  function reset() {
    markIpadUnsaved(false)
    setReview(null)
    setStatus(null)
    setError('')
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
    const scene = inkPages(status.pages)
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
    reset()
  }

  const endLabel = t(phase === 'online' && busy ? 'ipad.finishing' : 'ipad.end')
  const endButton = status && !closed && (
    <button type="button" className="settings-button ipad-end" disabled={busy} onClick={end}
      title={endLabel} aria-label={endLabel}>
      <Unplug size={15} aria-hidden="true" /><span>{endLabel}</span>
    </button>
  )

  return createPortal(
    <section className="ipad-dialog" aria-label={t('ipad.title')}>
      <PanelHeader title={t('ipad.title')} help={t('ipad.help')} />
      <div className="ipad-body">
        {readyToPair && <>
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
              onClick={() => void run(async () => {
                setReview(null)
                setStatus(await window.stemma.ipad.start(address))
              })}>
              <QrCode size={15} />{t('ipad.qr')}
            </button>
          </footer>
        </>}
        {phase === 'pairing' && status && <>
          <p>{t('ipad.scan')}</p>
          <QRCodeSVG className="ipad-qr" value={status.url} size={260} level="M" marginSize={4} title={t('ipad.qr')} />
          <code className="ipad-url">{status.url}</code>
          <p className="muted">{t('ipad.troubleshoot')}</p>
        </>}
        {phase === 'waiting' && <p>{t('ipad.peer', { peer: status?.peer ?? '' })}</p>}
        {status && phase !== 'pairing' && phase !== 'waiting' && (!closed || hasInk) && <>
          <div className="ipad-session">
            <div className="ipad-state" role="status" data-phase={phase}>
              {t(`ipad.${status.phase}`)}
              {status.pending > 0 && !closed && <span>{t('ipad.pending', { count: String(status.pending) })}</span>}
            </div>
            {status.pages.length > 1 && <div className="ipad-pages">
              <button type="button" className="icon-button" disabled={!viewed}
                title={t('ipad.previous')} aria-label={t('ipad.previous')} onClick={() => setReview(viewed - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span>{viewed + 1} / {status.pages.length}</span>
              <button type="button" className="icon-button" disabled={viewed + 1 === status.pages.length}
                title={t('ipad.next')} aria-label={t('ipad.next')} onClick={() => setReview(viewed + 1)}>
                <ChevronRight size={16} />
              </button>
              {!closed && <button type="button" className="ipad-fit" aria-pressed={review === null}
                onClick={() => setReview(null)}>{t('ipad.follow', { page: String(current + 1) })}</button>}
            </div>}
            <IpadPreview key={viewed} strokes={status.pages[viewed]} preview={viewed === current ? status.preview : null}
              blank={closed || viewed !== current ? t('ipad.emptyPage') : t('ipad.blank')} />
            {endButton}
          </div>
          {phase === 'offline' && <p>{t('ipad.reconnect')}</p>}
          {closed && status.pages.length > 1 && <p>{t('ipad.allPages')}</p>}
          {closed && <p>{t(activePath && isTextNote(activePath) ? 'ipad.after' : 'ipad.needNote')}</p>}
        </>}
        {(phase === 'pairing' || phase === 'waiting') && <footer>
          {endButton}
          {phase === 'waiting' && <button type="button" className="settings-button settings-button-primary" disabled={busy}
            onClick={() => void run(() => window.stemma.ipad.approve())}>{t('ipad.allow')}</button>}
        </footer>}
        {closed && hasInk && <footer>
          <button type="button" className="settings-button ipad-discard" disabled={busy}
            onClick={() => { if (window.confirm(t('ipad.discard'))) reset() }}>{t('ipad.discardButton')}</button>
          <button type="button" className="settings-button" disabled={busy} onClick={() => void run(() => save(false))}>{t('ipad.save')}</button>
          <button type="button" className="settings-button settings-button-primary" disabled={busy || !activePath || !isTextNote(activePath)}
            onClick={() => void run(() => save(true))}>{t('drafts.drawing.insert')}</button>
        </footer>}
        {error && <p role="alert">{error}</p>}
      </div>
    </section>,
    slot
  )
}
