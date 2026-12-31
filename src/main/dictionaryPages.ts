import { crc32, gunzipSync, gzipSync } from 'node:zlib'
import { wordnetFromRows } from '../shared/dictionary/wordnet'
import type { Wordnet } from '../shared/dictionary/wordnet'

const ROWS = 512
const CACHE_PAGES = 32

interface Pages {
  /** Byte boundaries of the synset pages, then the index pages. */
  offsets: number[]
  /** First lemma on each sorted index page. */
  first: string[]
}

/**
 * Each page is a complete gzip member. A normal gunzip still yields the
 * compact dictionary, with the original synset IDs and the license at the end.
 */
export function packWordnet(text: string) {
  const [senses, entries, license] = text.split('\n\n')
  const pages: Pages = { offsets: [0], first: [] }
  const members: Buffer[] = []
  function append(rows: string[], index: boolean): void {
    for (let start = 0; start < rows.length; start += ROWS) {
      const group = rows.slice(start, start + ROWS)
      if (index) pages.first.push(group[0].split('\t')[0])
      const last = start + ROWS >= rows.length
      const end = !last ? '\n' : !index ? '\n\n' : license ? '\n\n' + license : '\n'
      const block = gzipSync(group.join('\n') + end, { level: 9 })
      members.push(block)
      pages.offsets.push(pages.offsets.at(-1)! + block.length)
    }
  }
  append(senses.split('\n'), false)
  // A tab sorts before all letters and spaces, so a word precedes its extensions.
  append(entries.trimEnd().split('\n').sort(), true)
  const data = Buffer.concat(members)
  return { data, pages: { ...pages, rows: ROWS, checksum: checksum(data, pages) } }
}

function checksum(data: Buffer, { offsets, first }: Pages): number {
  return crc32(JSON.stringify([offsets, first]), crc32(data))
}

/** Read a bounded number of pages, only on demand in the dictionary worker. */
export function pagedWordnet(data: Buffer, manifest: string): Wordnet {
  const pages: Pages & { rows: number; checksum: number } = JSON.parse(manifest)
  const { offsets, first } = pages
  if (pages.rows !== ROWS || pages.checksum !== checksum(data, pages)) throw new Error('Stale WordNet page index')
  const indexStart = offsets.length - 1 - first.length
  const cache = new Map<number, string[]>()
  function page(n: number): string[] {
    const cached = cache.get(n)
    if (cached) return cached
    const lines = gunzipSync(data.subarray(offsets[n], offsets[n + 1])).toString('utf8').split('\n')
    if (cache.size >= CACHE_PAGES) cache.delete(cache.keys().next().value!)
    cache.set(n, lines)
    return lines
  }
  function groupsOf(form: string): string | undefined {
    let low = 0
    let high = first.length
    while (low < high) {
      const mid = (low + high) >>> 1
      if (first[mid] <= form) low = mid + 1
      else high = mid
    }
    if (low === 0) return undefined
    const prefix = form + '\t'
    const match = page(indexStart + low - 1).find((line) => line.startsWith(prefix))
    return match?.slice(prefix.length)
  }
  return wordnetFromRows(groupsOf, (id) => page(Math.floor(id / ROWS))[id % ROWS])
}
