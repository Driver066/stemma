import { Eraser, Eye, EyeOff, RemoveFormatting } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { documentInPanel, subscribeStatus } from '../editor/registry'
import { tapeControlsChanged, tapeOverlay } from '../editor/studyTape'
import type { TapeTool } from '../editor/studyTape'
import { t } from '../i18n'

function TapeRoll() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <circle cx="9" cy="12" r="7" /><circle cx="9" cy="12" r="2.4" />
      <path d="M9 19h13l-1.5-2 1.5-2h-7" />
    </svg>
  )
}

/** Only the tape eraser belongs to the expandable tape controls. */
export function TapeTools({ tabId, preview, reading }: { tabId: string; preview: boolean; reading: boolean }) {
  const view = useSyncExternalStore(subscribeStatus, () => documentInPanel(tabId)?.view?.())
  const plugin = view?.plugin(tapeOverlay)
  const active = useSyncExternalStore(tapeControlsChanged.subscribe, () => plugin?.tool)
  const revealed = useSyncExternalStore(tapeControlsChanged.subscribe, () => plugin?.revealed)
  function tool(id: TapeTool, Icon: typeof Eraser | typeof TapeRoll) {
    return (
      <button type="button" className="icon-button tape-tool" data-tool={id}
        title={t(`tape.${id}.hint`)} aria-label={t(`tape.${id}`)} aria-pressed={id === active}
        onMouseDown={(event) => event.preventDefault()} onClick={() => plugin?.choose(id)}>
        <Icon size={16} />
      </button>
    )
  }
  return (
    <>
      {!reading && (active === 'tape' || active === 'erase') && tool('erase', Eraser)}
      {!reading && tool('tape', TapeRoll)}
      {preview && (
        <button type="button" className="icon-button tape-tool" data-tool="visibility"
          title={t(revealed ? 'tape.hide' : 'tape.show')} aria-label={t(revealed ? 'tape.hide' : 'tape.show')}
          aria-pressed={!!revealed} onMouseDown={(event) => event.preventDefault()} onClick={() => plugin?.toggleAll()}>
          {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      )}
      {!reading && tool('format', RemoveFormatting)}
      {(!reading || preview) && <span className="mode-divider" aria-hidden="true" />}
    </>
  )
}
