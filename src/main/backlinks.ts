import { promises as fs } from 'node:fs'
import path from 'node:path'
import { outgoingSpans, placesOf, unlinkedMentions } from '../shared/backlinks'
import type { BacklinkResult, Span } from '../shared/backlinks'
import { isNote } from '../shared/links'
import { baseName, splitExtension } from '../shared/paths'
import { SEARCH_LIMITS } from './search'

/** Notes larger than this are not read for links. */
const MAX_NOTE_BYTES = SEARCH_LIMITS.fileBytes
/** Notes read at the same time. */
const BATCH = 32
/** At most this many places are listed in each part of the result. */
const MAX_PLACES = 500

interface Entry {
  mtimeMs: number
  size: number
  text: string
  /** Where its links are, by the files they lead to. */
  links: Map<string, Span[]>
  /** The file list the links were resolved against. */
  files: readonly string[]
}

/**
 * Finds the notes that link to a note. Each note's text and links are kept
 * until the note changes on disk, so that asking again, as the panel does
 * when another note is opened, reads only what changed.
 */
export class BacklinkIndex {
  private entries = new Map<string, Entry>()
  private root: string | null = null
  /** The file list last asked with, kept so that an equal list is the same array and links stay resolved. */
  private files: readonly string[] = []

  private async entry(root: string, note: string, files: readonly string[]): Promise<Entry | null> {
    const file = path.join(root, ...note.split('/'))
    let stat: Awaited<ReturnType<typeof fs.stat>>
    try {
      stat = await fs.stat(file)
    } catch {
      this.entries.delete(note)
      return null
    }
    if (!stat.isFile() || stat.size > MAX_NOTE_BYTES) return null
    const known = this.entries.get(note)
    if (known && known.mtimeMs === stat.mtimeMs && known.size === stat.size) {
      // Links resolve by the files there are; a file added or removed may change where they lead.
      if (known.files !== files) {
        known.links = outgoingSpans(known.text, note, files)
        known.files = files
      }
      return known
    }
    let text: string
    try {
      text = await fs.readFile(file, 'utf8')
    } catch {
      return null
    }
    const fresh: Entry = { mtimeMs: stat.mtimeMs, size: stat.size, text, links: outgoingSpans(text, note, files), files }
    this.entries.set(note, fresh)
    return fresh
  }

  /**
   * The links to `target` in the notes of the workspace, and the places
   * that write its name without a link. `files` is every file of the
   * workspace, as listed for searching.
   */
  async find(root: string, target: string, files: readonly string[], isCancelled: () => boolean = () => false): Promise<BacklinkResult> {
    if (this.root !== root) {
      this.entries.clear()
      this.root = root
    }
    // Each request lists the files afresh; an unchanged list keeps the links resolved against it.
    if (files.length === this.files.length && files.every((file, index) => file === this.files[index])) files = this.files
    else this.files = files
    const notes = files.filter(isNote)
    const listed = new Set(notes)
    for (const known of this.entries.keys()) if (!listed.has(known)) this.entries.delete(known)
    const name = splitExtension(baseName(target)).stem
    const result: BacklinkResult = { linked: [], unlinked: [] }
    for (let start = 0; start < notes.length; start += BATCH) {
      if (isCancelled()) break
      const batch = notes.slice(start, start + BATCH)
      const entries = await Promise.all(batch.map((note) => this.entry(root, note, files)))
      entries.forEach((entry, index) => {
        const note = batch[index]
        if (!entry || note === target) return
        const spans = entry.links.get(target)
        if (spans && result.linked.length < MAX_PLACES) {
          for (const place of placesOf(entry.text, spans)) if (result.linked.length < MAX_PLACES) result.linked.push({ path: note, ...place })
        }
        // A note that links to it may also name it elsewhere without a link, as Obsidian lists too.
        if (isNote(target) && result.unlinked.length < MAX_PLACES) {
          for (const place of unlinkedMentions(entry.text, name).slice(0, MAX_PLACES - result.unlinked.length)) {
            result.unlinked.push({ path: note, ...place })
          }
        }
      })
    }
    return result
  }
}
