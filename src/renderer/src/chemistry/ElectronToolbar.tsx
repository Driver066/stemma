import type { ReactNode } from 'react'
import { t } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'
import type { ElectronSettings, ElectronTool } from './electronLayer'

/**
 * The tools of the electron layer, on a strip below the structure editor:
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
  'orbital-s': (
    <Glyph>
      <circle cx="12" cy="12" r="7" {...STROKE} fill="currentColor" fillOpacity={0.15} />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    </Glyph>
  ),
  'orbital-p': (
    <Glyph>
      <path d="M12 12C9 9 8.5 3 12 2.5 15.5 3 15 9 12 12Z" {...STROKE} fill="currentColor" fillOpacity={0.35} />
      <path d="M12 12C9 15 8.5 21 12 21.5 15.5 21 15 15 12 12Z" {...STROKE} />
    </Glyph>
  ),
  'orbital-sp3': (
    <Glyph>
      <path d="M8 14C11 9 17 5 20 7 22 10 18 14 8 14Z" {...STROKE} fill="currentColor" fillOpacity={0.35} />
      <path d="M8 14C6.5 15.5 3.5 16.5 3.5 15 3.5 13.5 6.5 13.5 8 14Z" {...STROKE} />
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
  'orbital-s': 'electrons.orbitalS',
  'orbital-p': 'electrons.orbitalP',
  'orbital-sp3': 'electrons.orbitalSp3',
  'arrow-2': 'electrons.arrow2',
  'arrow-1': 'electrons.arrow1',
  erase: 'electrons.erase'
}

// Keep the full instructions on each button. The two-line hint shares a row with the tools.
const HINTS: typeof TITLES = {
  ...TITLES,
  pair: 'electrons.hintPair',
  electron: 'electrons.hintAtom',
  plus: 'electrons.hintAtom',
  minus: 'electrons.hintAtom',
  'orbital-s': 'electrons.hintOrbit',
  'orbital-p': 'electrons.hintOrbit',
  'orbital-sp3': 'electrons.hintOrbit',
  'arrow-2': 'electrons.hintArrow',
  'arrow-1': 'electrons.hintFishhook',
  erase: 'electrons.hintErase'
}

const TOOLS: (Exclude<ElectronTool, null> | null)[] = [
  'pair',
  'electron',
  'plus',
  'minus',
  'partial-plus',
  'partial-minus',
  null,
  'orbital-s',
  'orbital-p',
  'orbital-sp3',
  null,
  'arrow-2',
  'arrow-1',
  'erase'
]

export function ElectronToolbar(props: {
  settings: ElectronSettings | null
  onTool(tool: ElectronTool): void
  onAuto(on: boolean): void
  onStyle(style: 'dots' | 'bar'): void
  /** What to say when the file cannot keep what is drawn, with a way to keep it. */
  notKept: { format: string; copyAs: string; onCopy(): void } | null
  /** What to say when saving would lose what ChemDraw drew, until a way on is picked. */
  held: { text: string; copyAs: string; onCopy(): void; onKeep(): void } | null
}) {
  // Reserve the strip before Ketcher positions the molecule. Its electron layer
  // loads separately and must not resize a drawing that is already visible.
  const settings: ElectronSettings = props.settings ?? { tool: null, autoLonePairs: false, style: 'dots' }
  const hint = settings.tool !== null ? t(HINTS[settings.tool]) : t('electrons.toolbar')
  return (
    <div className="electron-toolbar-wrap" style={props.settings ? undefined : { visibility: 'hidden' }}>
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
      <div className="electron-toolbar" role="toolbar" aria-label={t('electrons.toolbar')}>
        <div className="electron-hint" aria-live="polite" title={settings.tool ? t(TITLES[settings.tool]) : undefined}>
          {hint}
        </div>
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
        {TOOLS.map((tool, i) =>
          tool === null ? (
            <span key={`separator-${i}`} className="electron-separator" />
          ) : (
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
          )
        )}
      </div>
    </div>
  )
}
