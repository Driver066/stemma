import { createContext, useContext, useState, useEffect } from 'react'
import type { IDockviewPanelProps } from 'dockview-react'
import { Layers } from 'lucide-react'
import { useLibrary } from './library'
import { Study, type StudyRequest } from './Study'
import { t, useLocale } from '../i18n'

// Only the tab belongs to the saved layout. Never persist a question, an
// answer in progress or a command to start a session in Dockview's params.
export const StudyContext = createContext<{ root: string; request?: StudyRequest }>({ root: '' })

export function StudyTab({ api }: IDockviewPanelProps) {
  const { root, request } = useContext(StudyContext)
  const [active, setActive] = useState(api.isActive)
  useEffect(() => {
    const sub = api.onDidActiveChange((event) => setActive(event.isActive))
    return () => sub.dispose()
  }, [api])
  return <StudyPage root={root} active={active} request={request} />
}

export function StudyPage({ root, active, request }: { root: string; active: boolean; request?: StudyRequest }) {
  useLocale()
  const { data, error, reload, saving, save } = useLibrary(root)
  const deckId = request?.deckId ?? localStorage.getItem('stemma.studyDeck:' + root)
  const deck = data?.decks.find((item) => item.id === deckId) ?? data?.decks[0]
  return <div className="study-page">
    <div className="study-panel card-stack">
      {error && <div role="alert">{error} <button onClick={reload}>{t('cards.retry')}</button></div>}
      {data && deck ? <>
        <header className="study-heading">
          <Layers size={22} />
          <h2>{deck.name || t('cards.default')}</h2>
        </header>
        <Study key={deck.id} active={active} deck={deck} cards={data.cards.filter((c) => c.deck === deck.id)}
          saving={saving} request={request}
          save={(next) => save({ ...data, cards: data.cards.map((item) => item.id === next.id ? next : item) })} />
      </> : !error && t('cards.loading')}
    </div>
  </div>
}
