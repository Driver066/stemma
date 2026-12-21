import { codeDraftFile, codeDraftIsEmpty, emptyCodeDraft, parseCodeDraft } from '../../../shared/codeDraft'
import type { CodeDraftState } from '../../../shared/codeDraft'
import { t } from '../i18n'
import { storedDraft } from './storedDraft'

export type { CodeDraftMode, CodeDraftState } from '../../../shared/codeDraft'

export const codeDraft = storedDraft<CodeDraftState>('code', {
  empty: emptyCodeDraft(),
  isEmpty: codeDraftIsEmpty,
  parse: parseCodeDraft,
  serialize: (state) => JSON.stringify(state),
  toFile: (state) => codeDraftFile(state, { notebook: t('drafts.code.notebookName'), code: t('drafts.code.fileName') })
})

// Clearing keeps the language and whether it is a notebook.
codeDraft.reset = () => {
  const { mode, language, notebookLanguage, nativeSpec } = codeDraft.get()
  codeDraft.set({ ...emptyCodeDraft(mode, language), notebookLanguage, nativeSpec })
}
