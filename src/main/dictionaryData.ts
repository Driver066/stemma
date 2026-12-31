import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { pagedWordnet } from './dictionaryPages'
import { buildWordnet, readWordnet } from '../shared/dictionary/wordnet'
import type { Wordnet, WordnetFiles } from '../shared/dictionary/wordnet'

/**
 * The offline English dictionary and thesaurus, WordNet: read the first
 * time a word is looked up, from the compact text the build writes beside
 * the main process, or, while developing without one, made from the
 * database files in node_modules.
 */

/** The database files of the `wordnet-db` package, in the folder given. */
function wordnetFiles(dict: string): WordnetFiles[] {
  const names = { noun: 'noun', verb: 'verb', adjective: 'adj', adverb: 'adv' } as const
  return (Object.keys(names) as (keyof typeof names)[]).map((pos) => ({
    pos,
    data: readFileSync(join(dict, `data.${names[pos]}`), 'utf8'),
    index: readFileSync(join(dict, `index.${names[pos]}`), 'utf8')
  }))
}

export interface DictionaryFiles {
  built: string
  dict: string
}

export function loadDictionary({ built, dict }: DictionaryFiles): Wordnet {
  if (!existsSync(built)) return readWordnet(buildWordnet(wordnetFiles(dict)))
  const data = readFileSync(built)
  try {
    return pagedWordnet(data, readFileSync(join(dirname(built), 'wordnet.pages.json'), 'utf8'))
  } catch {
    // Older builds and incomplete updates can still use the full dictionary.
    return readWordnet(gunzipSync(data).toString('utf8'))
  }
}
