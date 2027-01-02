import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { zstdCompressSync } from 'node:zlib'
import AdmZip from 'adm-zip'

// Length-delimited fields in these tiny test messages all fit a one-byte varint.
function field(id: number, value: string | Buffer) {
  const data = Buffer.from(value)
  if (data.length >= 128) throw new Error('Field too long')
  return Buffer.concat([Buffer.from([id * 8 + 2, data.length]), data])
}

export function ankiFixture(modern: boolean, image: Buffer) {
  const folder = mkdtempSync(join(tmpdir(), 'stemma-anki-test-'))
  const path = join(folder, 'collection')
  const zip = new AdmZip()
  const file = 'gráph 1.png'
  const decks = { 7: { name: 'Science::Motion' }, 8: { name: 'Geography' } }
  const fields = [{ name: 'Prompt' }, { name: 'Explanation' }]
  const models = {
    2: { flds: fields, tmpls: [
      { qfmt: '{{#Prompt}}{{^Reveal}}{{Prompt}}{{/Reveal}}{{#Reveal}}leak: {{Explanation}}{{/Reveal}}{{/Prompt}}{{type:Explanation}}', afmt: '{{FrontSide}}<hr id=answer>{{type:Explanation}}' },
      { qfmt: '{{Explanation}}{{hint:Prompt}}', afmt: '{{FrontSide}}' }
    ] },
    3: { flds: fields, tmpls: [{ qfmt: '{{cloze:Prompt}}', afmt: '{{cloze:Prompt}}<br>{{Explanation}}' }] }
  }
  try {
    const db = new DatabaseSync(path)
    try {
      db.exec('CREATE TABLE notes(id INTEGER PRIMARY KEY,guid TEXT,mid INTEGER,flds TEXT); CREATE TABLE cards(id INTEGER PRIMARY KEY,nid INTEGER,did INTEGER,ord INTEGER)')
      db.exec('INSERT INTO cards VALUES(1,1,7,0),(2,1,7,1),(3,2,8,0),(4,2,8,1)')
      const note = db.prepare('INSERT INTO notes VALUES(?,?,?,?)')
      note.run(1, 'note-1', 2, '<b>Force</b><script>throw 1</script>\x1f\\(F=ma &lt; 100\\)<img src="gr%C3%A1ph%201.png">')
      note.run(2, 'note-2', 3, '{{c1::A::hint}} and {{c1::B}} vs {{c2::C}}\x1fRelated places')
      if (modern) {
        db.exec('CREATE TABLE decks(id INTEGER,name TEXT); CREATE TABLE fields(ntid INTEGER,ord INTEGER,name TEXT COLLATE NOCASE , PRIMARY KEY(ntid,ord)) WITHOUT ROWID; CREATE TABLE templates(ntid INTEGER,ord INTEGER,name TEXT COLLATE NOCASE ,config BLOB,PRIMARY KEY(ntid,ord)) WITHOUT ROWID')
        for (const [id, { name }] of Object.entries(decks)) db.prepare('INSERT INTO decks VALUES(?,?)').run(+id, name.replace('::', '\x1f'))
        for (const [id, model] of Object.entries(models)) {
          model.flds.forEach(({ name }, i) => db.prepare('INSERT INTO fields VALUES(?,?,?)').run(+id, i, name))
          model.tmpls.forEach(({ qfmt, afmt }, i) => db.prepare('INSERT INTO templates VALUES(?,?,?,?)').run(+id, i, 'Card ' + i, Buffer.concat([field(1, qfmt), field(2, afmt)])))
        }
      } else {
        db.exec('CREATE TABLE col(decks TEXT,models TEXT)')
        db.prepare('INSERT INTO col VALUES(?,?)').run(JSON.stringify(decks), JSON.stringify(models))
      }
    } finally { db.close() }
    const collection = readFileSync(path)
    if (modern) {
      // Reproduce the collation registered by Anki's SQLite build.
      const marker = 'COLLATE NOCASE '
      let at = collection.indexOf(marker)
      while (at >= 0) {
        collection.write('COLLATE unicase', at)
        at = collection.indexOf(marker, at + marker.length)
      }
      zip.addFile('collection.anki2', Buffer.from('Upgrade Anki'))
      zip.addFile('collection.anki21b', zstdCompressSync(collection))
      zip.addFile('media', zstdCompressSync(field(1, field(1, file))))
      zip.addFile('0', zstdCompressSync(image))
    } else {
      zip.addFile('collection.anki2', collection)
      zip.addFile('media', Buffer.from(JSON.stringify({ 0: file })))
      zip.addFile('0', image)
    }
    return zip.toBuffer()
  } finally { rmSync(folder, { recursive: true, force: true }) }
}
