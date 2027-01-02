import { Check, FileDown, Layers, List, Pencil, Plus, Settings2, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { blankCard, createCard, fillGaps, plain } from '../../../shared/studyCards'
import type { CardText, Deck, StudyCard } from '../../../shared/studyCards'
import { recordEvent } from '../exercises/facts'
import { t, useLocale } from '../i18n'
import { PanelHeader } from '../panels/PanelHeader'
import { AnkiImport } from './AnkiImport'
import { Composer } from './Composer'
import { useLibrary } from './library'
import type { CardDraft } from './selection'
import { Study, type StudyRequest } from './Study'
import './cards.css'

interface Props {
  active: boolean
  root: string
  tab: string | null
  draft: CardDraft
  openTab: (request: StudyRequest) => void
}
const sections = [['create', Plus], ['browse', List], ['study', Layers]] as const
type Section = typeof sections[number][0]
const nameOf = (deck: Deck) => deck.name || t('cards.default')

function DeckForm({ deck, names, saving, empty, save, remove, cancel }: {
  deck?: Deck
  names: string[]
  saving: boolean
  empty: boolean
  save: (next: Deck) => void
  remove: () => void
  cancel: () => void
}) {
  const [name, setName] = useState(deck ? nameOf(deck) : '')
  const [limit, setLimit] = useState(String(deck?.newLimit ?? 10))
  const [confirm, setConfirm] = useState(false)
  const duplicate = names.some((v) => v.toLowerCase() === name.trim().toLowerCase())
  return <form className="card-stack card-plan" onSubmit={(e) => {
    e.preventDefault()
    if (name.trim() && !duplicate) save({ id: deck?.id ?? crypto.randomUUID(), name: name.trim(), newLimit: Number(limit) })
  }}>
    <strong>{t(deck ? 'cards.deckSettings' : 'cards.newDeck')}</strong>
    <label className="card-field">{t('cards.deckName')}
      <input required autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
    </label>
    {duplicate && <small role="alert">{t('cards.duplicate')}</small>}
    <label className="card-row">{t('cards.limit')}
      <input type="number" min={0} max={9999} step={1} required value={limit} onChange={(e) => setLimit(e.target.value)} />
    </label>
    <div className="card-row card-actions">
      <button type="button" onClick={cancel}>{t('dialog.cancel')}</button>
      <button type="submit" className="card-primary" disabled={duplicate || !name.trim() || saving}>{t('dialog.save')}</button>
    </div>
    {deck && empty && names.length > 0 && <button type="button" className="card-delete" disabled={saving}
      onClick={() => confirm ? remove() : setConfirm(true)}>{t(confirm ? 'cards.confirm' : 'cards.deleteDeck')}</button>}
  </form>
}

function Browse({ cards, saving, edit, remove }: {
  cards: StudyCard[]
  saving: boolean
  edit: (card: StudyCard) => void
  remove: (id: string) => void
}) {
  const locale = useLocale()
  const [limit, setLimit] = useState(100)
  const [query, setQuery] = useState('')
  const [deleting, setDeleting] = useState('')
  const results = cards.filter((c) => ([c.front, c.back, ...(c.choices ?? []).map((item) => item.text)].join('\n')).toLowerCase().includes(query.toLowerCase().trim()))
  return <div className="card-stack">
    <input type="search" aria-label={t('cards.search')} placeholder={t('cards.search')}
      value={query} onChange={(e) => { setQuery(e.target.value); setLimit(100); setDeleting('') }} />
    {!results.length && <p>{t('cards.noResults')}</p>}
    {results.slice(-limit).reverse().map((item) => <div key={item.id} className="card-item">
      <button type="button" className="card-open" onClick={() => edit(item)}>
        <small>{t(`cards.${item.kind}`)} · {item.started ? item.schedule.due.toLocaleDateString(locale) : t('cards.new')}
          {item.trouble && ' · ' + t('cards.mistakes')}</small>
        <strong>{item.kind === 'occlusion' ? t('cards.occlusion') : plain(item.kind === 'cloze' ? fillGaps(item.front, false) : item.front) || t('cards.image')}</strong>
        {item.kind !== 'single' && item.back && <span>{plain(item.back)}</span>}
      </button>
      {deleting === item.id ? <div className="card-stack">
        <button type="button" className="card-delete" disabled={saving} onClick={() => remove(item.id)}>{t('cards.confirm')}</button>
        <button type="button" onClick={() => setDeleting('')}>{t('dialog.cancel')}</button>
      </div> : <>
        <button type="button" className="card-link" title={t('cards.edit')} aria-label={t('cards.edit')} onClick={() => edit(item)}><Pencil size={14}/></button>
        <button type="button" className="card-link" title={t('cards.remove')} aria-label={t('cards.remove')} onClick={() => setDeleting(item.id)}><Trash2 size={14}/></button>
      </>}
    </div>)}
    {results.length > limit && <button type="button" onClick={() => setLimit(limit + 100)}>{t('cards.moreCards')}</button>}
  </div>
}

export function CardsPanel({ active, root, tab, draft, openTab }: Props) {
  useLocale()
  const { data, error, saving, save, reload } = useLibrary(root)
  const text = useSyncExternalStore(draft.subscribe, draft.read)
  const sent = useSyncExternalStore(draft.subscribe, draft.serial)
  const [section, setSection] = useState<Section>(() => text.front || text.back || text.picture ? 'create' : 'browse')
  const deckKey = 'stemma.studyDeck:' + root
  const [deckId, setDeckId] = useState(() => localStorage.getItem(deckKey) ?? 'default')
  const [importing, lockImport] = useState(false)
  const [deckForm, setDeckForm] = useState<'new' | 'edit' | 'import'>()
  const [editing, setEditing] = useState<StudyCard>()
  const [notice, setNotice] = useState('')
  const header = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (sent) {
      setSection('create')
      setDeckForm(undefined)
      setNotice('')
    }
  }, [sent])
  useEffect(() => {
    const parent = header.current?.closest('.sidebar-view')
    if (parent) parent.scrollTop = 0
  }, [section, sent, deckForm, editing?.id])
  const alert = error && <div role="alert">{error} <button type="button" onClick={reload}>{t('cards.retry')}</button></div>
  if (!data) return <div className="study-panel">{alert || t('cards.loading')}</div>
  const decks = data.decks
  const deck = decks.find((item) => item.id === deckId) ?? decks[0]
  const cards = data.cards.filter((card) => card.deck === deck.id)
  const stale = editing && data.cards.find((c) => c.id === editing.id)?.version !== editing.version
  const choose = (id: string) => {
    setDeckId(id)
    localStorage.setItem(deckKey, id)
    setDeckForm(undefined)
    setNotice('')
    setEditing(undefined)
  }
  const replace = (next: StudyCard) => save({ ...data, cards: data.cards.map((c) => c.id === next.id ? next : c) })
  const create = async () => {
    const card = createCard(text, deck.id, new Date())
    if (!await save({ ...data, cards: [...data.cards, card] })) return false
    if (draft.read() === text) draft.set(blankCard())
    recordEvent('cards:create')
    if (text.kind === 'choice' || text.kind === 'occlusion') recordEvent('cards:' + text.kind)
    setNotice(t('cards.created', { name: nameOf(deck) }))
    return true
  }
  const deckOptions = decks.map((item) => <option key={item.id} value={item.id}>{nameOf(item)}</option>)
  return <div className="study-panel card-stack" ref={header}>
    <PanelHeader title={t('cards.title')} help={t('cards.help')} detail={t('cards.total', { n: String(cards.length) })} />
    <div className="card-row card-deck">
      <select aria-label={t('cards.deck')} value={deck.id} disabled={saving || importing} onChange={(e) => choose(e.target.value)}>{deckOptions}</select>
      <button type="button" disabled={importing} aria-label={t('cards.newDeck')} title={t('cards.newDeck')} onClick={() => setDeckForm('new')}><Plus size={16} /></button>
      <button type="button" disabled={importing} aria-label={t('cards.deckSettings')} title={t('cards.deckSettings')} onClick={() => setDeckForm('edit')}><Settings2 size={16} /></button>
      <button type="button" disabled={importing || saving} aria-label={t('cards.anki')} title={t('cards.anki')} onClick={() => setDeckForm('import')}><FileDown size={16}/></button>
    </div>
    {alert}
    {deckForm === 'import' ? <AnkiImport data={data} lock={lockImport} cancel={() => setDeckForm(undefined)}
      save={async (next, id) => {
        if (await save(next)) {
          choose(id)
          setSection('browse')
          setNotice(t('cards.ankiDone', { n: String(next.cards.length - data.cards.length) }))
        }
      }} /> : deckForm ? <DeckForm key={deckForm + deck.id} deck={deckForm === 'edit' ? deck : undefined}
      names={decks.filter((d) => deckForm === 'new' || d.id !== deck.id).map(nameOf)}
      saving={saving} empty={!cards.length} cancel={() => setDeckForm(undefined)}
      save={async (next) => {
        const result = deckForm === 'new' ? [...decks, next] : decks.map((d) => d.id === deck.id ? next : d)
        if (await save({ ...data, decks: result })) choose(next.id)
      }}
      remove={async () => {
        const rest = decks.filter((d) => d.id !== deck.id)
        if (!cards.length && rest.length && await save({ ...data, decks: rest })) choose(rest[0].id)
      }} /> : <>
      <div className="card-tabs">
        {sections.map(([id, Icon]) => <button type="button" key={id} data-section={id} aria-pressed={section === id}
          onClick={() => { setSection(id); setNotice('') }}><Icon size={14} />{t(`cards.${id}`)}</button>)}
      </div>
      {notice && <div role="status" className="card-notice"><Check size={14} />{notice}</div>}
      {section === 'create' && <>
        <Composer key={sent} tab={tab} text={text} saving={saving} save={create}
          change={(next) => { setNotice(''); draft.set(next) }}
          cancel={() => { setNotice(''); draft.set(blankCard()) }} />
      </>}
      {section === 'study' && <Study key={deck.id} active={active} deck={deck} cards={cards} saving={saving}
        save={replace} openTab={openTab} create={() => setSection('create')} />}
      {section === 'browse' && (editing ? <>
        {stale && <div role="alert">{t('cards.stale')}</div>}
        <label className="card-field">{t('cards.deck')}
          <select value={editing.deck} onChange={(e) => setEditing({ ...editing, deck: e.target.value })}>{deckOptions}</select>
        </label>
        <Composer tab={tab} editing text={editing} saving={saving || !!stale} cancel={() => setEditing(undefined)}
          change={(next: CardText) => setEditing({ ...editing, ...next })}
          save={async () => {
            if (stale || !decks.some((d) => d.id === editing.deck) || !await replace({ ...editing, version: editing.version + 1 })) return false
            choose(editing.deck)
            return true
          }} />
      </> : !cards.length ? <div className="card-stack card-finished">
        <Layers size={30} />
        <p>{t('cards.emptyDeck')}</p>
        <button type="button" className="card-primary" onClick={() => setSection('create')}>{t('cards.make')}</button>
      </div> : <Browse key={deck.id} cards={cards} saving={saving} edit={setEditing}
        remove={(id) => void save({ ...data, cards: data.cards.filter((card) => card.id !== id) })} />)}
    </>}
  </div>
}
