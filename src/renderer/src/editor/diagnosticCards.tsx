import type { Action, Diagnostic } from '@codemirror/lint'
import type { Text } from '@codemirror/state'
import { ArrowRight, ChevronDown, CircleX, CodeXml, EqualNot, FileText, FlaskConical, Hash, Info, Lightbulb, PenTool, Ruler, SpellCheck, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import type { ChemFinding } from '../../../shared/chemistry/check'
import type { SpellFinding } from '../../../shared/spell/prose'
import { t } from '../i18n'
import { formulaHtml } from './formulaHtml'
import { fitHoverSection } from './hoverLayout'

/** Kept alongside the plain diagnostic, so copying a mark into a table cell
 * preserves the presentation without binding the action to the wrong view. */
export interface CardDiagnostic extends Diagnostic {
  spellFinding?: SpellFinding
  reaction?: ChemFinding
  example?: { explanation: string; at: string; left?: string; right?: string }
  change?: string
}

// Refresh the card if a proposed fix changes, even when the message stays the same.
export function markKey(mark: CardDiagnostic, from: number, to: number): string {
  return JSON.stringify([
    from, to, mark.source, mark.severity, mark.message, mark.spellFinding,
    mark.reaction?.balanced, mark.change, mark.actions?.map((action) => action.name)
  ])
}

const FIRST_SUGGESTIONS = 3
const severityIcons = { error: CircleX, warning: TriangleAlert, info: Info, hint: Lightbulb }

function iconFor(mark: CardDiagnostic) {
  if (mark.spellFinding) return mark.spellFinding.kind === 'spelling' ? SpellCheck : PenTool
  if (mark.reaction) return FlaskConical
  if (mark.source === t('steps.source')) return EqualNot
  if (mark.source === t('units.source')) return Ruler
  if (mark.source === t('equations.source')) return Hash
  if (mark.source === 'LaTeX') return FileText
  return mark.source ? CodeXml : severityIcons[mark.severity]
}

/** Keep only the nearby words on this line. Never show the next sentence
 * (or the rest of a long paragraph) once per suggestion. */
export function nearbyWords(doc: Text, from: number, to: number): [string, string] {
  const before = doc.sliceString(Math.max(0, from - 40), from)
  const after = doc.sliceString(to, Math.min(doc.length, to + 40))
  const left = /(?:[\p{L}\p{M}’'-]+[ \t]+){1,2}$/u.exec(before)?.[0] ?? ''
  const right = /^(?:[ \t]+[\p{L}\p{M}’'-]+){0,2}[.,!?;:]?/u.exec(after)?.[0] ?? ''
  return [left, right]
}

function Suggestion({ finding, index, context }: { finding: SpellFinding; index: number; context: [string, string] }) {
  const replacement = finding.suggestions[index]
  const multiple = finding.suggestions.length > 1
  return (
    <span className="check-preview">
      {multiple && replacement ? context[0] : <del>{finding.text}</del>}
      {!multiple && replacement && <ArrowRight size={16} aria-hidden="true" />}
      {replacement && <mark>{replacement}</mark>}
      {replacement && (multiple ? context[1] : finding.nextWord ? ' ' + finding.nextWord : '')}
    </span>
  )
}

/** Render the actual proposed edit. The offsets in edits are relative to
 * the original equation, so account for earlier changes in the preview. */
function Balance({ reaction }: { reaction: ChemFinding }) {
  const { balanced, edits } = reaction
  if (!balanced || !edits) return null
  const chunks = []
  let start = 0
  let offset = 0
  const formula = (end: number) => {
    const part = balanced.slice(start, end)
    if (part.trim()) chunks.push(<span key={'term' + start} dangerouslySetInnerHTML={{ __html: formulaHtml(`\\ce{${part}}`, false) }} />)
  }
  for (const edit of edits) {
    const at = edit.from + offset
    formula(at)
    if (edit.insert) chunks.push(<mark key={'count' + edit.from}>{edit.insert.trim()}</mark>)
    start = at + edit.insert.length
    offset += edit.insert.length - (edit.to - edit.from)
  }
  formula(balanced.length)
  return <span className="check-preview check-reaction" aria-label={balanced}>{chunks}</span>
}

interface Props {
  mark: CardDiagnostic
  context: [string, string]
  apply(action: Action): void
  select(button: HTMLElement): void
}

export function DiagnosticCard({ mark, context, apply, select }: Props) {
  const [expanded, setExpanded] = useState(false)
  const { spellFinding, example, reaction, change, actions = [] } = mark
  const Icon = iconFor(mark)
  const secondary = actions.filter((action) => action.markClass === 'check-secondary')
  const primary = actions.filter((action) => action.markClass !== 'check-secondary')
  const multiple = spellFinding && primary.length > 1
  const visible = spellFinding && !expanded ? primary.slice(0, FIRST_SUGGESTIONS) : primary
  const tone = spellFinding ? (spellFinding.kind === 'spelling' ? 'spelling' : 'grammar') : mark.severity

  // Keep the row under the pointer even if later suggestions wrap or there
  // are more than four. Scroll the existing list without resizing the hover.
  function showMore(button: HTMLButtonElement): void {
    const list = button.closest<HTMLElement>('.cm-tooltip-lint')
    if (list) fitHoverSection(list)
    setExpanded(true)
  }

  return (
    <span className="check-card" data-tone={tone} onMouseDown={(event) => event.preventDefault()}>
      <span className="check-head">
        <Icon size={17} aria-hidden="true" />
        <strong>{mark.source || t(`problems.severity.${mark.severity}`)}</strong>
        {secondary.map((action) => (
          <button type="button" key={action.name} className="cm-diagnosticAction check-secondary" onClick={() => apply(action)}>
            {action.name}
          </button>
        ))}
      </span>
      <span className="check-message">{example?.explanation ?? mark.message}</span>
      {example && (
        <span className="check-example">
          {example.at && <span>{example.at}</span>}
          {example.left && <span>{example.left} <b>≠</b> {example.right}</span>}
        </span>
      )}
      {primary.length > 0 && (
        <span className="check-choices" data-multiple={!!multiple}>
          {visible.map((action, index) => {
            const replacement = spellFinding?.suggestions[index]
            return (
              <button
                type="button" key={index} className="cm-diagnosticAction check-choice"
                aria-label={replacement ? t('spell.replaceWith', { word: replacement }) : action.name}
                onPointerMove={(event) => select(event.currentTarget)}
                onPointerLeave={(event) => event.currentTarget.removeAttribute('data-current')}
                onClick={() => apply(action)}
              >
                {spellFinding && <Suggestion finding={spellFinding} index={index} context={context} />}
                {reaction && <Balance reaction={reaction} />}
                {change && <span className="check-preview"><mark>{change}</mark></span>}
                <span className="check-apply">{replacement ? t('find.replace') : action.name}</span>
              </button>
            )
          })}
          {visible.length < primary.length && (
            <button
              type="button" className="check-more"
              onPointerMove={(event) => select(event.currentTarget)}
              onPointerLeave={(event) => event.currentTarget.removeAttribute('data-current')}
              onClick={(event) => showMore(event.currentTarget)}
            >
              {t('spell.more')} <ChevronDown size={14} aria-hidden="true" />
            </button>
          )}
        </span>
      )}
    </span>
  )
}
