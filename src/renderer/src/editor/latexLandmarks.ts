import { foldService } from '@codemirror/language'
import type { EditorState, Text } from '@codemirror/state'
import { texStructure } from '../../../shared/texStructure'
import type { Stop } from './textLandmarks'

interface Index {
  stops: Stop[]
  /** Opening line to the precise end offset, before any trailing prose. */
  folds: Map<number, number>
}

function texIndex(doc: Text): Index {
  const stops: Stop[] = []
  const folds = new Map<number, number>()
  const sections: { stop: Stop; level: number }[] = []
  const environments: { stop: Stop; name: string }[] = []
  function endSections(level: number, last: number) {
    while (sections.length && sections.at(-1)!.level >= level) {
      const { stop } = sections.pop()!
      stop.last = Math.max(last, stop.line)
      if (stop.last > stop.line) folds.set(stop.line, doc.line(stop.last).to)
    }
  }
  function add(line: number, text: string, comment = false) {
    const stop = { line, last: line, text, comment }
    const prev = stops.at(-1)
    if (prev?.line !== line) {
      if (prev?.comment && comment && prev.last === line - 1) prev.last = line
      else stops.push(stop)
    }
    return stop
  }
  for (const mark of texStructure(doc.toString())) {
    const { line, text, kind } = mark
    if (kind === 'section') {
      endSections(mark.level, line - 1)
      sections.push({ stop: add(line, text), level: mark.level })
    } else if (kind === 'comment' || kind === 'macro') {
      add(line, text, kind === 'comment')
    } else if (text === 'document') {
      if (kind === 'end') endSections(0, line - 1)
    } else if (kind === 'begin') {
      environments.push({ name: text, stop: add(line, text) })
    } else {
      // Only matched pairs may hide text. Recover at an outer closing
      // delimiter if the user is still editing an inner environment.
      const i = environments.findLastIndex(open => open.name === text)
      if (i < 0) continue
      const { stop } = environments[i]
      stop.last = doc.lineAt(mark.end).number
      if (stop.last > stop.line) folds.set(stop.line, mark.end)
      environments.length = i
    }
  }
  endSections(0, doc.lines)
  return { stops, folds }
}

// BibTeX entries may contain nested braces, quoted commas and parenthesized
// values. Only an entry's own closing delimiter completes its fold.
function bibIndex(doc: Text): Index {
  const stops: Stop[] = []
  const folds = new Map<number, number>()
  let entry: Stop | undefined
  let keyLine = 0
  let close = ''
  let commentOpen = ''
  let depth = 0
  let quoted = false
  let line = 0
  for (const text of doc.iterLines()) {
    line++
    let start = 0
    if (!close) {
      const match = /^\s*@([a-z]+)\s*([({])\s*/i.exec(text)
      if (!match) continue
      close = match[2] === '{' ? '}' : ')'
      start = match[0].length
      commentOpen = /^comment$/i.test(match[1]) ? match[2] : ''
      if (!commentOpen && !/^(string|preamble)$/i.test(match[1])) keyLine = line
    }
    // A key can follow the opening brace on the next line.
    if (keyLine && text.slice(start).trim()) {
      const key = /^\s*([^,\s{}()"]+)/.exec(text.slice(start))?.[1]
      if (key) {
        entry = { line: keyLine, last: keyLine, text: key, comment: false }
        stops.push(entry)
      }
      keyLine = 0
    }
    for (let i = start; i < text.length; i++) {
      const ch = text[i]
      if (ch === '\\') i++
      else if (commentOpen) {
        // @comment is free text. Only its delimiters nest, never quotes.
        if (ch === commentOpen) depth++
        else if (ch === close) {
          if (!depth) {
            close = ''
            break
          }
          depth--
        }
      } else if (ch === '{') depth++
      else if (ch === '}' && depth) depth--
      else if (!depth && ch === '"') quoted = !quoted
      else if (!depth && !quoted && ch === close) {
        if (entry) {
          entry.last = line
          if (line > entry.line) folds.set(entry.line, doc.line(line).from + i + 1)
        }
        entry = undefined
        close = ''
        break
      }
    }
  }
  return { stops, folds }
}

// The gutter asks once per visible line. Share its result with navigation
// and reuse it across selection changes, zoom, and splits of the same text.
const bibCache = new WeakMap<Text, Index>()
const texCache = new WeakMap<Text, Index>()
export function latexIndex({ doc }: EditorState, bib: boolean): Index {
  const cache = bib ? bibCache : texCache
  let value = cache.get(doc)
  if (!value) {
    value = bib ? bibIndex(doc) : texIndex(doc)
    cache.set(doc, value)
  }
  return value
}

export function latexFolding(bib: boolean) {
  return foldService.of((state, from, to) => {
    const end = latexIndex(state, bib).folds.get(state.doc.lineAt(from).number)
    return end && end > to ? { from: to, to: end } : null
  })
}
