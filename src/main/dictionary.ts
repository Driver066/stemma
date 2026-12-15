import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { app } from 'electron'
import { buildWordnet, readWordnet } from '../shared/dictionary/wordnet'
import type { Entry, Wordnet, WordnetFiles } from '../shared/dictionary/wordnet'

/**
 * The offline English dictionary and thesaurus, WordNet: read the first
 * time a word is looked up, from the compact text the build writes beside
 * the main process, or, while developing without one, made from the
 * database files in node_modules.
 */

export const WORDNET_FILE = 'wordnet.txt.gz'

let wordnet: Wordnet | null = null

/** The database files of the `wordnet-db` package, in the folder given. */
export function wordnetFiles(dict: string): WordnetFiles[] {
  const names = { noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv' } as const
  return (Object.keys(names) as (keyof typeof names)[]).map((pos) => ({
    pos,
    data: readFileSync(join(dict, `data.${names[pos]}`), 'utf8'),
    index: readFileSync(join(dict, `index.${names[pos]}`), 'utf8')
  }))
}

function load(): Wordnet {
  if (wordnet) return wordnet
  const built = join(__dirname, WORDNET_FILE)
  const text = existsSync(built)
    ? gunzipSync(readFileSync(built)).toString('utf8')
    : buildWordnet(wordnetFiles(join(app.getAppPath(), 'node_modules/wordnet-db/dict')))
  wordnet = readWordnet(text)
  return wordnet
}

/** A word's senses and synonyms; null when it is not in the dictionary, or the dictionary cannot be read. */
export function lookUpWord(word: string): Entry | null {
  try {
    return load().lookUp(word.slice(0, 100))
  } catch (error) {
    console.error('The dictionary could not be read:', error)
    return null
  }
}
