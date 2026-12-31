/**
 * The English dictionary and thesaurus that works offline: Princeton's
 * WordNet 3.1, made at build time from the database files of the
 * `wordnet-db` package into one smaller text, and read from that text.
 *
 * The text has a line per synset, `pos \t words \t gloss \t similar`, words
 * joined by |, and the ids of similar synsets (for adjectives) by commas; a
 * blank line; then a line per word, `word \t groups`, a group for each part
 * of speech it is, `pos:used:ids`, joined by ;. `used` is how often its senses
 * were found in WordNet's corpus, and the ids are in the order of their use.
 */

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb'

const POS_LETTER: Record<string, PartOfSpeech> = { n: 'noun', v: 'verb', a: 'adjective', s: 'adjective', r: 'adverb' }
const LETTER_OF: Record<PartOfSpeech, string> = { noun: 'n', verb: 'v', adjective: 'a', adverb: 'r' }

export interface WordnetFiles {
  pos: PartOfSpeech
  /** The text of data.noun and the like. */
  data: string
  /** The text of index.noun and the like. */
  index: string
}

/** A word as WordNet writes it, `ice_cream`, `good(a)`, as it reads: ice cream, good. */
function wordOf(text: string): string {
  return text.replace(/\([a-z]+\)$/, '').replace(/_/g, ' ')
}

/** The compact text of the files of the database. */
export function buildWordnet(files: WordnetFiles[]): string {
  const synsets: string[] = []
  // Offsets are per file: the id of each synset by part of speech and offset.
  const ids = new Map<string, number>()
  const pending: { id: number; similar: string[]; pos: PartOfSpeech }[] = []
  for (const file of files) {
    for (const line of file.data.split('\n')) {
      // The license comes first, each line beginning with two spaces.
      if (line === '' || line.startsWith(' ')) continue
      const bar = line.indexOf(' | ')
      const fields = (bar === -1 ? line : line.slice(0, bar)).split(' ')
      const gloss = bar === -1 ? '' : line.slice(bar + 3).trim()
      const offset = fields[0]
      const count = parseInt(fields[3], 16)
      const words: string[] = []
      for (let i = 0; i < count; i++) words.push(wordOf(fields[4 + 2 * i]))
      let at = 4 + 2 * count
      const pointers = Number(fields[at++])
      const similar: string[] = []
      for (let i = 0; i < pointers; i++, at += 4) {
        // Similar adjectives, as `good` has `bang-up`.
        if (fields[at] === '&') similar.push(fields[at + 1])
      }
      const id = synsets.length
      ids.set(`${file.pos}:${offset}`, id)
      synsets.push(`${LETTER_OF[file.pos]}\t${words.join('|')}\t${gloss.replace(/\s+/g, ' ')}`)
      if (similar.length) pending.push({ id, similar, pos: file.pos })
    }
  }
  for (const { id, similar, pos } of pending) {
    const found = similar.map((offset) => ids.get(`${pos}:${offset}`)).filter((value): value is number => value !== undefined)
    synsets[id] += `\t${found.join(',')}`
  }
  // Each word's senses, by part of speech.
  const senses = new Map<string, string[]>()
  for (const file of files) {
    for (const line of file.index.split('\n')) {
      if (line === '' || line.startsWith(' ')) continue
      const fields = line.trim().split(' ')
      const lemma = wordOf(fields[0])
      const pointers = Number(fields[3])
      const senseCount = Number(fields[4 + pointers])
      const tagged = Number(fields[5 + pointers])
      const offsets = fields.slice(6 + pointers, 6 + pointers + senseCount)
      const found = offsets.map((offset) => ids.get(`${file.pos}:${offset}`)).filter((value): value is number => value !== undefined)
      const list = senses.get(lemma) ?? []
      list.push(`${LETTER_OF[file.pos]}:${tagged}:${found.join(',')}`)
      senses.set(lemma, list)
    }
  }
  const index: string[] = []
  for (const [lemma, groups] of senses) index.push(`${lemma}\t${groups.join(';')}`)
  // Princeton's license asks for its notice on every copy of the database: it
  // goes last, after a blank line, where no line has the tab of an index line.
  const license = (files[0]?.data ?? '')
    .split('\n')
    .filter((line) => line.startsWith('  '))
    .map((line) => `# ${line.replace(/^\s+\d+ ?/, '').trimEnd()}`.trimEnd())
  return `${synsets.join('\n')}\n\n${index.join('\n')}\n${license.length ? `\n${license.join('\n')}\n` : ''}`
}

export interface Sense {
  pos: PartOfSpeech
  /** The words of the sense, the looked-up one included. */
  words: string[]
  definition: string
  /** Sentences that use it, from the gloss. */
  examples: string[]
  /** Words of similar senses, for an adjective. */
  similar: string[]
}

export interface Entry {
  /** The word as found in the dictionary: `run` for `running`. */
  word: string
  senses: Sense[]
}

export interface Wordnet {
  lookUp(word: string): Entry | null
}

/** A gloss as a definition and its examples: `good; "a good man"` is good and “a good man”. */
function splitGloss(gloss: string): { definition: string; examples: string[] } {
  const examples: string[] = []
  const definition = gloss
    .replace(/;?\s*"([^"]*)"/g, (_, example: string) => {
      examples.push(example)
      return ''
    })
    .replace(/[;\s]+$/, '')
    .trim()
  return { definition, examples }
}

/** Endings of inflections, by the part of speech they make, as WordNet's morphy takes them off. */
const ENDINGS: Record<PartOfSpeech, [string, string][]> = {
  noun: [['ses', 's'], ['xes', 'x'], ['zes', 'z'], ['ches', 'ch'], ['shes', 'sh'], ['men', 'man'], ['ies', 'y'], ['s', '']],
  verb: [['ies', 'y'], ['es', 'e'], ['es', ''], ['s', ''], ['ied', 'y'], ['ed', 'e'], ['ed', ''], ['ing', 'e'], ['ing', '']],
  adjective: [['er', ''], ['est', ''], ['er', 'e'], ['est', 'e'], ['ier', 'y'], ['iest', 'y']],
  adverb: []
}

/**
 * The forms a word may be an inflection of, for each part of speech:
 * running is the verb run, studies the noun and verb study. Irregular
 * forms, as better for good, are not found.
 */
function baseForms(word: string): { form: string; pos: PartOfSpeech }[] {
  const forms: { form: string; pos: PartOfSpeech }[] = []
  for (const pos of Object.keys(ENDINGS) as PartOfSpeech[]) {
    for (const [ending, replacement] of ENDINGS[pos]) {
      if (word.length > ending.length + 1 && word.endsWith(ending)) forms.push({ form: word.slice(0, -ending.length) + replacement, pos })
    }
    // A doubled consonant: running → run, stopped → stop, bigger → big.
    const doubled = /^(.*([bdgklmnprt]))\2(ing|ed|er|est)$/.exec(word)
    if (doubled && (pos === 'verb' ? /ing|ed/ : pos === 'adjective' ? /er|est/ : /^$/).test(doubled[3])) forms.push({ form: doubled[1], pos })
  }
  return forms
}

/** Reads the compact text into a dictionary. */
export function readWordnet(text: string): Wordnet {
  const blank = text.indexOf('\n\n')
  const synsetLines = text.slice(0, blank).split('\n')
  const index = new Map<string, string>()
  for (const line of text.slice(blank + 2).split('\n')) {
    const tab = line.indexOf('\t')
    if (tab > 0) index.set(line.slice(0, tab), line.slice(tab + 1))
  }
  return wordnetFromRows((form) => index.get(form), (id) => synsetLines[id])
}

/** Use the same morphology, ranking and related senses for both storage layouts. */
export function wordnetFromRows(
  indexRow: (form: string) => string | undefined,
  synsetRow: (id: number) => string
): Wordnet {
  const wordsOf = (id: number): string[] => synsetRow(id)?.split('\t')[1]?.split('|') ?? []
  const sense = (id: number): Sense => {
    const [letter, words, gloss = '', similar = ''] = synsetRow(id).split('\t')
    const { definition, examples } = splitGloss(gloss)
    return {
      pos: POS_LETTER[letter],
      words: words.split('|'),
      definition,
      examples,
      similar: similar ? similar.split(',').flatMap((other) => wordsOf(Number(other))) : []
    }
  }
  /** The groups of senses of a form, `pos:used:ids` each. */
  const groupsOf = (form: string): { pos: PartOfSpeech; used: number; ids: number[]; form: string }[] => {
    const line = indexRow(form) ?? indexRow(form.toLowerCase())
    if (!line) return []
    return line.split(';').map((group) => {
      const [letter, used, ids] = group.split(':')
      return { pos: POS_LETTER[letter], used: Number(used), ids: ids ? ids.split(',').map(Number) : [], form }
    })
  }
  return {
    lookUp(given: string): Entry | null {
      const word = given.trim().replace(/[’']s$/, '').replace(/\s+/g, ' ')
      if (!word) return null
      // The word itself, and what it is an inflection of, each in its part of speech: running is a noun, and the verb run.
      const groups = groupsOf(word)
      for (const { form, pos } of baseForms(word.toLowerCase())) {
        if (form === word) continue
        for (const group of groupsOf(form)) if (group.pos === pos && !groups.some((other) => other.pos === pos && other.form === form)) groups.push(group)
      }
      if (groups.length === 0) return null
      // The part of speech most used first; the word itself before an inflection when they are even.
      groups.sort((a, b) => b.used - a.used)
      const seen = new Set<number>()
      const senses: Sense[] = []
      for (const group of groups) for (const id of group.ids) if (!seen.has(id)) seen.add(id) && senses.push(sense(id))
      return { word: groups[0].form, senses }
    }
  }
}

/** The synonyms of a word in a sense: the other words of the sense, then those of similar senses. */
export function synonymsOf(sense: Sense, word: string): string[] {
  const own = word.toLowerCase()
  const seen = new Set<string>([own])
  const found: string[] = []
  for (const candidate of [...sense.words, ...sense.similar]) {
    const key = candidate.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    found.push(candidate)
  }
  return found
}
