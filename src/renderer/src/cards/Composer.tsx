import { ArrowDownUp, Eye, Pencil, Plus, TextSelect, X } from 'lucide-react'
import { useRef, useState, useSyncExternalStore } from 'react'
import { addGap, appendSelection, defaultChoices, fillGaps, gaps, validCard } from '../../../shared/studyCards'
import type { CardText, Face } from '../../../shared/studyCards'
import { documentInPanel, subscribeStatus } from '../editor/registry'
import { recordEvent } from '../exercises/facts'
import { workspaceFiles } from '../links/fileIndex'
import { t } from '../i18n'
import { selectedText } from './selection'
import type { EditorView } from '@codemirror/view'
import { Sources } from './Sources'
import { ChoiceFields } from './ChoiceFields'
import { PictureField } from './PictureField'
import { CardEditor } from './CardEditor'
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
  const front = useRef<EditorView>(null)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState('')
  const [clearing, setClearing] = useState(false)
  const selection = useSyncExternalStore(subscribeStatus, () => selectedText(tab))
  const cloze = text.kind === 'cloze', single = text.kind === 'single', word = text.kind === 'word'
  const choice = text.kind === 'choice', image = text.kind === 'occlusion'
  const parts = cloze ? gaps(text.front) : []
  const set = (update: Partial<CardText>) => {
    setClearing(false)
    setError('')
    change({ ...text, ...update })
  }
  function hide() {
    const field = front.current
    if (!field) return
    const { from, to } = field.state.selection.main
    const next = addGap(text.front, from, to)
    if (next === text.front) return setError(t('cards.badGap'))
    const alternatives = { ...text.alternatives }
    // Typing can remove a whole marker. Never reuse a deleted answer.
    for (const gap of gaps(next)) if (!parts.some((p) => p.id === gap.id)) delete alternatives[gap.id]
    const insert = next.slice(from, to + next.length - text.front.length)
    field.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, scrollIntoView: true })
    set({ front: next, alternatives })
    recordEvent('cards:cloze')
    field.focus()
  }

  function alternate(id: string, label: string) {
    const values = text.alternatives[id] ?? []
    const update = (next: string[]) => set({ alternatives: { ...text.alternatives, [id]: next } })
    return <div className="card-alternatives" role="group" aria-label={label}>
      {values.map((value, i) => <div className="card-option" key={i}>
        <CardEditor label={label + ' ' + (i + 1)} source={text.source} value={value}
          change={(s) => update(values.map((v, at) => at === i ? s : v))} />
        <button type="button" className="card-link" aria-label={t('cards.removeAlt', { n: String(i + 1) })}
          onClick={() => update(values.filter((_, at) => at !== i))}><X size={14} /></button>
      </div>)}
      <button type="button" className="card-link" onClick={(event) => {
        const group = event.currentTarget.parentElement
        update([...values, ''])
        requestAnimationFrame(() => group?.querySelectorAll<HTMLElement>('.cm-content')[values.length]?.focus())
      }}><Plus size={13} />{t('cards.addAlt')}</button>
    </div>
  }

  function face(side: Face) {
    const isFront = side === 'front'
    const label = word ? t(isFront ? 'cards.term' : 'cards.meaning') :
      cloze || choice || image ? t(isFront ? (cloze ? 'cards.sentence' : 'cards.question') : 'cards.extra') : t(`cards.${side}`)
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
                set(appendSelection(text, side, selection, source, workspaceFiles()))
                recordEvent('cards:' + side)
              }
            }}>
            <Plus size={13} />{t('cards.addHere')}
          </button>
        </>}
      </div>
      {preview
        ? <div className="card-paper"><CardContent text={cloze && isFront ? fillGaps(text.front, false) : text[side]} source={text.source} /></div>
        : <CardEditor label={label} value={text[side]} source={text.source} hint={t('cards.placeholder')}
            cloze={cloze && isFront} editorRef={isFront ? front : undefined} change={(value) => set({ [side]: value })} />}
    </div>
  }
  return <div className="card-stack">
    <div className="card-type" role="group" aria-label={t('cards.kind')}>
      {(['basic', 'single', 'cloze', 'word', 'choice', 'occlusion'] as const).map((kind) =>
        <button type="button" key={kind} data-kind={kind} aria-pressed={text.kind === kind}
          onClick={() => set({ kind, choices: kind === 'choice' ? text.choices ?? defaultChoices() : text.choices,
            front: cloze && kind !== 'cloze' ? fillGaps(text.front, true) : text.front })}>{t(`cards.${kind}`)}</button>)}
    </div>
    <div className="card-row">
      <small>{t(image ? 'cards.occlusion' : 'cards.live')}</small>
      {!cloze && !single && !choice && !image && <button type="button" className="card-link" onClick={() => set({
        front: text.back, back: text.front,
        alternatives: { ...text.alternatives, term: text.alternatives.meaning ?? [], meaning: text.alternatives.term ?? [] }
      })}><ArrowDownUp size={13} />{t('cards.swap')}</button>}
      <button type="button" className="card-link" onClick={() => setPreview(!preview)}>
        {preview ? <Pencil size={13} /> : <Eye size={13} />}{t(preview ? 'cards.compose' : 'cards.preview')}
      </button>
    </div>
    {cloze && !preview && <small>{t('cards.gapHelp')}</small>}
    {(!image || !!text.front) && face('front')}
    {image && <PictureField picture={text.picture} preview={preview} change={(picture) => set({ picture })}/>}
    {choice && <ChoiceFields card={text} preview={preview} change={set}/>}
    <Sources items={text.citations}/>
    {cloze && !preview && parts.map((part, i) => <div className="card-gap" key={part.id}>
      <div className="card-row">
        <strong>{t('cards.blank', { n: String(i + 1) })} · {part.text}</strong>
        <button type="button" title={t('cards.ungap')} aria-label={t('cards.ungap')} className="card-link" onClick={() => {
          const alternatives = { ...text.alternatives }
          delete alternatives[part.id]
          set({ front: text.front.slice(0, part.from) + part.text + text.front.slice(part.to), alternatives })
        }}><X size={14} /></button>
      </div>
      {alternate(part.id, t('cards.alternate'))}
    </div>)}
    {cloze && text.front.includes('{{c') && !validCard(text) && <small role="alert">{t('cards.badSyntax')}</small>}
    {error && <small role="alert">{error}</small>}
    {!single && face('back')}
    {single && <small>{t('cards.frontOnly')}</small>}
    {word && !preview && alternate('meaning', t('cards.meaningAlt'))}
    <div className="card-row card-actions">
      <button type="button" disabled={saving} onClick={() => {
        if (!editing && !clearing && (text.front || text.back || text.picture)) setClearing(true)
        else { cancel(); setClearing(false); setPreview(false); setError('') }
      }}>{t(editing ? 'dialog.cancel' : clearing ? 'cards.confirm' : 'cards.reset')}</button>
      <button className="card-primary" type="button" data-action="save" disabled={saving || !validCard(text)}
        onClick={async () => { if (await save()) { setPreview(false); setClearing(false) } }}>
        {t(editing ? 'cards.save' : 'cards.make')}
      </button>
    </div>
    {!image && !editing && !selection && <small>{t('cards.hint')}</small>}
  </div>
}
