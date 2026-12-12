import { lazy } from 'react'
import { Calculator, ChartSpline, CodeXml, Hexagon, NotebookPen, PencilLine } from 'lucide-react'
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
    Icon: ChartSpline,
    draft: plotDraft,
    Page: lazy(() => import('./PlotDraftPage'))
  },
  {
    id: 'calculator',
    label: DRAFT_LABELS.calculator,
    Icon: Calculator,
    draft: calculatorDraft,
    Page: lazy(() => import('./CalculatorDraftPage'))
  },
  {
    id: 'chemistry',
    label: DRAFT_LABELS.chemistry,
    Icon: Hexagon,
    draft: chemistryDraft,
    Page: lazy(() => import('./ChemistryDraftPage'))
  },
  {
    id: 'code',
    label: DRAFT_LABELS.code,
    Icon: CodeXml,
    draft: codeDraft,
    Page: lazy(() => import('./CodeDraftPage'))
  },
  {
    id: 'markdown',
    label: DRAFT_LABELS.markdown,
    Icon: NotebookPen,
    draft: markdownDraft,
    Page: lazy(() => import('./MarkdownDraftPage'))
  },
  {
    id: 'drawing',
    label: DRAFT_LABELS.drawing,
    Icon: PencilLine,
    draft: drawingDraft,
    Page: lazy(() => import('./DrawingDraftPage'))
  }
]

export const DRAFT_TABS: readonly DraftTab[] = DRAFT_ORDER.flatMap((id) => TABS.filter((tab) => tab.id === id && DRAFT_IDS.includes(id)))
