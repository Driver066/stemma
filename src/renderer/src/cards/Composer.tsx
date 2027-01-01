import { ArrowDownUp, Eye, Pencil, Plus, TextSelect, X } from 'lucide-react'
import { useRef, useState, useSyncExternalStore } from 'react'
import { addGap, appendSelection, fillGaps, gaps, validCard } from '../../../shared/studyCards'
import type { CardText, Face } from '../../../shared/studyCards'
import { documentInPanel, subscribeStatus } from '../editor/registry'
import { recordEvent } from '../exercises/facts'
import { t } from '../i18n'
import { selectedText } from './selection'
import { CardContent } from './CardContent'

interface Props {
  tab: string | null
  text: CardText
  change: (next: CardText) => void
  save: () => Promise<boolean>
  cancel: () => void
  saving: boolean
  editing?: boolean
}

export function Composer({ tab, text, change, save, cancel, saving, editing }: Props) {
  const front = useRef<HTMLTextAreaElement>(null)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [clearing, setClearing] = useState(false)
  const selection = useSyncExternalStore(subscribeStatus, () => selectedText(tab))
  const cloze = text.kind === 'cloze', single = text.kind === 'single', word = text.kind === 'word'
  const parts = cloze ? gaps(text.front) : []
  const set = (update: Partial<CardText>) => {
    setClearing(false)
    setError('')
    change({ ...text, ...update })
  }
  function hide() {
    const field = front.current
    if (!field) return
    const next = addGap(text.front, field.selectionStart, field.selectionEnd)
    if (next === text.front) return setError(t('cards.badGap'))
    const alternatives = { ...text.alternatives }
    // Typing can remove a whole marker. Never reuse a deleted answer.
    for (const gap of gaps(next)) if (!parts.some((p) => p.id === gap.id)) delete alternatives[gap.id]
    set({ front: next, alternatives })
    recordEvent('cards:cloze')
    field.focus()
  }

  function alternate(id: string, label: string) {
    return <label className="card-field">
      <span>{label}</span>
      <input value={text.alternatives[id] ?? ''} placeholder={t('cards.separate')}
        onChange={(e) => set({ alternatives: { ...text.alternatives, [id]: e.target.value } })} />
    </label>
  }

  function face(side: Face) {
    const isFront = side === 'front'
    const label = word ? t(isFront ? 'cards.term' : 'cards.meaning') :
      cloze ? t(isFront ? 'cards.sentence' : 'cards.extra') : t(`cards.${side}`)
    return <div className="card-field" data-face={side}>
      <div className="card-row">
        <strong>{label}</strong>
        {!preview && <>
          {cloze && isFront && <button type="button" className="card-link" onMouseDown={(e) => e.preventDefault()} onClick={hide}>
            <TextSelect size={13} />{t('cards.hide')}
          </button>}
          <button type="button" disabled={!selection} className="card-link" aria-label={t(isFront ? 'cards.sendFront' : 'cards.sendBack')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const source = tab && documentInPanel(tab)?.path
              if (selection && source) {
                set(appendSelection(text, side, selection, source))
                recordEvent('cards:' + side)
              }
            }}>
            <Plus size={13} />{t('cards.addHere')}
          </button>
        </>}
      </div>
      {preview
        ? <div className="card-paper"><CardContent text={cloze && isFront ? fillGaps(text.front, false) : text[side]} source={text.source} /></div>
        : <textarea aria-label={label} ref={isFront ? front : undefined} rows={cloze && isFront ? 5 : 3}
            placeholder={t('cards.placeholder')} value={text[side]} onChange={(e) => set({ [side]: e.target.value })} />}
    </div>
  }
  return <div className="card-stack">
    <div className="card-type" role="group" aria-label={t('cards.kind')}>
      {(['basic', 'single', 'cloze', 'word'] as const).map((kind) =>
        <button type="button" key={kind} data-kind={kind} aria-pressed={text.kind === kind}
          onClick={() => set({ kind, front: cloze && kind !== 'cloze' ? fillGaps(text.front, true) : text.front })}>{t(`cards.${kind}`)}</button>)}
    </div>
    <div className="card-row">
      <small>Markdown</small>
      {!cloze && !single && <button type="button" className="card-link" onClick={() => set({
        front: text.back, back: text.front,
        alternatives: { ...text.alternatives, term: text.alternatives.meaning ?? '', meaning: text.alternatives.term ?? '' }
      })}><ArrowDownUp size={13} />{t('cards.swap')}</button>}
      <button type="button" className="card-link" onClick={() => setPreview(!preview)}>
        {preview ? <Pencil size={13} /> : <Eye size={13} />}{t(preview ? 'cards.compose' : 'cards.preview')}
      </button>
    </div>
    {cloze && !preview && <small>{t('cards.gapHelp')}</small>}
    {face('front')}
    {cloze && parts.map((part, i) => <div className="card-gap" key={part.from}>
      <div className="card-row">
        <strong>{t('cards.blank', { n: String(i + 1) })} · {part.text}</strong>
        {!preview && <button type="button" title={t('cards.ungap')} aria-label={t('cards.ungap')} className="card-link" onClick={() => {
          const alternatives = { ...text.alternatives }
          delete alternatives[part.id]
          set({ front: text.front.slice(0, part.from) + part.text + text.front.slice(part.to), alternatives })
        }}><X size={14} /></button>}
      </div>
      {!preview && alternate(part.id, t('cards.alternate'))}
    </div>)}
    {cloze && text.front.includes('{{c') && !validCard(text) && <small role="alert">{t('cards.badSyntax')}</small>}
    {error && <small role="alert">{error}</small>}
    {!single && face('back')}
    {single && <small>{t('cards.frontOnly')}</small>}
    {word && !preview && <>
      {alternate('meaning', t('cards.meaningAlt'))}
      {alternate('term', t('cards.spellingAlt'))}
    </>}
    <div className="card-row card-actions">
      <button type="button" disabled={saving} onClick={() => {
        if (!editing && !clearing && (text.front || text.back)) setClearing(true)
        else { cancel(); setClearing(false); setPreview(false); setError('') }
      }}>{t(editing ? 'dialog.cancel' : clearing ? 'cards.confirm' : 'cards.reset')}</button>
      <button className="card-primary" type="button" data-action="save" disabled={saving || !validCard(text)}
        onClick={async () => { if (await save()) { setPreview(false); setClearing(false) } }}>
        {t(editing ? 'cards.save' : 'cards.make')}
      </button>
    </div>
    {!editing && !selection && <small>{t('cards.hint')}</small>}
  </div>
}
