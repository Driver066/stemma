import { Plus, X } from 'lucide-react'
import type { CardText, Choice } from '../../../shared/studyCards'
import { t } from '../i18n'
import { CardContent } from './CardContent'
import { CardEditor } from './CardEditor'

export function ChoiceFields({ card, preview, change }: {
  card: CardText
  preview: boolean
  change: (update: Partial<CardText>) => void
}) {
  const choices = card.choices ?? []
  const edit = (at: number, updates: Partial<Choice>) => change({
    choices: choices.map((choice, i) => i === at ? { ...choice, ...updates } :
      updates.correct && !card.multiple ? { ...choice, correct: false } : choice)
  })
  return <div className="card-stack card-choice-fields">
    <div className="card-row"><strong>{t('cards.correctChoices')}</strong>
      <div className="choice-style">{[false, true].map((multiple) =>
        <button type="button" disabled={preview} key={String(multiple)} aria-pressed={!!card.multiple === multiple}
          onClick={() => change({ multiple, choices: multiple ? choices : choices.map((item, i) => ({
            ...item, correct: i === choices.findIndex((entry) => entry.correct)
          })) })}>{t(multiple ? 'cards.multi' : 'cards.radio')}</button>)}</div>
    </div>
    {choices.map(({ text, correct }, i) => {
      const n = String(i + 1)
      return <div className="card-option choice-entry" key={i}>
        <input type={card.multiple ? 'checkbox' : 'radio'} aria-label={t('cards.asCorrect', { n })}
          checked={correct} disabled={preview} onChange={(event) => edit(i, { correct: event.target.checked })}/>
        {preview ? <CardContent text={text} source={card.source}/> :
          <CardEditor label={t('cards.option', { n })} value={text} source={card.source}
            hint={t('cards.option', { n })} change={(value) => edit(i, { text: value })}/>}
        {!preview && <button type="button" className="card-link" aria-label={t('cards.removeChoice', { n })}
          disabled={choices.length <= 2} onClick={() => change({ choices: choices.filter((_, at) => at !== i) })}><X size={14}/></button>}
      </div>
    })}
    {!preview && <button type="button" className="card-link" onClick={() => change({ choices: [...choices, { text: '', correct: false }] })}>
      <Plus size={14}/>{t('cards.addChoice')}</button>}
  </div>
}
