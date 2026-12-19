import { plotSourceFromMath } from '../../../shared/plot/fromMath'
import type { RunLanguage } from '../../../shared/run'
import { setInput } from '../calculator/draft'
import { notices } from '../fileOps'
import { t } from '../i18n'
import { showDraft } from '../pageCommands'
import { codeDraft } from './codeDraft'
import { plotDraft } from './plotDraft'

export function sendPlot(latex: string, known?: ReadonlyMap<string, number>): void {
  const source = plotSourceFromMath(latex, known)
  if (!source) return notices.publish(t('plot.nothing'))
  plotDraft.setText([plotDraft.text().trimEnd(), source].filter(Boolean).join('\n'))
  showDraft.publish('plot')
}

export function sendCode(code: string, language: RunLanguage): void {
  const draft = codeDraft.get()
  if (draft.code.trim() && draft.language !== language && !window.confirm(t('ctx.changeCode'))) return
  const previous = draft.language === language ? draft.code.trimEnd() : ''
  codeDraft.set({ ...draft, mode: 'code', language, code: [previous, code].filter(Boolean).join('\n\n') })
  showDraft.publish('code')
}

/** Translate common TeX notation into an editable calculator input. Never evaluate on transfer. */
export function sendCalculation(latex: string): void {
  let input = latex.trim().replace(/\s*=\s*$/, '').replace(/\\(?:left|right)\b/g, '')
    .replace(/\\(?:cdot|times)\b/g, '*').replace(/\\div\b/g, '/').replace(/\\[,;!]/g, ' ')
  for (;;) {
    const next = input.replace(/\\(?:d|t)?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))')
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)').replace(/\^\{([^{}]*)\}/g, '^($1)')
    if (next === input) break
    input = next
  }
  setInput(input.replace(/\\(pi|sin|cos|tan|ln|log|exp)\b/g, '$1'))
  showDraft.publish('calculator')
}
