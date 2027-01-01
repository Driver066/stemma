import { useEffect, useRef, useState } from 'react'
import { Check, Headphones, X } from 'lucide-react'
import { answers, fillGaps, grades, intervals, matches, options, plain, rate } from '../../../shared/studyCards'
import type { Practice, StudyCard, Grade } from '../../../shared/studyCards'
import { hasCjk } from '../../../shared/spell/prose'
import { stopReading, voiceFor, voices } from '../editor/readAloud'
import { localSpeech } from './localSpeech'
import { t } from '../i18n'
import { CardContent } from './CardContent'

export function intervalLabel(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000))
  if (minutes < 60) return t('cards.minutes', { n: String(minutes) })
  if (minutes < 1440) return t('cards.hours', { n: String(Math.round(minutes / 60)) })
  return t('cards.days', { n: String(Math.round(minutes / 1440)) })
}

/** Only speak on request. Cancel a pending voice lookup or utterance if
 * the user moves on or hides the panel before it finishes. */
function Dictation({ term, active }: { term: string; active: boolean }) {
  const playing = useRef<AbortController | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => () => playing.current?.abort(), [active, term])
  async function play() {
    playing.current?.abort()
    const request = new AbortController()
    playing.current = request
    const { signal } = request
    setFailed(false)
    const chinese = hasCjk(term)
    const voice = voiceFor((await voices()).filter((v) => v.localService), chinese)
    if (signal.aborted) return
    const fallback = () => {
      if (!signal.aborted) localSpeech(term, chinese, signal).catch(() => { if (!signal.aborted) setFailed(true) })
    }
    stopReading()
    if (!voice || typeof SpeechSynthesisUtterance === 'undefined') return fallback()
    try {
      const speech = new SpeechSynthesisUtterance(term)
      speech.lang = voice.lang
      speech.voice = voice
      speech.rate = 0.9
      const cancel = () => speechSynthesis.cancel()
      signal.addEventListener('abort', cancel, { once: true })
      speech.onend = () => signal.removeEventListener('abort', cancel)
      speech.onerror = () => {
        signal.removeEventListener('abort', cancel)
        fallback()
      }
      speechSynthesis.speak(speech)
    } catch {
      fallback()
    }
  }
  return <div className="card-stack">
    <button type="button" className="card-speak" onClick={play}><Headphones size={22} />{t('cards.play')}</button>
    {failed && <small role="alert">{t('cards.voiceError')}</small>}
  </div>
}

interface Props {
  card: StudyCard
  mode: Practice
  active: boolean
  saving: boolean
  onRate: (next: StudyCard) => void
}

export function Review({ card, mode, active, saving, onRate }: Props) {
  const [input, setInput] = useState<Record<string, string>>({})
  const [revealed, reveal] = useState<Date>()
  const single = card.kind === 'single'
  const cloze = card.kind === 'cloze'
  const prompt = cloze ? fillGaps(card.front, !!revealed) : mode === 'spell' ? card.back : card.front
  const answer = mode === 'spell' || mode === 'listen' ? card.front : card.back
  const expected = answers(card, mode)
  const attempted = expected.some((item) => input[item.id]?.trim())
  const results = expected.map((item) => {
    const accepted = options(card, item)
    return { ...item, accepted, correct: matches(input[item.id] ?? '', accepted) }
  })
  const wrong = attempted && results.some((result) => !result.correct)
  const [opened] = useState(() => new Date())
  const ratingTime = revealed ?? opened
  const dates = mode === 'daily' && (single || revealed) ? intervals(card, ratingTime) : null
  const grade = (value: Grade) => onRate(rate(card, mode, value, wrong, new Date()))
  return <div className="card-stack card-review" data-mode={mode}>
    <div className="card-paper">
      <div className="card-caption">{t(`cards.${card.kind}`)}</div>
      {mode === 'listen' ? <Dictation active={active} term={plain(card.front)} /> : <CardContent text={prompt} source={card.source} />}
      {revealed && answer && <div className="card-solution">
        <div className="card-caption">{t('cards.answer')}</div>
        <CardContent text={answer} source={card.source} />
      </div>}
    </div>
    {!single && !revealed ? <form className="card-stack" onSubmit={(e) => { e.preventDefault(); reveal(new Date()) }}>
      {expected.map((item, i) => <label className="card-field" key={item.id}>
        {cloze ? t('cards.blank', { n: String(i + 1) }) : t('cards.typed')}
        <input value={input[item.id] ?? ''} placeholder={t('cards.type')} spellCheck={false} autoComplete="off"
          onChange={(e) => setInput({ ...input, [item.id]: e.target.value })} />
      </label>)}
      <button className="card-primary" type="submit">{t(attempted ? 'cards.check' : 'cards.reveal')}</button>
    </form> : <>
      {results.map((result, i) => <div key={result.id} className="card-result" data-correct={attempted ? result.correct : undefined}>
        {cloze && <strong>{t('cards.blank', { n: String(i + 1) })}</strong>}
        {attempted && <span>{result.correct ? <Check size={15}/> : <X size={15}/>}
          {t(result.correct ? 'cards.correct' : 'cards.wrong')} · {input[result.id] || '—'}</span>}
        <small>{result.accepted.join(' / ')}</small>
      </div>)}
      <strong>{t('cards.rate')}</strong>
      <div className="card-grades">
        {grades.map((value) => <button type="button" key={value} disabled={saving} data-grade={value} onClick={() => grade(value)}>
          {t((['cards.again', 'cards.hard', 'cards.good', 'cards.easy'] as const)[value - 1])}
          {dates && <small>{intervalLabel(+dates[value].card.due - +ratingTime)}</small>}
        </button>)}
      </div>
    </>}
    {mode !== 'daily' && <small>{t('cards.noSchedule')}</small>}
  </div>
}
