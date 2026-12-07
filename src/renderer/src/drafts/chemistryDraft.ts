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
