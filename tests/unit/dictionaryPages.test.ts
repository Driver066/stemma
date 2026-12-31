import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { loadDictionary } from '../../src/main/dictionaryData'
import { packWordnet, pagedWordnet } from '../../src/main/dictionaryPages'
import { readWordnet } from '../../src/shared/dictionary/wordnet'

const lines = Array.from({ length: 1100 }, (_, id) => 'item' + String(id).padStart(4, '0'))
const senses = lines.map((name, id) => 'n\t' + name + '\tdefinition ' + id)
senses.push('a\tgood|fine\tacceptable; "a good example"\t0,512,1099', 'v\trun\tmove quickly')
const entries = lines.map((name, id) => name + '\tn:0:' + id)
entries.push('good\ta:2:1100', 'run\tv:3:1101', 'running\tn:1:1', 'two words\tn:0:512')
const text = senses.join('\n') + '\n\n' + entries.reverse().join('\n') + '\n\n# notice\n'
const expected = readWordnet(text)
const packed = packWordnet(text)

it('keeps the dictionary readable in full, including the notice and related senses across pages', () => {
  const whole = gunzipSync(packed.data).toString('utf8')
  expect(whole.endsWith('\n\n# notice\n')).toBe(true)
  const full = readWordnet(whole)
  const paged = pagedWordnet(packed.data, JSON.stringify(packed.pages))
  for (const word of [...packed.pages.first, 'item0000', 'item0511', 'item0512', 'item1099', 'good',
    'good’s', 'GOOD', 'running', 'two   words', 'two wordsz', 'aaaa', 'zzzz', '']) {
    expect(paged.lookUp(word)).toEqual(expected.lookUp(word))
    expect(full.lookUp(word)).toEqual(expected.lookUp(word))
  }
})

it('reads a legacy dictionary or a file whose page index was lost, damaged or stale', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stemma-dict-'))
  try {
    const built = join(dir, 'wordnet.txt.gz')
    writeFileSync(built, packed.data)
    for (const manifest of [null, '{', JSON.stringify({ ...packed.pages, checksum: -1 }), JSON.stringify(packed.pages)]) {
      if (manifest !== null) writeFileSync(join(dir, 'wordnet.pages.json'), manifest)
      const dict = loadDictionary({ built, dict: dir })
      expect(dict.lookUp('running')).toEqual(expected.lookUp('running'))
      expect(dict.lookUp('good')).toEqual(expected.lookUp('good'))
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
