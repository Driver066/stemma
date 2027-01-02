import { parser } from '@lezer/markdown'
import { ClipboardPaste, Copy, ImageUp, RotateCw, ScanLine } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode, ClipboardEvent as ReactClipboardEvent, DragEvent as ReactDragEvent } from 'react'
import { FORMULA_ENGINES, OCR_ENGINE_INFO, OCR_MODES, installCommand, tidyRecognized } from '../../../shared/formulaOcr'
import type { OcrEngine, OcrProgress } from '../../../shared/formulaOcr'
import { workspaceFileUrl } from '../../../shared/api'
import { isImage, isNote } from '../../../shared/links'
import { WORKSPACE_PATH_TYPE } from '../editor/attachments'
import { baseName } from '../../../shared/paths'
import { describeError } from '../errors'
import { getSettings } from '../settings'
import { mathSyntax } from '../editor/mathSyntax'
import { editDocument, editorViewAt } from '../editor/registry'
import { contextAt } from '../editor/snippets/context'
import { workspaceFiles } from '../links/fileIndex'
import { vaultConfig } from '../links/obsidianConfig'
import { recordEvent } from '../exercises/facts'
import { literalExcerpt } from '../../../shared/studyCards'
import { pdfSourceLink, plainTextForNote } from '../formulaOcr/insert'
import { insertLatex } from '../formulas/insert'
import { toasts } from '../fileOps'
import { closeRecognizer, useOcrRequest } from '../formulaOcr/request'
import type { OcrRequest, PdfSource } from '../formulaOcr/request'
import { preparePicture } from '../formulaOcr/picture'
import { joinTextLines } from '../formulaOcr/text'
import type { PreparedPicture } from '../formulaOcr/picture'
import { openSettingsPage } from '../browser/tabs'
import { newTerminal, typeInto } from '../terminal/terminals'
import { t, useLocale } from '../i18n'
import { Tex } from './Tex'
import './formulaOcr.css'

/**
 * Recognizes math in a picture and shows what was read, as LaTeX or Markdown that can
 * be changed and as typeset math, before it goes into the note. Without a
 * model, it says how to install one.
 */
export function FormulaOcrDialog() {
  const request = useOcrRequest()
  return request ? <Recognizer key={request.serial} request={request} /> : null
}

type Phase =
  | { kind: 'waiting' }
  | { kind: 'capturing' }
  | { kind: 'working'; progress: OcrProgress | null; started: number }
  | { kind: 'done'; engine: OcrEngine; seconds: number }
  | { kind: 'missing'; python: string; installed: OcrEngine[]; helper?: boolean }
  | { kind: 'no-python'; command: string }
  | { kind: 'error'; message: string }

// Keep the source with the picture so retries and mode changes count the right input.
type Picture = PreparedPicture & { screenshot: boolean; pdf?: PdfSource; markdownLinks: boolean }

function Recognizer({ request }: { request: OcrRequest }) {
  useLocale()
  const [picture, setPicture] = useState<Picture | null>(null)
  const [cite, setCite] = useState(false)
  const [phase, setPhase] = useState<Phase>({ kind: 'waiting' })
  const [mode, setMode] = useState(() =>
    request.source.kind === 'picture' && request.source.mode ? request.source.mode : getSettings().formulaOcrMode
  )
  const currentMode = useRef(mode)
  const mixed = mode === 'mixed'
  const plain = mode === 'text'
  const [result, setResult] = useState('')
  const [joinLines, setJoinLines] = useState(true)
  const [now, setNow] = useState(Date.now())
  const textRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  /** Counts the pictures given, so that a late answer for an earlier one is dropped. */
  const attempt = useRef(0)
  const alive = useRef(true)
  /** Counts the pictures given, before they are prepared. */
  const given = useRef(0)
  useEffect(() => {
    // Set again on setup, as StrictMode runs setup, cleanup and setup once more.
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const recognize = useCallback(async (prepared: Picture) => {
    const mine = ++attempt.current
    const mode = currentMode.current
    setPhase({ kind: 'working', progress: null, started: Date.now() })
    const stop = window.stemma.formulas.onRecognizeProgress((progress) => {
      if (attempt.current === mine) setPhase((phase) => (phase.kind === 'working' ? { ...phase, progress } : phase))
    })
    try {
      const answer = await window.stemma.formulas.recognize(prepared.png, mode)
      if (!alive.current || attempt.current !== mine) return
      if (answer.ok) {
        setResult(mode === 'formula' ? tidyRecognized(answer.text) : answer.text.trim())
        setPhase({ kind: 'done', engine: answer.engine, seconds: answer.seconds })
        if (answer.text.trim()) {
          recordEvent(mode === 'text' ? 'text-ocr' : 'formula-ocr')
          if (prepared.screenshot) recordEvent('formula-ocr-screenshot')
          if (mode === 'mixed') recordEvent('formula-ocr-mixed')
        }
        requestAnimationFrame(() => textRef.current?.focus())
      } else if (answer.reason === 'missing-helper') {
        setPhase({ kind: 'missing', python: answer.python, installed: [], helper: true })
      } else if (answer.reason === 'missing') {
        const status = await window.stemma.formulas.ocrStatus()
        if (!alive.current || attempt.current !== mine) return
        setPhase({ kind: 'missing', python: answer.python, installed: status.ok ? status.installed : [] })
      } else if (answer.reason === 'no-python') {
        setPhase({ kind: 'no-python', command: answer.command })
      } else if (answer.reason === 'cancelled') {
        setPhase({ kind: 'waiting' })
      } else if (answer.reason === 'timeout') {
        setPhase({ kind: 'error', message: t('ocr.timeout') })
      } else {
        setPhase({ kind: 'error', message: t('ocr.failed', { error: answer.error || '?' }) })
      }
    } catch (error) {
      if (alive.current && attempt.current === mine) setPhase({ kind: 'error', message: t('ocr.failed', { error: describeError(error) }) })
    } finally {
      stop()
    }
  }, [])

  const takePicture = useCallback(
    async (data: Uint8Array | Blob, { type, screenshot = false, pdf }: { type?: string; screenshot?: boolean; pdf?: PdfSource } = {}) => {
      // Counted before it is prepared: a picture given later wins, whichever is ready first.
      const mine = ++given.current
      try {
        const markdownLinks = pdf ? (await vaultConfig()).useMarkdownLinks : false
        const prepared = { ...(await preparePicture(data, type)), screenshot, pdf, markdownLinks }
        if (!alive.current || given.current !== mine) {
          URL.revokeObjectURL(prepared.url)
          return
        }
        setCite(false)
        setPicture((old) => {
          if (old) URL.revokeObjectURL(old.url)
          return prepared
        })
        void recognize(prepared)
      } catch (error) {
        if (alive.current) setPhase({ kind: 'error', message: t('ocr.notPicture', { error: describeError(error) }) })
      }
    },
    [recognize]
  )

  const fromScreen = useCallback(async () => {
    setPhase({ kind: 'capturing' })
    // The dialog is hidden while capturing, so that the math under it can be taken: wait for that to be painted.
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    const answer = await window.stemma.formulas.screenshot().catch((error: unknown) => ({ ok: false as const, reason: 'failed' as const, error: describeError(error) }))
    if (!alive.current) return
    if (answer.ok) {
      void takePicture(answer.data, { screenshot: true })
      return
    }
    if (answer.reason === 'cancelled') {
      // Taking a screenshot was the whole ask: nothing taken, nothing to show.
      if (request.source.kind === 'screenshot' && attempt.current === 0) closeRecognizer()
      else setPhase({ kind: 'waiting' })
    } else if (answer.reason === 'no-tool') {
      setPhase({ kind: 'error', message: t('ocr.noScreenshotTool') })
    } else {
      setPhase({ kind: 'error', message: t('ocr.screenshotFailed', { error: answer.error }) })
    }
  }, [request.source.kind, takePicture])

  const fromClipboard = useCallback(async () => {
    const data = await window.stemma.formulas.clipboardPicture()
    if (!alive.current) return
    if (data) void takePicture(data)
    else setPhase({ kind: 'error', message: t('ocr.noClipboardPicture') })
  }, [takePicture])

  // The picture the request came with, or the way it asked to get one.
  const started = useRef<number | null>(null)
  useEffect(() => {
    // Once for each request, though StrictMode sets effects up twice: one screenshot tool, not two.
    if (started.current === request.serial) return
    started.current = request.serial
    const { source } = request
    if (source.kind === 'screenshot') void fromScreen()
    else if (source.kind === 'clipboard') void fromClipboard()
    else if (source.kind === 'picture') void takePicture(source.data, { type: source.type, pdf: source.pdf })
    // Once, for the request the dialog opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The seconds that tick while a model loads or reads.
  useEffect(() => {
    if (phase.kind !== 'working') return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [phase.kind])

  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture.url)
  }, [picture])

  useEffect(() => {
    dialogRef.current?.focus()
  }, [])

  const close = (): void => {
    if (phase.kind === 'working') window.stemma.formulas.cancelRecognize()
    closeRecognizer()
  }

  const raw = result.trim()
  const multiline = plain && raw.includes('\n')
  const text = multiline && joinLines ? joinTextLines(raw) : raw
  const format = plain ? t('ocr.plain') : mixed ? 'Markdown' : 'LaTeX'
  const target = request.target
  const pdf = picture?.pdf
  const note = pdf && target && isNote(target) && phase.kind === 'done' ? editorViewAt(target)?.state : undefined
  const canCite = note && contextAt(note, note.selection.main.from).mode === 'text'
  const intoCard = (face: 'front' | 'back') => {
    if ((!request.card && !request.replace) || !text) return
    const markdown = mode === 'formula' ? '$$\n' + text + '\n$$' : plain ? literalExcerpt(text) : text
    if (request.replace) request.replace(markdown)
    else request.card?.(face, markdown)
    closeRecognizer()
  }
  const insert = (): void => {
    if (!text) return
    if (request.card || request.replace) return intoCard('front')
    let linked = false
    if (target && editDocument(target, (state) => {
      const value = plain && isNote(target) ? plainTextForNote(state, text) : text
      const link = cite && canCite && pdf && contextAt(state, state.selection.main.from).mode === 'text'
        ? pdfSourceLink(pdf, target, workspaceFiles(), picture.markdownLinks)
        : null
      linked = !!link
      const end = state.selection.main.to
      const separator = end === state.doc.lineAt(end).to ? '\n' : ' '
      return insertLatex(state, value, [], mode === 'formula' && isNote(target), link ? separator + link : '')
    })) {
      if (linked) recordEvent('pdf-ocr-link')
      recordEvent('formula-ocr-insert')
      if (text !== raw) recordEvent('text-ocr-joined')
      closeRecognizer()
      return
    }
    void navigator.clipboard.writeText(text)
    toasts.publish(t('ocr.copiedNoNote', { format }))
    closeRecognizer()
  }
  const copy = (): void => {
    if (!text) return
    void navigator.clipboard.writeText(text).then(() => {
      if (text !== raw) recordEvent('text-ocr-joined')
      toasts.publish(t('ocr.copied', { format }))
    })
  }

  const takeFiles = (files: FileList | null | undefined): boolean => {
    const image = [...(files ?? [])].find((file) => file.type.startsWith('image/'))
    if (!image) return false
    void takePicture(image)
    return true
  }
  const onPaste = (event: ReactClipboardEvent): void => {
    if (takeFiles(event.clipboardData?.files)) event.preventDefault()
  }
  const onDrop = (event: ReactDragEvent): void => {
    // A picture dragged from the file tree comes by its path in the folder.
    const path = event.dataTransfer?.getData(WORKSPACE_PATH_TYPE)
    if (path && isImage(path)) {
      event.preventDefault()
      void fetch(workspaceFileUrl(path))
        .then((response) => response.blob())
        .then((blob) => takePicture(blob))
        .catch((error: unknown) => setPhase({ kind: 'error', message: t('ocr.notPicture', { error: describeError(error) }) }))
      return
    }
    if (takeFiles(event.dataTransfer?.files)) event.preventDefault()
  }

  const working = phase.kind === 'working' || phase.kind === 'capturing'
  const seconds = phase.kind === 'working' ? Math.max(0, Math.floor((now - phase.started) / 1000)) : 0

  return (
    <div className={phase.kind === 'capturing' ? 'ocr-backdrop ocr-capturing' : 'ocr-backdrop'} onMouseDown={close}>
      <div
        ref={dialogRef}
        className="ocr-dialog"
        role="dialog"
        aria-label={t('ocr.title')}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
        onPaste={onPaste}
        onDragOver={(event) => {
          const types = [...event.dataTransfer.types]
          if (types.includes('Files') || types.includes(WORKSPACE_PATH_TYPE)) event.preventDefault()
        }}
        onDrop={onDrop}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            close()
          } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && phase.kind === 'done') {
            event.preventDefault()
            insert()
          }
        }}
      >
        <div className="ocr-header">
          <span className="ocr-title">{t('ocr.title')}</span>
          <span className="ocr-sources">
            <button type="button" className="ocr-source" disabled={working} onClick={() => void fromScreen()}>
              <ScanLine aria-hidden="true" />
              {t('ocr.fromScreen')}
            </button>
            <button type="button" className="ocr-source" disabled={working} onClick={() => void fromClipboard()}>
              <ClipboardPaste aria-hidden="true" />
              {t('ocr.fromClipboard')}
            </button>
            <button type="button" className="ocr-source" disabled={working} onClick={() => fileRef.current?.click()}>
              <ImageUp aria-hidden="true" />
              {t('ocr.fromFile')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => {
                takeFiles(event.target.files)
                event.target.value = ''
              }}
            />
          </span>
        </div>

        <div className="ocr-modes" role="group" aria-label={t('ocr.mode')}>
          {OCR_MODES.map((choice) => (
            <button
              key={choice}
              type="button"
              className="ocr-source"
              aria-pressed={mode === choice}
              onClick={() => {
                if (mode === choice) return
                currentMode.current = choice
                setMode(choice)
                if (picture) void recognize(picture)
              }}
            >
              {t(`ocr.mode.${choice}`)}
            </button>
          ))}
          <span className="settings-hint">{t(plain ? 'ocr.textHint' : mixed ? 'ocr.mixedHint' : 'ocr.formulaHint')}</span>
        </div>
        <div className="ocr-picture" data-empty={picture === null || undefined}>
          {picture ? (
            <PicturePreview key={picture.url} picture={picture} />
          ) : (
            <span className="muted">{phase.kind === 'capturing' ? t('ocr.capturing') : t('ocr.dropHere')}</span>
          )}
        </div>

        {phase.kind === 'working' && (
          <div className="ocr-status" role="status">
            <span className="ocr-spinner" aria-hidden="true" />
            <span>
              {phase.progress?.state === 'loading'
                ? t(phase.progress.engine === 'rapidocr' ? 'ocr.loadingText' : 'ocr.loading', { engine: OCR_ENGINE_INFO[phase.progress.engine].name })
                : phase.progress
                  ? t('ocr.recognizingWith', { engine: OCR_ENGINE_INFO[phase.progress.engine].name })
                  : t('ocr.recognizing')}
              {seconds >= 2 && ` ${t('ocr.seconds', { seconds: String(seconds) })}`}
            </span>
            <button type="button" className="dialog-button" onClick={() => window.stemma.formulas.cancelRecognize()}>
              {t('dialog.cancel')}
            </button>
          </div>
        )}
        {phase.kind === 'error' && (
          <p className="ocr-error" role="alert">
            {phase.message}
          </p>
        )}
        {phase.kind === 'no-python' && (
          <p className="ocr-error" role="alert">
            {t('ocr.noPython', { command: phase.command })}
          </p>
        )}
        {phase.kind === 'missing' && (
          <MissingModel
            python={phase.python}
            installed={phase.installed}
            helper={phase.helper}
            plain={plain}
            onRetry={() => {
              if (picture) void recognize(picture)
            }}
            onClose={closeRecognizer}
          />
        )}

        {phase.kind === 'done' && (
          <>
            <label className="ocr-label" htmlFor="ocr-latex">
              {t(plain ? 'ocr.text' : mixed ? 'ocr.markdown' : 'ocr.latex')}
              <span className="muted">{t('ocr.readBy', { engine: OCR_ENGINE_INFO[phase.engine].name, seconds: phase.seconds.toFixed(1) })}</span>
            </label>
            <textarea
              id="ocr-latex"
              ref={textRef}
              className="ocr-latex"
              value={result}
              spellCheck={false}
              rows={Math.min(8, Math.max(2, result.split('\n').length + 1))}
              onChange={(event) => setResult(event.target.value)}
            />
            {multiline && (
              <label className="ocr-option">
                <input type="checkbox" checked={joinLines} onChange={(event) => setJoinLines(event.target.checked)} />
                {t('ocr.joinLines')}
              </label>
            )}
            <div className="ocr-preview" aria-label={t('ocr.preview')}>
              {!text ? (
                <span className="muted">{t('ocr.emptyResult')}</span>
              ) : plain ? (
                <div className="ocr-paragraph">{text}</div>
              ) : mixed ? (
                <Paragraph text={text} />
              ) : (
                <Tex latex={text} display />
              )}
            </div>
            {pdf && canCite && (
              <label className="ocr-source-option">
                <input type="checkbox" checked={cite} onChange={(event) => setCite(event.target.checked)} />
                {t('ocr.linkPage', { file: baseName(pdf.path), page: String(pdf.page) })}
              </label>
            )}
          </>
        )}

        <div className="ocr-footer">
          <span className="settings-hint">
            {phase.kind === 'done' ? (request.card || request.replace ? 'Markdown' : target ? t('ocr.insertInto', { file: baseName(target) }) : t('ocr.noNote', { format })) : t('ocr.hint')}
          </span>
          {phase.kind === 'done' && picture && (
            <button type="button" className="dialog-button" title={t('ocr.again')} aria-label={t('ocr.again')} onClick={() => void recognize(picture)}>
              <RotateCw aria-hidden="true" />
            </button>
          )}
          <button type="button" className="dialog-button" onClick={close}>
            {t('dialog.cancel')}
          </button>
          {phase.kind === 'done' && (
            <>
              <button type="button" className="dialog-button" disabled={!text} onClick={copy}>
                <Copy aria-hidden="true" />
                {t('ocr.copy')}
              </button>
              {request.card ? <>
                <button type="button" className="dialog-button" disabled={!text} onClick={() => intoCard('back')}>{t('cards.toBack')}</button>
                <button type="button" className="dialog-button" data-primary="true" disabled={!text} onClick={insert}>{t('cards.toFront')}</button>
              </> : <button type="button" className="dialog-button" data-primary="true" disabled={!text || (!target && !request.replace)} onClick={insert}>
                {t(request.replace ? 'cards.replaceOcr' : 'ocr.insert')}
              </button>}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** A full page fits at first. Enlarge it without changing the image sent to OCR. */
function PicturePreview({ picture }: { picture: PreparedPicture }) {
  const [large, setLarge] = useState(false)
  const label = t(large ? 'ocr.fitImage' : 'ocr.zoomImage')
  return (
    <button
      type="button"
      className="ocr-image-zoom"
      aria-label={label}
      title={label}
      aria-pressed={large}
      onClick={() => setLarge(!large)}
    >
      <img src={picture.url} alt={t('ocr.picture')} draggable={false} />
    </button>
  )
}

const paragraphParser = parser.configure(mathSyntax)

/** Use the same math boundaries as the editor. Leave all other OCR output as inert text. */
function Paragraph({ text }: { text: string }) {
  const parts: ReactNode[] = []
  let start = 0
  paragraphParser.parse(text).iterate({
    enter(node) {
      if (node.name !== 'InlineMath' && node.name !== 'BlockMath') return
      const marks = node.node.getChildren('MathMark')
      if (marks.length !== 2) return false
      const display = marks[0].to - marks[0].from === 2
      parts.push(text.slice(start, node.from), <Tex key={node.from} latex={text.slice(marks[0].to, marks[1].from)} display={display} />)
      start = node.to
      return false
    }
  })
  return <div className="ocr-paragraph">{parts}{text.slice(start)}</div>
}

/** What to install, when the Python has no model, with each command to copy or run. */
function MissingModel(props: { plain: boolean; helper?: boolean; python: string; installed: OcrEngine[]; onRetry(): void; onClose(): void }) {
  const engines: readonly OcrEngine[] = props.plain ? ['rapidocr'] : props.helper ? ['pix2text'] : FORMULA_ENGINES
  const [copied, setCopied] = useState<OcrEngine | null>(null)
  return (
    <div className="ocr-missing" role="alert">
      <p>
        {props.plain
          ? t('ocr.missingText', { python: props.python })
          : props.helper
            ? t('ocr.missingHelper', { python: props.python })
            : props.installed.length > 0
              ? t('ocr.missingChosen', { python: props.python, installed: props.installed.map((engine) => OCR_ENGINE_INFO[engine].name).join(', ') })
              : t('ocr.missing', { python: props.python })}
      </p>
      <ul className="ocr-engines">
        {engines.map((engine) => {
          const command = installCommand(props.python, engine, window.stemma.platform === 'win32')
          return (
            <li key={engine}>
              <div className="ocr-engine-name">
                <a href={OCR_ENGINE_INFO[engine].url} target="_blank" rel="noreferrer">
                  {OCR_ENGINE_INFO[engine].name}
                </a>
                <span className="muted">
                  {' '}
                  · {OCR_ENGINE_INFO[engine].license} · {t(`ocr.engine.${engine}`)}
                </span>
              </div>
              <div className="ocr-command">
                <code>{command}</code>
                <button
                  type="button"
                  className="settings-button"
                  onClick={() => {
                    void navigator.clipboard.writeText(command)
                    setCopied(engine)
                  }}
                >
                  {copied === engine ? t('ocr.copiedShort') : t('ocr.copy')}
                </button>
                <button
                  type="button"
                  className="settings-button"
                  onClick={() => {
                    void newTerminal().then((id) => {
                      if (id !== null) typeInto(id, `${command}\r`)
                    })
                  }}
                >
                  {t('ocr.runInTerminal')}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {!props.plain && <p className="settings-hint">{t('ocr.missingHint')}</p>}
      <div className="ocr-missing-actions">
        <button type="button" className="settings-button" onClick={props.onRetry}>
          {t('ocr.checkAgain')}
        </button>
        <button
          type="button"
          className="settings-button"
          onClick={() => {
            props.onClose()
            openSettingsPage('math')
          }}
        >
          {t('ocr.openSettings')}
        </button>
      </div>
    </div>
  )
}
