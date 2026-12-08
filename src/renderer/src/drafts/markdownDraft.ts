import { MARKDOWN_DRAFT_PATH } from '../../../shared/drafts'
import { qualifyLocalLinks, rewriteLinks } from '../../../shared/links'
import { createChannel } from '../events'
import { t } from '../i18n'
import { workspaceFiles } from '../links/fileIndex'
import { storedDraft } from './storedDraft'

/**
 * The Markdown draft: a note of its own in the scratchpad, beside the one
 * being written, for a problem copied there to keep in sight, or for
 * working something out with the math of a note. It is kept by the main
 * process, as a pasted problem can be long.
 */
export const markdownDraft = storedDraft<string>('markdown', {
  empty: '',
  isEmpty: (text) => text.trim() === '',
  parse(text) {
    const value = (JSON.parse(text) as { text?: unknown }).text
    return typeof value === 'string' ? value : ''
  },
  serialize: (text) => JSON.stringify({ text }),
  toFile(text) {
    const content = text.endsWith('\n') ? text : `${text}\n`
    return {
      name: `${t('drafts.markdown.fileName')}.md`,
      content,
      // Its links are read from the top of the folder: saved deeper, they are changed to lead to the same files.
      retarget: (inWorkspace) => carryLinks(content, MARKDOWN_DRAFT_PATH, inWorkspace)
    }
  }
})

/** Published after text was added to the end of the draft, for its page to show it. */
export const markdownDraftAppended = createChannel<void>()

/**
 * `text` from the note at `from`, with its links changed to lead from
 * `to` where they led from `from`. Either may be the draft.
 */
export function carryLinks(text: string, from: string, to: string): string {
  const files = workspaceFiles()
  // Links to places in a note name it once they leave it; in the draft, they are to places in the draft.
  const named = from === MARKDOWN_DRAFT_PATH || from === to ? text : qualifyLocalLinks(text, from, files)
  return rewriteLinks(named, from, to, { before: files, after: files, moved: (path) => path }) ?? named
}

/** Adds `text`, taken from the note at `from`, to the end of the draft, after a blank line. */
export async function appendToMarkdownDraft(text: string, from: string): Promise<void> {
  // Set before it is read, the draft would lose what it holds.
  await markdownDraft.ready()
  const added = carryLinks(text, from, MARKDOWN_DRAFT_PATH).replace(/\s+$/, '')
  if (added === '') return
  const current = markdownDraft.get().replace(/\s+$/, '')
  markdownDraft.set(current === '' ? `${added}\n` : `${current}\n\n${added}\n`)
  markdownDraftAppended.publish()
}

let draftHasFocus = false
let draftElement: HTMLElement | null = null

/**
 * Follows whether the draft's editor, `element`, has the focus, or had it
 * last while a menu of the menu bar is open, so that the commands of the
 * menus act on it then. Returns the way to stop.
 */
export function followDraftFocus(element: HTMLElement): () => void {
  draftElement = element
  const listener = (event: FocusEvent): void => {
    draftHasFocus = event.target instanceof Node && element.contains(event.target)
  }
  document.addEventListener('focusin', listener)
  return () => {
    document.removeEventListener('focusin', listener)
    if (draftElement === element) {
      draftElement = null
      draftHasFocus = false
    }
  }
}

/**
 * Whether the commands that act on the note in front, such as working out
 * math, are to act on the draft instead: its editor was the last given the
 * focus, and it is showing.
 */
export function draftIsInFront(): boolean {
  // Hidden with the bar or behind another of its tabs, it is not.
  return draftHasFocus && draftElement !== null && draftElement.isConnected && draftElement.getClientRects().length > 0
}
