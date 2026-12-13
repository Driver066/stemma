import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNull, PDFNumber, PDFRef } from 'pdf-lib'
import type { BookmarkNode } from './bookmarks'

/**
 * Writes bookmarks into a PDF, in place of the ones it has. A bookmark
 * that was in the file keeps its own entry, with what it held besides its
 * title and its place in the tree; a new one, or one given another page,
 * leads to its page.
 */

/** Why a PDF's bookmarks cannot be written. */
export class BookmarkWriteError extends Error {
  constructor(readonly reason: 'encrypted' | 'changed') {
    super(reason === 'encrypted' ? 'The PDF is encrypted.' : 'The PDF’s bookmarks changed since they were read.')
  }
}

const name = (value: string): PDFName => PDFName.of(value)

/** The entries of the file's outline, depth first, as pdf.js lists them; a loop in the tree is not followed twice. */
function outlineEntries(document: PDFDocument): PDFRef[] {
  const entries: PDFRef[] = []
  const seen = new Set<string>()
  const outlines = document.catalog.lookupMaybe(name('Outlines'), PDFDict)
  const walk = (first: unknown): void => {
    let ref = first
    while (ref instanceof PDFRef && !seen.has(ref.toString())) {
      seen.add(ref.toString())
      const dict = document.context.lookupMaybe(ref, PDFDict)
      if (!dict) return
      entries.push(ref)
      walk(dict.get(name('First')))
      ref = dict.get(name('Next'))
    }
  }
  if (outlines) walk(outlines.get(name('First')))
  return entries
}

/** How many bookmarks the outline has, at every depth: for checking that it is the one the editor read. */
export async function countBookmarks(bytes: Uint8Array): Promise<number> {
  const document = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  return outlineEntries(document).length
}

/** The keys that place an entry in the tree, written anew for each. */
const TREE_KEYS = ['Parent', 'Prev', 'Next', 'First', 'Last', 'Count', 'Title']

/**
 * The PDF `bytes` with `nodes` as its bookmarks. `expected` is the number
 * of bookmarks the editor read: if the file has another number, the file
 * changed meanwhile and nothing is written.
 */
export async function writeBookmarks(bytes: Uint8Array, nodes: readonly BookmarkNode[], expected: number): Promise<Uint8Array> {
  const document = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  if (document.isEncrypted) throw new BookmarkWriteError('encrypted')
  const { context, catalog } = document
  const entries = outlineEntries(document)
  if (entries.length !== expected) throw new BookmarkWriteError('changed')
  const pages = document.getPages()

  /** Where a new or retargeted bookmark leads: its page, at `top` or the top of the page. */
  const destination = (node: BookmarkNode): PDFArray | null => {
    if (node.page === null || node.page < 1 || node.page > pages.length) return null
    const page = pages[node.page - 1]
    const box = page.getMediaBox()
    const top = node.top ?? box.y + box.height
    return context.obj([page.ref, name('XYZ'), PDFNull, PDFNumber.of(Math.round(top * 100) / 100), PDFNull])
  }

  const kept = new Set<string>()
  const outlinesRef = context.nextRef()

  /** Writes the bookmarks of one level under `parent`; returns their refs and how many show when the PDF opens. */
  const level = (items: readonly BookmarkNode[], parent: PDFRef): { refs: PDFRef[]; visible: number } => {
    const refs = items.map((node) => {
      const original = node.source !== null ? entries[node.source] : undefined
      if (original && !kept.has(original.toString())) {
        kept.add(original.toString())
        return original
      }
      return context.nextRef()
    })
    let visible = 0
    items.forEach((node, index) => {
      const ref = refs[index]
      const old = node.source !== null && entries[node.source] === ref ? context.lookupMaybe(ref, PDFDict) : undefined
      const dict = PDFDict.withContext(context)
      if (old) for (const [key, value] of old.entries()) if (!TREE_KEYS.includes(key.asString().slice(1))) dict.set(key, value)
      if (!old || node.retargeted) {
        // Where the bookmark leads now: its page, in place of what the file had.
        dict.delete(name('A'))
        dict.delete(name('SE'))
        const dest = destination(node)
        if (dest) dict.set(name('Dest'), dest)
        else dict.delete(name('Dest'))
      }
      dict.set(name('Title'), PDFHexString.fromText(node.title))
      dict.set(name('Parent'), parent)
      if (index > 0) dict.set(name('Prev'), refs[index - 1])
      if (index < refs.length - 1) dict.set(name('Next'), refs[index + 1])
      visible += 1
      if (node.items.length > 0) {
        const below = level(node.items, ref)
        dict.set(name('First'), below.refs[0])
        dict.set(name('Last'), below.refs[below.refs.length - 1])
        dict.set(name('Count'), PDFNumber.of(node.open ? below.visible : -below.visible))
        if (node.open) visible += below.visible
      }
      context.assign(ref, dict)
    })
    return { refs, visible }
  }

  const top = level(nodes, outlinesRef)
  // The entries that are gone, so that the file does not keep them.
  for (const ref of entries) if (!kept.has(ref.toString())) context.delete(ref)
  const oldOutlines = catalog.get(name('Outlines'))
  if (oldOutlines instanceof PDFRef) context.delete(oldOutlines)

  if (top.refs.length === 0) {
    catalog.delete(name('Outlines'))
    if (catalog.lookupMaybe(name('PageMode'), PDFName) === name('UseOutlines')) catalog.delete(name('PageMode'))
  } else {
    const outlines = context.obj({
      Type: 'Outlines',
      First: top.refs[0],
      Last: top.refs[top.refs.length - 1],
      Count: top.visible
    })
    context.assign(outlinesRef, outlines)
    catalog.set(name('Outlines'), outlinesRef)
  }
  // A file that packs its objects into streams stays packed; one that does not stays readable by older programs.
  const packed = hasObjectStreams(bytes)
  return document.save({ useObjectStreams: packed, updateFieldAppearances: false })
}

/** Whether a PDF keeps objects in object streams, as files from PDF 1.5 on can. */
function hasObjectStreams(bytes: Uint8Array): boolean {
  const marker = [47, 79, 98, 106, 83, 116, 109] // "/ObjStm"
  outer: for (let index = 0; index <= bytes.length - marker.length; index++) {
    for (let offset = 0; offset < marker.length; offset++) if (bytes[index + offset] !== marker[offset]) continue outer
    return true
  }
  return false
}
