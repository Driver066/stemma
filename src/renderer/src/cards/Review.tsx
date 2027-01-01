import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { answers, fillGaps, grades, intervals, matches, options, rate } from '../../../shared/studyCards'
import type { Practice, StudyCard, Grade } from '../../../shared/studyCards'
import { t } from '../i18n'
import { CardContent } from './CardContent'

export function intervalLabel(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000))
  if (minutes < 60) return t('cards.minutes', { n: String(minutes) })
  if (minutes < 1440) return t('cards.hours', { n: String(Math.round(minutes / 60)) })
  return t('cards.days', { n: String(Math.round(minutes / 1440)) })
}

interface Props {
  card: StudyCard
  mode: Practice
  saving: boolean
  onRate: (next: StudyCard) => void
}

export function Review({ card, mode, saving, onRate }: Props) {
  const [input, setInput] = useState<Record<string, string>>({})
  const [revealed, reveal] = useState<Date>()
  const single = card.kind === 'single'
  const cloze = card.kind === 'cloze'
  const prompt = cloze ? fillGaps(card.front, !!revealed) : card.front
  const answer = card.back
  const expected = answers(card)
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
      <CardContent text={prompt} source={card.source} />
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
        <div className="card-accepted">
          {result.accepted.slice(cloze ? 0 : 1).map((value, index) =>
            <CardContent key={index} text={value} source={card.source} />)}
        </div>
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
