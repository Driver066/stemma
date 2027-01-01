import { appendSelection, blankCard } from '../../../shared/studyCards'
import type { CardText, Face } from '../../../shared/studyCards'
import { createChannel } from '../events'
import { documentInPanel } from '../editor/registry'
import { fileKind } from '../editor/languages'
import { recordEvent } from '../exercises/facts'
import { workspaceFiles } from '../links/fileIndex'

export const sendToCard = createChannel<{ face: Face; text: string; source: string }>()

export function selectedText(tab: string | null): string {
  const doc = tab && documentInPanel(tab)
  if (!doc || fileKind(doc.path) !== 'markdown') return ''
  const state = doc.state?.()
  return state?.selection.ranges.map(({ from, to }) => state.sliceDoc(from, to)).filter(Boolean).join('\n\n').trim() ?? ''
}

export function collect(tab: string | null, face: Face = 'front'): void {
  const source = tab && documentInPanel(tab)?.path
  const text = selectedText(tab)
  if (!text || !source) return
  sendToCard.publish({ face, text, source })
  recordEvent('cards:' + face)
}

/** The draft lives with the workspace even if the panel is closed or moved. */
export class CardDraft {
  private text = blankCard()
  private readonly changes = createChannel<void>()
  private sent = 0
  readonly subscribe = this.changes.subscribe
  readonly read = (): CardText => this.text
  readonly serial = (): number => this.sent
  set = (text: CardText): void => {
    this.text = text
    this.changes.publish()
  }
  append(face: Face, text: string, source: string): void {
    this.sent++
    this.set(appendSelection(this.text, face, text, source, workspaceFiles()))
  }
}
