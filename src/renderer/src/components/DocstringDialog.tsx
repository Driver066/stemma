import { history, historyKeymap, isolateHistory } from '@codemirror/commands'
import { EditorView, keymap, placeholder } from '@codemirror/view'
import { useEffect, useRef, useState } from 'react'
import { editorKeymap } from '../editor/editorKeymap'
import type { DocItem } from '../../../shared/docstrings'
import { docLiteral, formatDoc, initialDraft } from '../editor/docstring'
import type { DocStyle } from '../editor/docstring'
import { docRequests } from '../editor/contextMenu'
import type { DocRequest } from '../editor/contextMenu'
import { mathSnippets } from '../editor/snippets'
import { getActiveSnippets } from '../editor/snippets/active'
import { t, useLocale } from '../i18n'
import { getSettings } from '../settings'
import { DocBody } from './DocBody'
import './docstring.css'

/** Each field owns its undo history and snippet stops until the dialog closes. */
function Field({ label, value, hint, change }: {
  label: string; value: string; hint?: string; change(text: string): void
}) {
  const host = useRef<HTMLDivElement>(null)
  const update = useRef(change)
  update.current = change
  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: value,
      extensions: [
        EditorView.contentAttributes.of({ 'aria-label': label }),
        EditorView.lineWrapping,
        placeholder(hint ?? ''),
        history(),
        getSettings().mathSnippets ? mathSnippets(() => getActiveSnippets().compiled, getSettings, 'field') : [],
        keymap.of([...editorKeymap, ...historyKeymap]),
        EditorView.updateListener.of((event) => {
          if (event.docChanged) update.current(event.state.doc.toString())
        })
      ]
    })
    return () => view.destroy()
  }, [])
  return <div className="doc-field" ref={host} />
}

export function DocstringDialog() {
  const [request, setRequest] = useState<DocRequest | null>(null)
  useEffect(() => docRequests.subscribe(setRequest), [])
  return request && <EditDoc request={request} close={() => setRequest(null)} />
}

function EditDoc({ request, close }: { request: DocRequest; close(): void }) {
  useLocale()
  const { view, target, original } = request
  const dialog = useRef<HTMLDialogElement>(null)
  const [initial] = useState(() => initialDraft(target))
  const [draft, setDraft] = useState(initial.draft)
  const [style, setStyle] = useState(initial.style)
  const [body, setBody] = useState(target.doc)
  const [stale, setStale] = useState(false)
  const doc = initial.freeform ? body : formatDoc(draft, style)
  const path = view.dom.closest<HTMLElement>('[data-path]')?.dataset.path ?? ''
  useEffect(() => {
    const box = dialog.current!
    box.showModal()
    box.querySelector<HTMLElement>('.cm-content')?.focus()
    return () => {
      box.close()
      if (view.dom.isConnected) view.focus()
    }
  }, [])

  const apply = (): void => {
    if (view.state.doc !== original || !view.dom.isConnected || view.state.readOnly) {
      setStale(true)
      return
    }
    view.dispatch({ ...target.change(doc), annotations: isolateHistory.of('full') })
    close()
  }

  const item = (p: DocItem, label: string, change: (next: DocItem) => void, exception = false) => (
    <div className="doc-row">
      <input className="command-prompt-input" aria-label={exception ? t('doc.exception') : t('doc.type', { label })}
        placeholder={exception ? 'ValueError' : t('doc.optionalType')} value={(exception ? p.name : p.type) ?? ''}
        onChange={(event) => change({ ...p, [exception ? 'name' : 'type']: event.target.value })} />
      <Field label={label} value={p.text} hint={t('doc.description')} change={(text) => change({ ...p, text })} />
    </div>
  )
  const invalid = !initial.freeform && draft.raises.some((p) => p.text.trim() && !p.name?.trim())

  return (
    <dialog ref={dialog} className="doc-dialog" aria-label={t('doc.edit')} onCancel={close}>
      <header>
        <strong>{t('doc.edit')}</strong>
        <code>{target.name}</code>
        {!initial.freeform && (
          <select className="settings-tool-select" aria-label={t('doc.style')} value={style}
            onChange={(event) => setStyle(event.target.value as DocStyle)}>
            <option>Google</option><option>NumPy</option><option>reStructuredText</option>
          </select>
        )}
      </header>
      <div className="doc-columns">
        <section>
          <h3>{initial.freeform ? t('doc.body') : t('doc.description')}</h3>
          {initial.freeform ? (
            <>
              <p className="settings-hint">{t('doc.keep')}</p>
              <Field label={t('doc.body')} value={body} change={setBody} />
            </>
          ) : (
            <>
              <Field label={t('doc.description')} value={draft.description} hint={t('doc.summary')}
                change={(description) => setDraft({ ...draft, description })} />
              {draft.params.length > 0 && <h3>{t('functions.params')}</h3>}
              {draft.params.map((p, index) => (
                <div className="doc-parameter" key={index}>
                  <code>{p.name}</code>
                  {item(p, p.name ?? '', (next) => setDraft({ ...draft, params: draft.params.with(index, next) }))}
                </div>
              ))}
              <h3>{t('functions.returns')}</h3>
              {item(draft.returns, t('functions.returns'), (returns) => setDraft({ ...draft, returns }))}
              <h3>{t('functions.raises')}</h3>
              {draft.raises.map((p, index) => (
                <div key={index}>
                  {item(p, t('functions.raises'), (next) => setDraft({ ...draft, raises: draft.raises.with(index, next) }), true)}
                </div>
              ))}
              <button type="button" className="dialog-button"
                onClick={() => setDraft({ ...draft, raises: [...draft.raises, { text: '' }] })}>{t('doc.addException')}</button>
              <h3>{t('functions.examples')}</h3>
              <Field label={t('functions.examples')} value={draft.examples} hint={`>>> ${target.name}(…)`}
                change={(examples) => setDraft({ ...draft, examples })} />
            </>
          )}
        </section>
        <section className="doc-preview">
          <h3>{t('doc.preview')}</h3>
          <DocBody doc={doc} path={path} />
          {doc && <><h3>{t('doc.source')}</h3><pre className="function-card-signature">{docLiteral(doc, '')}</pre></>}
        </section>
      </div>
      <footer>
        <span className="settings-hint">{stale ? t('doc.stale') : invalid ? t('doc.missing') : getSettings().mathSnippets && t('doc.math')}</span>
        <button className="dialog-button" onClick={close}>{t('dialog.cancel')}</button>
        <button className="dialog-button" data-primary="true" disabled={!doc.trim() || doc === target.doc || stale || invalid} onClick={apply}>
          {t('doc.apply')}
        </button>
      </footer>
    </dialog>
  )
}
