import katex from '../katex'
import 'katex/dist/katex.min.css'
import { useMemo, useState } from 'react'
import type { MessageKey } from '../../../shared/i18n'
import { cheatSheet } from '../editor/snippets/cheatSheet'
import type { CheatSheetEntry } from '../editor/snippets/cheatSheet'
import { useActiveSnippets } from '../editor/snippets/active'
import { t, useLocale } from '../i18n'

const isMac = window.stemma.platform === 'darwin'

/** Keys as written in the lists below: `Mod` is Cmd on a Mac and Ctrl elsewhere; `Ctrl` is Control everywhere. */
type Key = 'Mod' | 'Ctrl' | 'Shift' | 'Alt' | 'Enter' | 'Tab' | string

const MAC_SYMBOLS: Record<string, string> = {
  Mod: '⌘',
  Ctrl: '⌃',
  Shift: '⇧',
  Alt: '⌥',
  Enter: '↩',
  Tab: '⇥'
}

/** A key combination as the platform writes it: ⇧⌘↩ on a Mac, Ctrl+Shift+Enter elsewhere. */
export function formatKeys(given: Key[]): string {
  // A click is named in the interface language.
  const keys = given.map((key) => (key === 'Click' ? t('tex.click') : key))
  if (isMac) {
    // A Mac lists modifiers in the order Control, Option, Shift, Command.
    const order = ['Ctrl', 'Alt', 'Shift', 'Mod']
    const modifiers = keys.filter((key) => order.includes(key)).sort((a, b) => order.indexOf(a) - order.indexOf(b))
    const rest = keys.filter((key) => !order.includes(key))
    return [...modifiers, ...rest].map((key) => MAC_SYMBOLS[key] ?? key).join('')
  }
  // Elsewhere the order is Ctrl, Alt, Shift.
  const order = ['Mod', 'Ctrl', 'Alt', 'Shift']
  const rank = (key: Key): number => (order.includes(key) ? order.indexOf(key) : order.length)
  return [...keys]
    .sort((a, b) => rank(a) - rank(b))
    .map((key) => (key === 'Mod' ? 'Ctrl' : key))
    .join('+')
}

interface Shortcut {
  label: MessageKey
  keys: Key[][]
}

const SHORTCUTS: { group: MessageKey; items: Shortcut[] }[] = [
  {
    group: 'menu.file',
    items: [
      { label: 'menu.newFile', keys: [['Mod', 'N']] },
      { label: 'menu.openFolder', keys: [['Mod', 'O']] },
      { label: 'menu.goToFile', keys: [['Mod', 'P']] },
      { label: 'menu.save', keys: [['Mod', 'S']] },
      { label: 'menu.settings', keys: [['Mod', ',']] },
      { label: 'menu.toggleSidebar', keys: [['Mod', 'B']] },
      { label: 'menu.formulas', keys: [['Shift', 'Mod', 'M']] },
      { label: 'menu.evaluateMath', keys: [['Shift', 'Mod', 'E']] },
      { label: 'menu.symbolic.simplify', keys: [['Alt', 'Mod', 'E']] },
      { label: 'menu.plotMath', keys: [['Alt', 'Mod', 'P']] }
    ]
  },
  {
    group: 'menu.edit',
    items: [
      { label: 'shortcuts.find', keys: [['Mod', 'F']] },
      { label: 'menu.undo', keys: [['Mod', 'Z']] },
      { label: 'menu.redo', keys: [['Shift', 'Mod', 'Z']] },
      { label: 'menu.selectAll', keys: [['Mod', 'A']] },
      { label: 'shortcuts.foldCode', keys: [isMac ? ['Alt', 'Mod', '['] : ['Shift', 'Mod', '[']] }
    ]
  },
  {
    group: 'menu.run',
    items: [
      { label: 'menu.runCode', keys: [['Mod', 'Enter'], ['F5']] },
      { label: 'menu.checkCode', keys: [['Shift', 'Mod', 'Enter'], ['F6']] },
      { label: 'menu.stopRun', keys: [['Shift', 'F5']] },
      { label: 'menu.toggleOutput', keys: [['Mod', 'J']] }
    ]
  },
  {
    group: 'tex.title',
    items: [
      { label: 'tex.build', keys: [['Mod', 'Enter']] },
      { label: 'tex.showInPdf', keys: [['Alt', 'Mod', 'J']] },
      { label: 'tex.showSource', keys: [['Mod', 'Click']] }
    ]
  },
  {
    group: 'menu.terminal',
    items: [
      { label: 'menu.toggleTerminal', keys: [['Ctrl', '`']] },
      { label: 'menu.newTerminal', keys: [['Ctrl', 'Shift', '`']] }
    ]
  },
  {
    group: 'settings.browser',
    items: [
      { label: 'menu.newBrowserTab', keys: [['Mod', 'T']] },
      { label: 'browser.address', keys: [['Mod', 'L']] },
      { label: 'browser.find', keys: [['Mod', 'F']] },
      { label: 'browser.reload', keys: [['Mod', 'R']] },
      { label: 'browser.back', keys: [['Mod', '['], ...(isMac ? [] : [['Alt', 'Left'] as Key[]])] },
      { label: 'browser.forward', keys: [['Mod', ']'], ...(isMac ? [] : [['Alt', 'Right'] as Key[]])] }
    ]
  },
  {
    group: 'shortcuts.math',
    items: [
      { label: 'shortcuts.nextStop', keys: [['Tab']] },
      { label: 'shortcuts.previousStop', keys: [['Shift', 'Tab']] },
      { label: 'shortcuts.nextCell', keys: [['Tab']] },
      { label: 'shortcuts.nextRow', keys: [['Enter']] },
      { label: 'shortcuts.leaveEnvironment', keys: [['Shift', 'Enter']] },
      { label: 'shortcuts.wrap', keys: [['U'], ['O'], ['B'], ['C'], ['S']] }
    ]
  }
]

export function ShortcutList() {
  useLocale()
  return (
    <div className="cheat-sheet">
      {SHORTCUTS.map(({ group, items }) => (
        <div key={group} className="cheat-group">
          <h3>{t(group)}</h3>
          <dl>
            {items.map((item) => (
              <div key={item.label} className="cheat-row">
                <dt>{t(item.label)}</dt>
                <dd>
                  {item.keys.map((keys, index) => (
                    <span key={index}>
                      {index > 0 && <span className="cheat-or">{t('shortcuts.or')}</span>}
                      <kbd>{formatKeys(keys)}</kbd>
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  )
}

function typeset(tex: string): string {
  try {
    // What does not typeset by itself, such as \begin{□}, shows only as source.
    return katex.renderToString(tex, { throwOnError: true, strict: 'ignore', trust: false })
  } catch {
    return ''
  }
}

function Entry({ entry, mine }: { entry: CheatSheetEntry; mine: boolean }) {
  useLocale()
  const html = useMemo(() => (entry.math ? typeset(entry.result) : ''), [entry])
  return (
    <tr>
      <td>
        <kbd>{entry.trigger}</kbd>
        {!entry.auto && !entry.visual && <span className="cheat-badge">Tab</span>}
        {entry.visual && <span className="cheat-badge">{t('snippets.visual')}</span>}
        {mine && <span className="cheat-badge cheat-badge-mine">{t('snippets.mine')}</span>}
      </td>
      <td>
        <div className="cheat-result">
          {html ? <span className="cheat-math" dangerouslySetInnerHTML={{ __html: html }} /> : null}
          <code>{entry.result}</code>
        </div>
      </td>
      <td className="cheat-places">
        {entry.places.map((place) => t(`snippets.place.${place}` as MessageKey)).join(t('snippets.separator'))}
      </td>
    </tr>
  )
}

export function SnippetList() {
  useLocale()
  const active = useActiveSnippets()
  const entries = useMemo(
    () => [
      ...cheatSheet(active.user).map((entry) => ({ ...entry, mine: true })),
      ...cheatSheet(active.builtIn).map((entry) => ({ ...entry, mine: false }))
    ],
    [active]
  )
  const [filter, setFilter] = useState('')
  const query = filter.trim().toLowerCase()
  const shown = query
    ? entries.filter(
        (entry) =>
          entry.trigger.toLowerCase().includes(query) || entry.result.toLowerCase().includes(query)
      )
    : entries
  return (
    <div className="cheat-sheet">
      <div className="cheat-tools">
        <input
          type="search"
          className="settings-text"
          value={filter}
          placeholder={t('snippets.filter')}
          aria-label={t('snippets.filter')}
          spellCheck={false}
          onChange={(event) => setFilter(event.target.value)}
        />
        <span className="cheat-count">{t('snippets.count', { count: String(shown.length) })}</span>
      </div>
      <div className="cheat-table-wrap">
        <table className="cheat-table">
          <colgroup>
            <col className="cheat-col-trigger" />
            <col />
            <col className="cheat-col-places" />
          </colgroup>
          <thead>
            <tr>
              <th>{t('snippets.trigger')}</th>
              <th>{t('snippets.result')}</th>
              <th>{t('snippets.where')}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((entry) => (
              <Entry key={`${entry.mine}/${entry.trigger}/${entry.auto}`} entry={entry} mine={entry.mine} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
