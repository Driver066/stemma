import { forEachDiagnostic, linter } from '@codemirror/lint'
import type { Action, Diagnostic } from '@codemirror/lint'
import { StateEffect } from '@codemirror/state'
import type { EditorState, Extension } from '@codemirror/state'
import { ViewPlugin } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'
import type { SpellFinding } from '../../../shared/spell/prose'
import type { Settings } from '../../../shared/settings'
import { getLocale, t } from '../i18n'
import { harperMessage } from '../../../shared/spell/messages'
import { markKey, type CardDiagnostic } from './diagnosticCards'
import { getSettings, subscribeSettings, updateSettings } from '../settings'
import { findSpelling } from '../spell/check'
import type { SpellTarget } from '../spell/check'
import { serverMarksNow } from './languageServer'

/**
 * The English spelling and grammar check in an editor: Harper's findings
 * marked in the text, each with its suggestions, a way to add a word to
 * the user's dictionary and a way to turn a kind of grammar suggestion
 * off. Its marks go to the problems panel as every check's do.
 */

export const SPELL_MARK = 'cm-spell-mark'
export const GRAMMAR_MARK = 'cm-grammar-mark'

/** The name of a suggestion: the text it puts in, or "Remove" for one that takes the text away. */
export function suggestionLabel(suggestion: string): string {
  return suggestion === '' ? t('spell.remove') : suggestion
}

/** Replaces the marked text with `suggestion`, if it is still what was marked. */
export function applySuggestion(view: EditorView, finding: SpellFinding, from: number, to: number, suggestion: string): void {
  if (view.state.sliceDoc(from, to) !== finding.text) return
  view.dispatch({ changes: { from, to, insert: suggestion }, selection: { anchor: from + suggestion.length }, userEvent: 'input.complete' })
}

/** Adds a word to the user's dictionary: it is no longer marked anywhere. */
export function addToDictionary(word: string): void {
  const words = getSettings().spellWords
  if (!words.includes(word)) void updateSettings({ spellWords: [...words, word] })
}

/** Turns a rule of the grammar check off: its suggestions no longer show. */
export function turnRuleOff(rule: string): void {
  const off = getSettings().grammarRulesOff
  if (!off.includes(rule)) void updateSettings({ grammarRulesOff: [...off, rule] })
}

function actionsFor(finding: SpellFinding): Action[] {
  const actions: Action[] = finding.suggestions.map((suggestion) => ({
    name: suggestionLabel(suggestion),
    apply: (view, from, to) => applySuggestion(view, finding, from, to, suggestion)
  }))
  if (finding.kind === 'spelling' && finding.rule === 'SpellCheck') {
    actions.push({ name: t('spell.addWord'), markClass: 'check-secondary', apply: () => addToDictionary(finding.text.trim()) })
  } else if (finding.kind !== 'spelling') {
    actions.push({ name: t('spell.ignoreRule'), markClass: 'check-secondary', apply: () => turnRuleOff(finding.rule) })
  }
  return actions
}

export function spellDiagnostic(finding: SpellFinding): CardDiagnostic {
  const spelling = finding.kind === 'spelling'
  const message =
    spelling && finding.rule === 'SpellCheck'
      ? t('spell.misspelled', { word: finding.text.trim() })
      : harperMessage(finding, getLocale())
  return {
    from: finding.from,
    to: finding.to,
    severity: finding.kind === 'style' ? 'info' : 'warning',
    source: t(spelling ? 'spell.source.spelling' : 'spell.source.grammar'),
    markClass: spelling ? SPELL_MARK : GRAMMAR_MARK,
    message,
    actions: actionsFor(finding),
    spellFinding: finding
  }
}

/** The spelling or grammar finding marked at `pos`, with where its mark is now. */
export function spellFindingAt(state: EditorState, pos: number): { finding: SpellFinding; from: number; to: number } | null {
  let found: { finding: SpellFinding; from: number; to: number } | null = null
  forEachDiagnostic(state, (diagnostic, from, to) => {
    const finding = (diagnostic as CardDiagnostic).spellFinding
    if (finding && from <= pos && pos <= to && (!found || finding.kind === 'spelling')) found = { finding, from, to }
  })
  return found
}

/** Told to the editor when a setting of the check changes, to check again. */
const refreshSpelling = StateEffect.define<null>()

type SpellSettingsKey = 'spellCheck' | 'grammarCheck' | 'spellCheckCode' | 'spellDialect' | 'spellWords' | 'grammarRulesOff'
const SPELL_SETTINGS: SpellSettingsKey[] = ['spellCheck', 'grammarCheck', 'spellCheckCode', 'spellDialect', 'spellWords', 'grammarRulesOff']

function spellKey(settings: Settings): string {
  return JSON.stringify(SPELL_SETTINGS.map((key) => settings[key]))
}

/** Checks again when a setting of the check changes, as when a word is added to the dictionary. */
const followSettings = ViewPlugin.fromClass(
  class {
    key = spellKey(getSettings())
    alive = true
    stop: () => void
    constructor(view: EditorView) {
      this.stop = subscribeSettings(() => {
        const key = spellKey(getSettings())
        if (key === this.key) return
        this.key = key
        // Not while the editor is in the middle of an update.
        queueMicrotask(() => {
          if (this.alive) view.dispatch({ effects: refreshSpelling.of(null) })
        })
      })
    }
    destroy(): void {
      this.alive = false
      this.stop()
    }
  }
)

/**
 * CodeMirror looks up the diagnostic by identity when a card's button is
 * pressed. If a code check refreshes the marks while a spelling card is
 * open, keep the same object for each unchanged finding so its buttons work.
 */
function spellingMarks(state: EditorState, findings: SpellFinding[]): Diagnostic[] {
  const previous = new Map<string, Diagnostic>()
  forEachDiagnostic(state, (mark, from, to) => {
    if ((mark as CardDiagnostic).spellFinding && mark.from === from && mark.to === to) previous.set(markKey(mark, from, to), mark)
  })
  return findings.map((finding) => {
    const mark = spellDiagnostic(finding)
    return previous.get(markKey(mark, mark.from, mark.to)) ?? mark
  })
}

/** The check in the editor of a note, a notebook's text cell, or code. */
export function spellCheck(target: SpellTarget): Extension {
  return [
    followSettings,
    linter(
      async (view) => {
        const findings = await findSpelling(view.state, target, getSettings())
        // A code file's marks from its language server stay, since these replace every mark.
        return [...spellingMarks(view.state, findings), ...serverMarksNow(view.state)]
      },
      {
        delay: 700,
        needsRefresh: (update) => update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(refreshSpelling)))
      }
    )
  ]
}
