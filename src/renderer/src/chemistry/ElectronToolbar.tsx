import type { ReactNode } from 'react'
import { t } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'
import type { ElectronSettings, ElectronTool } from './electronLayer'

/**
 * The tools of the electron layer, on a strip over the structure editor:
 * whether lone pairs are counted and shown, how they are drawn, and the
 * marks and arrows to add by hand.
 */

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const }

function Glyph(props: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      {props.children}
    </svg>
  )
}

const ICONS: Record<Exclude<ElectronTool, null>, ReactNode> = {
  pair: (
    <Glyph>
      <text x="12" y="17" fontSize="13" textAnchor="middle" fill="currentColor" fontFamily="Arial, sans-serif">
        O
      </text>
      <circle cx="9" cy="4" r="1.6" fill="currentColor" />
      <circle cx="15" cy="4" r="1.6" fill="currentColor" />
    </Glyph>
  ),
  electron: (
    <Glyph>
      <text x="12" y="17" fontSize="13" textAnchor="middle" fill="currentColor" fontFamily="Arial, sans-serif">
        C
      </text>
      <circle cx="12" cy="4" r="1.6" fill="currentColor" />
    </Glyph>
  ),
  plus: (
    <Glyph>
      <circle cx="12" cy="12" r="7" {...STROKE} />
      <path d="M8 12h8M12 8v8" {...STROKE} />
    </Glyph>
  ),
  minus: (
    <Glyph>
      <circle cx="12" cy="12" r="7" {...STROKE} />
      <path d="M8 12h8" {...STROKE} />
    </Glyph>
  ),
  'partial-plus': (
    <Glyph>
      <text x="12" y="17" fontSize="13" textAnchor="middle" fill="currentColor" fontFamily="Arial, sans-serif">
        <tspan fontStyle="italic">δ</tspan>+
      </text>
    </Glyph>
  ),
  'partial-minus': (
    <Glyph>
      <text x="12" y="17" fontSize="13" textAnchor="middle" fill="currentColor" fontFamily="Arial, sans-serif">
        <tspan fontStyle="italic">δ</tspan>−
      </text>
    </Glyph>
  ),
  'arrow-2': (
    <Glyph>
      <path d="M4 18C5 8 15 5 19 11" {...STROKE} />
      <path d="M20.5 13.5 19.6 8.4 15.8 11.6Z" fill="currentColor" />
    </Glyph>
  ),
  'arrow-1': (
    <Glyph>
      <path d="M4 18C5 8 15 5 19 11" {...STROKE} />
      <path d="M20.5 13.5 15.8 11.6 18.6 10.8Z" fill="currentColor" />
    </Glyph>
  ),
  erase: (
    <Glyph>
      <path d="M14 4 20 10 11 19H6l-2-2 10-13ZM9 9l6 6M11 19h9" {...STROKE} strokeLinejoin="round" />
    </Glyph>
  )
}

const TITLES: Record<Exclude<ElectronTool, null>, MessageKey> = {
  pair: 'electrons.pair',
  electron: 'electrons.electron',
  plus: 'electrons.plus',
  minus: 'electrons.minus',
  'partial-plus': 'electrons.partialPlus',
  'partial-minus': 'electrons.partialMinus',
  'arrow-2': 'electrons.arrow2',
  'arrow-1': 'electrons.arrow1',
  erase: 'electrons.erase'
}

const TOOLS: Exclude<ElectronTool, null>[] = ['pair', 'electron', 'plus', 'minus', 'partial-plus', 'partial-minus', 'arrow-2', 'arrow-1', 'erase']

export function ElectronToolbar(props: {
  settings: ElectronSettings
  onTool(tool: ElectronTool): void
  onAuto(on: boolean): void
  onStyle(style: 'dots' | 'bar'): void
  /** What to say when the file cannot keep what is drawn, with a way to keep it. */
  notKept: { format: string; copyAs: string; onCopy(): void } | null
  /** What to say when saving would lose what ChemDraw drew, until a way on is picked. */
  held: { text: string; copyAs: string; onCopy(): void; onKeep(): void } | null
}) {
  const { settings } = props
  const hint = settings.tool !== null ? t(TITLES[settings.tool]) : null
  return (
    <div className="electron-toolbar-wrap">
      {props.held && (
        <div className="electron-note electron-held" role="alert">
          {props.held.text}{' '}
          <span className="electron-held-choices">
            <button type="button" className="link-button" onClick={props.held.onCopy}>
              {t('electrons.chemDrawCopy', { format: props.held.copyAs })}
            </button>
            <button type="button" className="link-button" onClick={props.held.onKeep}>
              {t('electrons.chemDrawHere')}
            </button>
          </span>
        </div>
      )}
      {props.notKept && !props.held && (
        <div className="electron-note" role="status">
          {t('electrons.notKept', { format: props.notKept.format })}{' '}
          <button type="button" className="link-button" onClick={props.notKept.onCopy}>
            {t('electrons.saveCopy', { format: props.notKept.copyAs })}
          </button>
        </div>
      )}
      {hint && <div className="electron-hint">{hint}</div>}
      <div className="electron-toolbar" role="toolbar" aria-label={t('electrons.toolbar')}>
        <button
          type="button"
          className="electron-auto"
          aria-pressed={settings.autoLonePairs}
          title={t('electrons.autoTitle')}
          onClick={() => props.onAuto(!settings.autoLonePairs)}
        >
          <span className="electron-check" aria-hidden="true">
            {settings.autoLonePairs ? '✓' : ''}
          </span>
          {t('electrons.auto')}
        </button>
        <button
          type="button"
          className="electron-tool"
          data-style={settings.style}
          title={t(settings.style === 'dots' ? 'electrons.dots' : 'electrons.bar')}
          aria-label={t(settings.style === 'dots' ? 'electrons.dots' : 'electrons.bar')}
          onClick={() => props.onStyle(settings.style === 'dots' ? 'bar' : 'dots')}
        >
          <Glyph>
            {settings.style === 'dots' ? (
              <>
                <circle cx="12" cy="8" r="2" fill="currentColor" />
                <circle cx="12" cy="16" r="2" fill="currentColor" />
              </>
            ) : (
              <path d="M12 6v12" {...STROKE} strokeWidth={2.4} />
            )}
          </Glyph>
        </button>
        <span className="electron-separator" />
        {TOOLS.map((tool) => (
          <button
            key={tool}
            type="button"
            className="electron-tool"
            data-tool={tool}
            aria-pressed={settings.tool === tool}
            title={t(TITLES[tool])}
            aria-label={t(TITLES[tool])}
            onClick={() => props.onTool(settings.tool === tool ? null : tool)}
          >
            {ICONS[tool]}
          </button>
        ))}
      </div>
    </div>
  )
}
