import type { AnkiPackage } from '../../../shared/anki'
import { createCard, validCard, type CardText, type Library } from '../../../shared/studyCards'
import { clipToMarkdown } from '../browser/clipMarkdown'
import { saveAttachments } from '../editor/attachments'
import { t } from '../i18n'
import { pictureLink } from './media'

type ImageFile = { name: string; data: Uint8Array }
type Candidate = { deck: string; text: CardText; files: string[] }

export interface ImportPlan {
  cards: Candidate[]
  images: Map<string, ImageFile>
  skipped: number
  missing: number
}

export async function planImport(pkg: AnkiPackage, active: () => boolean): Promise<ImportPlan> {
  const pictures = new Map(pkg.media.map(({ name, data, extension }) => [
    name, { data, name: 'Anki-' + crypto.randomUUID() + '.' + extension }
  ]))
  const images = new Map<string, ImageFile>()
  const missing = new Set<string>()
  // Template contents live in an inert document. Only local raster media with
  // generated names reaches Markdown, and only after the preview is confirmed.
  const template = document.createElement('template')
  const decoder = document.createElement('template')
  const decodeMath = (source: string) => {
    decoder.innerHTML = source.replaceAll('<', '&lt;')
    return decoder.content.textContent ?? ''
  }
  const markdown = (html: string, files: Set<string>) => {
    if (!html) return ''
    const math: string[] = []
    template.innerHTML = html.replace(/\[sound:[^\]]*\]/gi, '')
      .replace(/\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g, (_, inline, block) =>
        '\uE000' + (math.push(inline != null ? '$' + decodeMath(inline) + '$' : '$$\n' + decodeMath(block) + '\n$$') - 1) + '\uE001')
    const body = template.content
    for (const node of body.querySelectorAll('script,style,iframe,object,embed,svg,audio,video,template,link,source')) node.remove()
    for (const link of body.querySelectorAll('a')) {
      if (!/^https?:\/\//i.test(link.getAttribute('href') ?? '')) link.removeAttribute('href')
    }
    const replacements = new Map<string, string>()
    for (const image of body.querySelectorAll('img')) {
      const src = image.getAttribute('src') ?? ''
      let file = pictures.get(src)
      try { file ??= pictures.get(decodeURIComponent(src)) } catch { /* Anki also accepts literal percent signs. */ }
      if (!file) { missing.add(src); image.remove(); continue }
      files.add(file.name)
      images.set(file.name, file)
      replacements.set(src, file.name)
    }
    return clipToMarkdown(body, replacements)
      .replace(/\uE000(\d+)\uE001/g, (_, i) => math[i] ?? '')
      .replace(/\{\{c(\d+)::([\s\S]*?)\}\}/g, (_, id, text: string) => '{{c' + id + '::' + text.trim().replace(/\s*\n\s*/g, ' ') + '}}')
  }
  const cards: Candidate[] = []
  let skipped = pkg.skipped
  for (const [index, note] of pkg.notes.entries()) {
    if (index % 100 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0))
      if (!active()) throw new Error('Cancelled')
    }
    const files = new Set<string>()
    const front = markdown(note.front, files)
    const back = markdown(note.back, files)
    const text: CardText = {
      kind: note.cloze ? 'cloze' : back ? 'basic' : 'single',
      front, back, alternatives: {}, ankiId: note.key
    }
    if (validCard(text)) cards.push({ text, deck: note.deck, files: [...files] })
    else skipped++
  }
  return { cards, images, skipped, missing: pkg.missing + missing.size }
}

export function previewImport(data: Library, plan: ImportPlan) {
  const ids = new Set(data.cards.map((card) => card.ankiId))
  const decks = new Map<string, number>()
  const files = new Set<ImageFile>()
  const cards = plan.cards.filter(({ text, deck, files: names }) => {
    if (ids.has(text.ankiId)) return false
    ids.add(text.ankiId)
    decks.set(deck, (decks.get(deck) ?? 0) + 1)
    for (const name of names) files.add(plan.images.get(name)!)
    return true
  })
  return { ...plan, cards, decks, files: [...files], dupes: plan.cards.length - cards.length }
}

export async function applyImport(data: Library, preview: ReturnType<typeof previewImport>) {
  const paths = new Map<string, string>()
  if (preview.files.length) {
    const saved = await saveAttachments(preview.files, '')
    if (saved.length !== preview.files.length) throw new Error('Attachment write failed')
    saved.forEach(({ path }, i) => paths.set(preview.files[i].name, pictureLink(path)))
  }
  const decks = [...data.decks]
  const names = new Map(decks.map((deck) => [(deck.name || t('cards.default')).toLowerCase(), deck.id]))
  const now = new Date()
  const incoming = preview.cards.map(({ deck, text, files }) => {
    let id = names.get(deck.toLowerCase())
    if (!id) {
      id = crypto.randomUUID()
      decks.push({ id, name: deck, newLimit: 10 })
      names.set(deck.toLowerCase(), id)
    }
    let { front, back } = text
    for (const file of files) {
      const link = paths.get(file)!
      front = front.replaceAll(file, () => link)
      back = back.replaceAll(file, () => link)
    }
    return createCard({ ...text, front, back }, id, now)
  })
  return { library: { ...data, decks, cards: data.cards.concat(incoming) }, deckId: incoming[0].deck }
}
