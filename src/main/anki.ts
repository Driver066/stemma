import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { crc32, inflateRawSync, zstdDecompressSync } from 'node:zlib'
import AdmZip from 'adm-zip'
import { maxPackageBytes, type AnkiPackage, type AnkiNote } from '../shared/anki'

// Modern Anki uses two small protobuf messages (anki.import_export.MediaEntries
// and anki.notetypes.Notetype.Template.Config). Read their string/bytes fields.
function* strings(data: Uint8Array): Generator<[number, Buffer]> {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.length)
  let at = 0
  function integer() {
    let n = 0
    for (let shift = 0; at < bytes.length && shift < 70; shift += 7) {
      const byte = bytes[at++]
      n += (byte & 127) * 2 ** shift
      if (byte < 128) return n
    }
    throw new Error('Invalid varint')
  }
  while (at < bytes.length) {
    const tag = integer()
    switch (tag & 7) {
      case 0: integer(); break
      case 1: at += 8; break
      case 2: {
        const size = integer()
        if (size > bytes.length - at) throw new Error('Truncated field')
        yield [tag >>> 3, bytes.subarray(at, at + size)]
        at += size
        break
      }
      case 5: at += 4; break
      default: throw new Error('Invalid field')
    }
    if (at > bytes.length) throw new Error('Invalid field size')
  }
}

interface Template { qfmt: string; afmt: string }
interface Model { flds: { name: string }[]; tmpls: Template[] }
interface Row { guid: string; mid: number; did: number; ord: number; flds: string }

/** Track nested positive and inverted sections. Don't reparse field data as a
 * template or import malformed sections that might expose a hidden answer. */
function formatTemplate(pattern: string, fields: Map<string, string>, answer: boolean, hidden: Set<string>): string | null {
  const parents: { name: string; visible: boolean }[] = []
  let visible = true
  let output = ''
  let start = 0
  for (const token of pattern.matchAll(/\{\{([^{}]+)\}\}/g)) {
    if (visible) output += pattern.slice(start, token.index)
    start = token.index + token[0].length
    const expr = token[1].trim()
    const marker = expr[0]
    if (marker === '#' || marker === '^') {
      const name = expr.slice(1).trim()
      parents.push({ name, visible })
      visible = visible && Boolean(fields.get(name)?.trim()) === (marker === '#')
    } else if (marker === '/') {
      const parent = parents.pop()
      if (!parent || parent.name !== expr.slice(1).trim()) return null
      visible = parent.visible
    } else if (visible) {
      const parts = expr.split(':')
      const name = parts.pop()!.trim()
      const filters = parts.map((part) => part.trim().toLowerCase())
      if (name === 'FrontSide') continue
      // Anki keeps hints and typed answers hidden until the learner asks.
      // Include them once on the back if its template doesn't already do so.
      if (!answer && (filters.includes('hint') || filters.includes('type'))) {
        if (!filters.includes('cloze')) hidden.add(name)
        continue
      }
      if (answer) {
        hidden.delete(name)
        if (filters.includes('cloze')) continue
      }
      if (filters.some((filter) => filter.startsWith('tts '))) continue
      output += fields.get(name) ?? ''
      if (output.length > 2 ** 20) return null
    }
  }
  return parents.length ? null : output + pattern.slice(start)
}

// Substitute text fields only. Never instantiate card HTML, CSS or JS as a document.
function render(row: Row, deck: string, model?: Model): AnkiNote | null {
  const values = row.flds.split('\x1f')
  const template = model?.tmpls[row.ord] ?? model?.tmpls[0]
  const fields = new Map(model?.flds.map(({ name }, i) => [name, values[i] ?? '']))
  fields.set('Deck', deck)
  const cloze = /\{\{(?:[^{}]+:)*cloze:/i.test(template?.qfmt ?? '') || (!template && /\{\{c\d+::/.test(values[0]))
  const hidden = new Set<string>()
  let front = template ? formatTemplate(template.qfmt, fields, false, hidden) : values[0]
  let back = template ? formatTemplate(template.afmt, fields, true, hidden) : values[1] ?? ''
  if (front === null || back === null) return null
  back = back.replace(/^\s*<hr\b[^>]*>/i, '').trim()
  for (const name of hidden) {
    const value = fields.get(name)
    if (value?.trim()) back = back ? back + '<br>' + value : value
  }
  if (cloze) {
    let index = 0
    const reveal = (_: string, _id: string, text: string) => text.split('::')[0]
    const gap = /\{\{c(\d+)::([\s\S]*?)\}\}/g
    front = front.replace(gap, (match, id, value) => {
      const text = reveal(match, id, value)
      return +id === row.ord + 1 ? '{{c' + ++index + '::' + text + '}}' : text
    })
    if (!index) return null
    back = back.replace(gap, reveal)
  }
  return { key: row.guid + '/' + row.ord, deck, front, back, cloze }
}

/**
 * Anki's WITHOUT ROWID tables require its custom unicase collation even for a
 * full scan. We never compare names. In the private SQLite copy only, replace
 * it with an equal-length built-in name, preserving every record offset.
 * Match the sqlite_schema record (type, name, tbl_name, rootpage, SQL), not
 * the same text in an arbitrary note. Exports can contain stale schema pages.
 */
function portableSchema(bytes: Buffer) {
  for (const name of ['fields', 'templates', 'decks']) {
    const prefix = 'table' + name + name
    let offset = 0
    while ((offset = bytes.indexOf(prefix, offset)) !== -1) {
      offset += prefix.length
      const header = bytes.toString('latin1', offset, offset + 512)
      const sql = /^.{1,8}CREATE TABLE \w+\s*\([^)]*?COLLATE\s+unicase\b/is.exec(header)?.[0]
      if (sql) bytes.write('BINARY ', offset + sql.length - 'unicase'.length, 'ascii')
    }
  }
  return bytes
}

function readNotes(database: DatabaseSync, result: AnkiPackage) {
  database.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON')
  const tables = new Set(database.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND sql LIKE 'CREATE TABLE%'").all().map((row) => row.name))
  const models = new Map<number, Model>()
  const decks = new Map<number, string>()
  if (!tables.has('cards') || !tables.has('notes')) throw new Error('No notes')
  if (tables.has('decks') && tables.has('templates') && tables.has('fields')) {
    for (const row of database.prepare('SELECT id, name FROM decks').iterate()) {
      decks.set(Number(row.id), String(row.name).replaceAll('\x1f', '::'))
    }
    for (const row of database.prepare('SELECT ntid, ord, name FROM fields').iterate()) {
      const id = Number(row.ntid)
      if (!models.has(id)) models.set(id, { flds: [], tmpls: [] })
      models.get(id)!.flds[Number(row.ord)] = { name: String(row.name) }
    }
    for (const row of database.prepare('SELECT ntid, ord, config FROM templates').iterate()) {
      const config = new Map(strings(row.config as Uint8Array))
      const model = models.get(Number(row.ntid))
      if (model) model.tmpls[Number(row.ord)] = { qfmt: config.get(1)?.toString() ?? '', afmt: config.get(2)?.toString() ?? '' }
    }
  } else if (tables.has('col')) {
    const collection = database.prepare('SELECT decks, models FROM col LIMIT 1').get()
    if (collection) {
      for (const [id, deck] of Object.entries<{ name: string }>(JSON.parse(String(collection.decks || '{}')))) decks.set(+id, deck.name)
      for (const [id, model] of Object.entries<Model>(JSON.parse(String(collection.models || '{}')))) models.set(+id, model)
    }
  }
  const query = database.prepare('SELECT n.guid,n.mid,n.flds,c.did,c.ord FROM cards c JOIN notes n ON n.id=c.nid ORDER BY c.id LIMIT 50001')
  let total = 0
  for (const raw of query.iterate()) {
    const row = raw as unknown as Row
    const note = render(row, decks.get(row.did) || 'Anki', models.get(row.mid))
    if (!note) { result.skipped++; continue }
    total += note.front.length + note.back.length
    if (total > 32 * 1024 * 1024 || result.notes.length >= 50_000) throw new Error('Deck too large')
    result.notes.push(note)
  }
}

function* mediaNames(bytes: Buffer, modern: boolean): Generator<[string, string]> {
  if (!modern) {
    yield* Object.entries<string>(JSON.parse(bytes.toString()))
    return
  }
  let index = 0
  for (const [id, entry] of strings(bytes)) {
    if (id !== 1) continue
    const name = new Map(strings(entry)).get(1)
    if (name) yield [String(index), name.toString()]
    index++
  }
}

function imageExtension(bytes: Buffer) {
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg'
  if (/^GIF8[79]a/.test(bytes.subarray(0, 6).toString())) return 'gif'
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'webp'
  return null
}

export function readAnki(bytes: Uint8Array): AnkiPackage {
  if (bytes.length > maxPackageBytes) throw new Error('Package too large')
  const archive = new AdmZip(Buffer.from(bytes))
  const modern = !!archive.getEntry('collection.anki21b')
  let remaining = maxPackageBytes
  const unpack = (name: string, limit: number) => {
    const entry = archive.getEntry(name)
    if (!entry || entry.header.size > limit || ![0, 8].includes(entry.header.method)) throw new Error('Bad archive entry')
    const raw = entry.getCompressedData()
    const input = entry.header.method === 8 ? inflateRawSync(raw, { maxOutputLength: limit }) : raw
    if (input.length !== entry.header.size || crc32(input) !== entry.header.crc) throw new Error('Invalid ZIP')
    const output = modern ? zstdDecompressSync(input, { maxOutputLength: limit }) : input
    remaining -= output.length
    if (remaining < 0) throw new Error('Package too large')
    return output
  }
  const collection = modern ? 'collection.anki21b' : archive.getEntry('collection.anki21') ? 'collection.anki21' : 'collection.anki2'
  const result: AnkiPackage = { notes: [], media: [], skipped: 0, missing: 0 }
  // No member paths are written to disk. SQLite gets only a private, read-only copy.
  const folder = mkdtempSync(join(tmpdir(), 'stemma-import-'))
  try {
    const path = join(folder, 'collection.db')
    writeFileSync(path, portableSchema(unpack(collection, 128 * 1024 * 1024)))
    const db = new DatabaseSync(path, { readOnly: true, allowExtension: false })
    try { readNotes(db, result) } finally { db.close() }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
  if (archive.getEntry('media')) {
    for (const [index, name] of mediaNames(unpack('media', 16 * 1024 * 1024), modern)) {
      if (!/^\d+$/.test(index) || !archive.getEntry(index) || !/\.(png|jpe?g|gif|webp)$/i.test(name)) {
        result.missing++
        continue
      }
      const data = unpack(index, 64 * 1024 * 1024)
      const extension = imageExtension(data)
      if (extension) result.media.push({ name, data: new Uint8Array(data), extension })
      else result.missing++
    }
  }
  return result
}
