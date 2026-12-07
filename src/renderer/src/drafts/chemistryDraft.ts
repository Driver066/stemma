import { t } from '../i18n'
import { storedDraft } from './storedDraft'

/**
 * The structure draft: what is drawn, as a Ketcher (.ket) file with the
 * lone pairs and arrows drawn over it, or nothing.
 */
export const chemistryDraft = storedDraft<string>('chemistry', {
  empty: '',
  isEmpty: (ket) => ket === '',
  parse: (text) => text,
  serialize: (ket) => ket,
  toFile: (ket) => ({ name: `${t('drafts.chemistry.fileName')}.ket`, content: ket })
})

/** The name a draft's structure goes by in the files that keep electrons beside it. */
export const DRAFT_KET = 'draft.ket'

let catchUp: (() => Promise<void>) | null = null

/**
 * Lets the page keep what was drawn a moment ago and not kept yet, before
 * the draft is saved as a file. Returns the way to stop.
 */
export function catchUpWith(keepNow: () => Promise<void>): () => void {
  catchUp = keepNow
  return () => {
    if (catchUp === keepNow) catchUp = null
  }
}

const asFile = chemistryDraft.toFile
chemistryDraft.toFile = async () => {
  await catchUp?.()
  return asFile()
}
