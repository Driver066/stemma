import { lazy } from 'react'
import { DRAFT_IDS, DRAFT_LABELS, DRAFT_ORDER } from '../../../shared/drafts'
import { calculatorDraft } from '../calculator/draft'
import { chemistryDraft } from './chemistryDraft'
import { codeDraft } from './codeDraft'
import { drawingDraft } from './drawingDraft'
import { markdownDraft } from './markdownDraft'
import { plotDraft } from './plotDraft'
import type { DraftTab } from './types'

/**
 * The tabs of the scratchpad, in the bar's order (DRAFT_ORDER, which gives
 * each its key). A new draft is added here and to DRAFT_IDS.
 */
const TABS: DraftTab[] = [
  {
    id: 'plot',
    label: DRAFT_LABELS.plot,
    icon: 'M2 13.5h12M2.5 14V2M3.5 11c2-6 3.5-7 5-3.5S12 9 13.5 4',
    draft: plotDraft,
    Page: lazy(() => import('./PlotDraftPage'))
  },
  {
    id: 'calculator',
    label: DRAFT_LABELS.calculator,
    icon: 'M4 2.5h8a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1v-9a1 1 0 011-1zM5 5h6M5.5 8.5h1M9.5 8.5h1M5.5 11h1M9.5 11h1',
    draft: calculatorDraft,
    Page: lazy(() => import('./CalculatorDraftPage'))
  },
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
  },
  {
    id: 'markdown',
    label: DRAFT_LABELS.markdown,
    icon: 'M2.5 3.5h11v9h-11zM4.5 10V6l1.75 2L8 6v4M11 6v4M9.5 8.5L11 10l1.5-1.5',
    draft: markdownDraft,
    Page: lazy(() => import('./MarkdownDraftPage'))
  },
  {
    id: 'drawing',
    label: DRAFT_LABELS.drawing,
    icon: 'M3 13l1-3.5L11 2.5a1.4 1.4 0 012 2L6 11.5zM9.5 4l2.5 2.5M2.5 14.5h11',
    draft: drawingDraft,
    Page: lazy(() => import('./DrawingDraftPage'))
  }
]

export const DRAFT_TABS: readonly DraftTab[] = DRAFT_ORDER.flatMap((id) => TABS.filter((tab) => tab.id === id && DRAFT_IDS.includes(id)))
