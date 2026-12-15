import { EditorSelection, Prec, StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension } from '@codemirror/state'
import { EditorView, keymap, showTooltip } from '@codemirror/view'
import type { Tooltip } from '@codemirror/view'
import { synonymsOf } from '../../../shared/dictionary/wordnet'
import type { Entry, Sense } from '../../../shared/dictionary/wordnet'
import type { MessageKey } from '../../../shared/i18n'
import { t } from '../i18n'

/**
 * Looking up an English word: macOS's own dictionary for what is selected,
 * as Look Up (⌃⌘D) shows it; and a card of the offline dictionary, WordNet,
 * with each sense's definition and synonyms, a click on one putting it in
 * place of the word. Elsewhere than macOS the card is the dictionary.
 */

/** A word or a few, as it is looked up: what is selected, or the word at the cursor. */
export interface Word {
  from: number
  to: number
  text: string
}

const LETTER = /[\p{L}\p{M}'’-]/u

/** What is selected, if it is a few words on one line, or else the English word the cursor is in or beside. */
export function wordAt(state: EditorState, pos = state.selection.main.head): Word | null {
  const { main } = state.selection
  if (!main.empty) {
    const text = state.sliceDoc(main.from, main.to)
    if (text.length > 80 || text.includes('\n') || !/[A-Za-z]/.test(text)) return null
    // Without the spaces around it, so that a synonym put in its place keeps them.
    const before = text.length - text.trimStart().length
    const after = text.length - text.trimEnd().length
    return { from: main.from + before, to: main.to - after, text: text.trim() }
  }
  const line = state.doc.lineAt(pos)
  let from = pos - line.from
  let to = from
  while (from > 0 && LETTER.test(line.text[from - 1])) from--
  while (to < line.text.length && LETTER.test(line.text[to])) to++
  // Quotes and hyphens around it are not part of it.
  while (from < to && /['’-]/.test(line.text[from])) from++
  while (to > from && /['’-]/.test(line.text[to - 1])) to--
  const text = line.text.slice(from, to)
  // English words only: the dictionary has nothing for Chinese.
  if (!/^[A-Za-z][A-Za-z'’-]*$/.test(text)) return null
  return { from: line.from + from, to: line.from + to, text }
}

interface Card {
  word: Word
  /** Undefined while it is being looked up. */
  entry?: Entry | null
  /** Whether every sense is shown, not only the first ones. */
  all?: boolean
}

const setCard = StateEffect.define<Card | null>()

const cardField = StateField.define<Card | null>({
  create: () => null,
  update(card, tr) {
    for (const effect of tr.effects) if (effect.is(setCard)) return effect.value
    // Gone once the text changes, or the cursor leaves the word.
    if (!card || tr.docChanged) return null
    const head = tr.state.selection.main.head
    return head < card.word.from || head > card.word.to ? null : card
  },
  provide: (field) => showTooltip.from(field, (card) => (card ? tooltipOf(card) : null))
})

/** How many senses the card shows before More. */
const FIRST_SENSES = 6

const POS_KEYS: Record<Sense['pos'], MessageKey> = {
  noun: 'dict.pos.noun',
  verb: 'dict.pos.verb',
  adjective: 'dict.pos.adjective',
  adverb: 'dict.pos.adverb'
}

/** A synonym in the case of the word it replaces: Quick → Fast, NASA stays as it is. */
function inCase(synonym: string, word: string): string {
  if (word.length > 1 && word === word.toUpperCase()) return synonym.toUpperCase()
  if (/^[A-Z]/.test(word)) return synonym[0].toUpperCase() + synonym.slice(1)
  return synonym
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const found = document.createElement(tag)
  found.className = className
  if (text !== undefined) found.textContent = text
  return found
}

function tooltipOf(card: Card): Tooltip {
  return {
    pos: card.word.from,
    above: false,
    create: (view) => ({ dom: cardDom(view, card) })
  }
}

function cardDom(view: EditorView, card: Card): HTMLElement {
  const dom = element('div', 'cm-dictionary-card')
  dom.setAttribute('role', 'dialog')
  dom.setAttribute('aria-label', t('dict.title'))
  // Clicks in the card stay in it, rather than moving the cursor.
  dom.addEventListener('mousedown', (event) => event.preventDefault())
  const head = element('div', 'cm-dictionary-head')
  head.append(element('strong', 'cm-dictionary-word', card.entry?.word ?? card.word.text))
  if (card.entry && card.entry.word.toLowerCase() !== card.word.text.toLowerCase()) {
    head.append(element('span', 'cm-dictionary-form', t('dict.formOf', { word: card.word.text })))
  }
  head.append(element('span', 'cm-dictionary-source', 'WordNet'))
  const close = element('button', 'cm-dictionary-close icon-button', '×')
  close.type = 'button'
  close.title = t('dict.close')
  close.setAttribute('aria-label', t('dict.close'))
  close.addEventListener('click', () => closeCard(view))
  head.append(close)
  dom.append(head)

  if (card.entry === undefined) {
    dom.append(element('p', 'cm-dictionary-note', t('dict.loading')))
    return dom
  }
  if (card.entry === null || card.entry.senses.length === 0) {
    dom.append(element('p', 'cm-dictionary-note', t('dict.notFound', { word: card.word.text })))
    if (window.stemma.platform === 'darwin') dom.append(systemButton(view, card.word))
    return dom
  }
  const list = element('ol', 'cm-dictionary-senses')
  const senses = card.all ? card.entry.senses : card.entry.senses.slice(0, FIRST_SENSES)
  for (const sense of senses) {
    const item = element('li', 'cm-dictionary-sense')
    const meaning = element('div', 'cm-dictionary-meaning')
    meaning.append(element('span', 'cm-dictionary-pos', t(POS_KEYS[sense.pos])), ` ${sense.definition}`)
    item.append(meaning)
    if (sense.examples[0]) item.append(element('div', 'cm-dictionary-example', `“${sense.examples[0]}”`))
    const synonyms = synonymsOf(sense, card.entry.word).slice(0, 12)
    if (synonyms.length > 0) {
      const row = element('div', 'cm-dictionary-synonyms')
      for (const synonym of synonyms) {
        const chip = element('button', 'cm-dictionary-synonym', synonym)
        chip.type = 'button'
        chip.title = t('dict.replaceWith', { word: inCase(synonym, card.word.text) })
        chip.addEventListener('click', () => replaceWord(view, card.word, inCase(synonym, card.word.text)))
        row.append(chip)
      }
      item.append(row)
    }
    list.append(item)
  }
  dom.append(list)
  const footer = element('div', 'cm-dictionary-footer')
  if (card.entry.senses.length > FIRST_SENSES) {
    const more = element('button', 'cm-dictionary-more', card.all ? t('dict.less') : t('dict.more', { count: String(card.entry.senses.length - FIRST_SENSES) }))
    more.type = 'button'
    more.addEventListener('click', () => view.dispatch({ effects: setCard.of({ ...card, all: !card.all }) }))
    footer.append(more)
  }
  if (window.stemma.platform === 'darwin') footer.append(systemButton(view, card.word))
  if (footer.childElementCount > 0) dom.append(footer)
  return dom
}

/** On macOS, a button for the system's own dictionary, which has more words and the user's chosen dictionaries. */
function systemButton(view: EditorView, word: Word): HTMLElement {
  const button = element('button', 'cm-dictionary-system', t('dict.systemDictionary'))
  button.type = 'button'
  button.addEventListener('click', () => {
    closeCard(view)
    void showSystemDefinition(view, word)
  })
  return button
}

function replaceWord(view: EditorView, word: Word, text: string): void {
  view.dispatch({
    changes: { from: word.from, to: word.to, insert: text },
    selection: EditorSelection.cursor(word.from + text.length),
    effects: setCard.of(null),
    userEvent: 'input.replace'
  })
  view.focus()
}

function closeCard(view: EditorView): void {
  view.dispatch({ effects: setCard.of(null) })
  view.focus()
}

const cardExtension: Extension = [
  cardField,
  Prec.highest(
    keymap.of([
      {
        key: 'Escape',
        run: (view) => {
          if (!view.state.field(cardField, false)) return false
          view.dispatch({ effects: setCard.of(null) })
          return true
        }
      }
    ])
  )
]

/** Adds the card to an editor the first time it is asked for. */
function withCard(view: EditorView): void {
  if (view.state.field(cardField, false) === undefined) view.dispatch({ effects: StateEffect.appendConfig.of(cardExtension) })
}

/** Shows the offline dictionary's card for the word at the cursor or selected. False when there is no English word there. */
export function showDictionaryCard(view: EditorView): boolean {
  const word = wordAt(view.state)
  if (!word) return false
  withCard(view)
  view.dispatch({ effects: setCard.of({ word }) })
  void window.stemma.dictionary.lookUp(word.text).then(
    (entry) => {
      const card = view.state.field(cardField, false)
      if (card && card.word.from === word.from && card.word.to === word.to) view.dispatch({ effects: setCard.of({ word, entry }) })
    },
    () => view.dispatch({ effects: setCard.of({ word, entry: null }) })
  )
  return true
}

/** Selects the word and opens macOS's dictionary panel for it. */
async function showSystemDefinition(view: EditorView, word: Word): Promise<boolean> {
  view.dispatch({ selection: EditorSelection.range(word.from, word.to) })
  view.focus()
  // The panel looks up the window's own selection, which the editor sets once it has drawn.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  return window.stemma.dictionary.showDefinition()
}

/**
 * Look Up: on macOS, the system's dictionary for the word at the cursor or
 * selected; elsewhere, the offline dictionary's card. False when there is
 * no English word there.
 */
export function lookUpWord(view: EditorView): boolean {
  const word = wordAt(view.state)
  if (!word) return false
  if (window.stemma.platform === 'darwin') void showSystemDefinition(view, word)
  else showDictionaryCard(view)
  return true
}
