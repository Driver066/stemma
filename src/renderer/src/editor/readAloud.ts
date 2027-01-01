import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { hasCjk } from '../../../shared/spell/prose'
import { getSettings } from '../settings'
import { inlineMasks, lineMasks } from '../spell/pieces'

/**
 * Reading a note aloud to proofread it, with the system's voices (the Web
 * Speech API): sentence by sentence from the cursor, or the selection,
 * leaving out math, code, links' addresses and front matter, and marking
 * the sentence and the word being read. Chinese is read with a Chinese
 * voice, the rest with an English one.
 */

/** A sentence to read: its text, as long as the document's text at `from`, with what is not read blanked. */
export interface Sentence {
  from: number
  text: string
}

/** Blocks of a note that are not read. */
const SKIPPED = new Set([
  'FrontMatter',
  'FencedCode',
  'CodeBlock',
  'BlockMath',
  'HTMLBlock',
  'CommentBlock',
  'PercentCommentBlock',
  'ProcessingInstructionBlock',
  'LinkReference',
  'HorizontalRule',
  'TableDelimiter'
])

const READ = new Set([
  'Paragraph',
  'ATXHeading1',
  'ATXHeading2',
  'ATXHeading3',
  'ATXHeading4',
  'ATXHeading5',
  'ATXHeading6',
  'SetextHeading1',
  'SetextHeading2',
  'TableCell'
])

/**
 * A sentence, to its end: . ! ? and their Chinese forms, with closing quotes
 * and brackets after them. A point between digits, as in 3.14, ends none.
 */
const SENTENCE = /(?:[^.!?。！？]|(?<=\d)\.(?=\d))+(?:[.!?。！？]+["'”’)）」』]*|$)/g

/** Text with each masked stretch blanked, keeping its length. */
function blanked(text: string, masks: { from: number; to: number }[]): string {
  const chars = text.split('')
  for (const mask of masks) for (let at = Math.max(0, mask.from); at < Math.min(chars.length, mask.to); at++) chars[at] = ' '
  return chars.join('').replace(/[\n\r\t]/g, ' ')
}

/**
 * A wiki link reads as what it shows: its alias, as `the introduction` in
 * [[Chapter 1|the introduction]], or else its note and heading, not as
 * nothing, which is how spelling has it. Its brackets and | stay unread.
 */
function speakWikiLinks(block: SyntaxNode, from: number, masks: { from: number; to: number }[]): void {
  const links: SyntaxNode[] = []
  const visit = (node: SyntaxNode): void => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.name === 'WikiLink') links.push(child)
      else visit(child)
    }
  }
  visit(block)
  for (const link of links) {
    const whole = masks.findIndex((mask) => mask.from === link.from - from && mask.to === link.to - from)
    if (whole < 0) continue
    masks.splice(whole, 1)
    const hasAlias = link.getChild('WikiLinkAlias') !== null
    for (let child = link.firstChild; child; child = child.nextSibling) {
      if (child.name === 'WikiLinkMark' || (child.name === 'WikiLinkTarget' && hasAlias)) masks.push({ from: child.from - from, to: child.to - from })
    }
  }
}

/** The sentences of a note between `from` and `to`, in order. */
export function sentencesOf(state: EditorState, from = 0, to = state.doc.length): Sentence[] {
  const sentences: Sentence[] = []
  const tree = ensureSyntaxTree(state, state.doc.length, 300) ?? syntaxTree(state)
  tree.iterate({
    from,
    to,
    enter(node) {
      if (SKIPPED.has(node.name)) return false
      if (!READ.has(node.name)) return true
      const text = state.doc.sliceString(node.from, node.to)
      // Math and code are left out altogether when read, not given a stand-in word.
      const masks = [...lineMasks(text), ...inlineMasks(node.node, node.from)]
      speakWikiLinks(node.node, node.from, masks)
      const shown = blanked(text, masks)
      for (const match of shown.matchAll(SENTENCE)) {
        const start = node.from + match.index
        const end = start + match[0].length
        if (end <= from || start >= to || !/[\p{L}\p{N}]/u.test(match[0])) continue
        // Only the part inside what is to be read, as a selection that starts mid-sentence.
        const cutFrom = Math.max(start, from)
        const cutTo = Math.min(end, to)
        sentences.push({ from: cutFrom, text: match[0].slice(cutFrom - start, cutTo - start) })
      }
      return false
    }
  })
  return sentences
}

// ---------------------------------------------------------------------------
// What is being read, marked in the editor
// ---------------------------------------------------------------------------

interface Marked {
  sentence: { from: number; to: number } | null
  word: { from: number; to: number } | null
}

const setMarked = StateEffect.define<Marked | null>()

const sentenceMark = Decoration.mark({ class: 'cm-reading-sentence' })
const wordMark = Decoration.mark({ class: 'cm-reading-word' })

const markedField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setMarked)) continue
      const found: Range<Decoration>[] = []
      const { sentence, word } = effect.value ?? { sentence: null, word: null }
      if (sentence && sentence.to > sentence.from) found.push(sentenceMark.range(sentence.from, sentence.to))
      if (word && word.to > word.from) found.push(wordMark.range(word.from, word.to))
      return Decoration.set(found, true)
    }
    return tr.docChanged ? marks.map(tr.changes) : marks
  },
  provide: (field) => EditorView.decorations.from(field)
})

const markedExtension: Extension = [
  markedField,
  // Typing stops the reading: the marks would be in the wrong place.
  EditorView.updateListener.of((update) => {
    // The marks are cleared once this update is done: a view takes no transaction while it updates.
    if (update.docChanged && reading?.view === update.view) stopReading(true)
  }),
  // So does closing the note: nothing more is marked in, or read from, an editor that is gone.
  ViewPlugin.define((view) => ({
    destroy() {
      if (reading?.view === view) stopReading(true)
    }
  }))
]

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

interface Reading {
  view: EditorView
  sentences: Sentence[]
  index: number
}

let reading: Reading | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function isReading(): boolean {
  return reading !== null
}

export function subscribeReading(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function mark(view: EditorView, marked: Marked | null): void {
  if (view.state.field(markedField, false) === undefined) view.dispatch({ effects: StateEffect.appendConfig.of(markedExtension) })
  view.dispatch({ effects: setMarked.of(marked) })
}

/** The voices of the system, once it has listed them: Chromium lists them only after a moment. */
export function voices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof speechSynthesis === 'undefined') return Promise.resolve([])
  const now = speechSynthesis.getVoices()
  if (now.length > 0) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = (): void => resolve(speechSynthesis.getVoices())
    speechSynthesis.addEventListener('voiceschanged', done, { once: true })
    setTimeout(done, 1500)
  })
}

/** A voice for a language: the one chosen in the settings when it speaks it, else the system's for it. */
export function voiceFor(all: SpeechSynthesisVoice[], chinese: boolean): SpeechSynthesisVoice | undefined {
  const chosen = getSettings().readAloudVoice
  const speaks = (voice: SpeechSynthesisVoice): boolean => (chinese ? /^zh/i.test(voice.lang) : /^en/i.test(voice.lang))
  const own = all.find((voice) => voice.voiceURI === chosen && speaks(voice))
  if (own) return own
  const local = all.filter((voice) => speaks(voice) && voice.localService)
  const wanted = chinese ? /^zh[-_]CN/i : /^en[-_]US/i
  return local.find((voice) => wanted.test(voice.lang) && voice.default) ?? local.find((voice) => wanted.test(voice.lang)) ?? local[0] ?? all.find(speaks)
}

/** Stops reading, and takes the marks away. */
export function stopReading(later = false): void {
  requests++
  const current = reading
  if (!current) return
  reading = null
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
  emit()
  const view = current.view
  const unmark = (): void => {
    // Unless a new reading in the same view has marked it since.
    if (view.dom.isConnected && reading?.view !== view) mark(view, null)
  }
  if (later) queueMicrotask(unmark)
  else unmark()
}

function speak(current: Reading, all: SpeechSynthesisVoice[]): void {
  if (reading !== current) return
  const sentence = current.sentences[current.index]
  if (!sentence) {
    stopReading()
    return
  }
  const { view } = current
  const range = { from: sentence.from, to: sentence.from + sentence.text.length }
  mark(view, { sentence: range, word: null })
  view.dispatch({ effects: EditorView.scrollIntoView(range.from, { y: 'nearest', yMargin: 48 }) })
  const chinese = hasCjk(sentence.text)
  const utterance = new SpeechSynthesisUtterance(sentence.text)
  utterance.lang = chinese ? 'zh-CN' : 'en-US'
  const voice = voiceFor(all, chinese)
  if (voice) utterance.voice = voice
  utterance.rate = getSettings().readAloudRate
  utterance.onboundary = (event) => {
    if (reading !== current || event.name !== 'word') return
    const start = sentence.from + event.charIndex
    // Not every voice gives the length of the word: up to the next space then.
    const length = event.charLength || (/^\S+/.exec(sentence.text.slice(event.charIndex))?.[0].length ?? 0)
    mark(view, { sentence: range, word: { from: start, to: Math.min(start + length, range.to) } })
  }
  const next = (): void => {
    if (reading !== current) return
    current.index++
    speak(current, all)
  }
  utterance.onend = next
  utterance.onerror = (event) => {
    // Cancelled by stopping: nothing more to do.
    if (event.error === 'canceled' || event.error === 'interrupted') return
    next()
  }
  speechSynthesis.speak(utterance)
}

/** Counts each start and stop, so that a start still waiting for the voices knows it is out of date. */
let requests = 0

/**
 * Reads the selection aloud, or from the sentence at the cursor to the end.
 * Says why not, when it cannot: 'nothing' when there is no text to read
 * there, 'no-voice' when the system has no voice.
 */
export async function startReading(view: EditorView): Promise<'reading' | 'nothing' | 'no-voice'> {
  stopReading()
  const request = ++requests
  const asked = view.state
  const { main } = view.state.selection
  const line = view.state.doc.lineAt(main.from)
  // From the start of the paragraph the cursor is in, so that a sentence begun on a line above is read whole.
  let start = line.from
  for (let node: SyntaxNode | null = syntaxTree(view.state).resolveInner(main.head, -1); node; node = node.parent) {
    if (READ.has(node.name)) {
      start = node.from
      break
    }
  }
  const sentences = main.empty ? sentencesOf(view.state, start) : sentencesOf(view.state, main.from, main.to)
  // From the sentence the cursor is in, not the start of its paragraph.
  const first = main.empty ? sentences.findIndex((sentence) => sentence.from + sentence.text.length > main.head) : 0
  // After the last sentence, as just after typing it, nothing is left to read: not the line again.
  if (sentences.length === 0 || first < 0) return 'nothing'
  if (typeof speechSynthesis === 'undefined') return 'no-voice'
  const all = await voices()
  if (all.length === 0) return 'no-voice'
  // Typed into, stopped or asked again while the voices loaded: the sentences are out of date.
  if (request !== requests || view.state.doc !== asked.doc || !view.dom.isConnected) return 'nothing'
  const current: Reading = { view, sentences: sentences.slice(first), index: 0 }
  reading = current
  emit()
  speak(current, all)
  return 'reading'
}

/** Reads aloud, or stops if it is reading. */
export async function toggleReading(view: EditorView): Promise<'reading' | 'stopped' | 'nothing' | 'no-voice'> {
  if (reading) {
    stopReading()
    return 'stopped'
  }
  return startReading(view)
}
