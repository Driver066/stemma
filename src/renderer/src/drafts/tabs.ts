import { lazy } from 'react'
import { DRAFT_IDS, DRAFT_LABELS, DRAFT_ORDER } from '../../../shared/drafts'
import { chemistryDraft } from './chemistryDraft'
import { codeDraft } from './codeDraft'
import type { DraftTab } from './types'

/**
 * The tabs of the scratchpad, in the bar's order (DRAFT_ORDER, which gives
 * each its key). A new draft is added here and to DRAFT_IDS.
 */
const TABS: DraftTab[] = [
  {
    id: 'chemistry',
    label: DRAFT_LABELS.chemistry,
    icon: 'M8 2l5 3v6l-5 3-5-3V5zM8 5.5l2.6 1.5v3L8 11.5 5.4 10V7z',
    draft: chemistryDraft,
    Page: lazy(() => import('./ChemistryDraftPage'))
  },
  {
    id: 'code',
    label: DRAFT_LABELS.code,
    icon: 'M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5M9 3l-2 10',
    draft: codeDraft,
    Page: lazy(() => import('./CodeDraftPage'))
  }
]

export const DRAFT_TABS: readonly DraftTab[] = DRAFT_ORDER.flatMap((id) => TABS.filter((tab) => tab.id === id && DRAFT_IDS.includes(id)))
