import { t } from '../i18n'
import { textDraft } from './textDraft'

/** The plot draft: the lines of one plot block, saved as a note that holds it. */
export const plotDraft = textDraft('plot', (text) => ({
  name: `${t('drafts.plot.fileName')}.md`,
  content: '```plot\n' + text + '\n```\n'
}))
