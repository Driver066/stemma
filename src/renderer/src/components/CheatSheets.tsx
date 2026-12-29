import katex from '../katex'
import 'katex/dist/katex.min.css'
import { useMemo, useState } from 'react'
import { settingMatches } from '../../../shared/settingsSearch'
import { keysOf, shortcutAliases, SHORTCUT_GROUPS, SHORTCUTS, showKeys, TITLE_MENU_KEY } from '../../../shared/shortcuts'
import type { MessageKey } from '../../../shared/i18n'
import type { Key } from '../../../shared/shortcuts'
import { cheatSheet } from '../editor/snippets/cheatSheet'
import type { CheatSheetEntry } from '../editor/snippets/cheatSheet'
import { useActiveSnippets } from '../editor/snippets/active'
import { t, useLocale } from '../i18n'

const platform = window.stemma.platform

/** A key combination as the platform writes it: ⇧⌘↩ on a Mac, Ctrl+Shift+Enter elsewhere. */
export function formatKeys(keys: readonly Key[]): string {
  // A click and a drag are named in the interface language.
  return showKeys(keys, platform, t('tex.click'), t('shortcuts.drag'))
}

interface ShortcutRow {
  id: string
  group: string
  name: string
  keys: string[]
}

/** Share the displayed keys and labels between the reference and settings search. */
export function shortcutRows(terms: readonly string[] = []): ShortcutRow[] {
  const rows: ShortcutRow[] = []
  const add = (row: ShortcutRow, aliases: string[] = []): void => {
    if (settingMatches(terms, row.name, [...row.keys, ...aliases, t('settings.shortcuts')])) rows.push(row)
  }
  if (platform !== 'darwin') {
    add({ id: 'title-menu', group: 'files', name: t('titleBar.menu'), keys: [TITLE_MENU_KEY] })
  }
  for (const item of SHORTCUTS) {
    const keys = keysOf(item, platform)
    const aliases = terms.length ? keys.flatMap((chord) => shortcutAliases(chord, platform)) : []
    add({ id: item.id, group: item.group, name: t(item.label), keys: keys.map(formatKeys) }, aliases)
  }
  return rows
}

export function ShortcutList({ rows }: { rows?: ShortcutRow[] }) {
  useLocale()
  const entries = rows ?? shortcutRows()
  return (
    <div className="cheat-sheet">
      {SHORTCUT_GROUPS.map(({ group, label }) => {
        const matches = entries.filter((item) => item.group === group)
        if (!matches.length) return null
        return (
          <div key={group} className="cheat-group">
            <h3>{t(label)}</h3>
            <dl>
              {matches.map((item) => (
                <div key={item.id} className="cheat-row">
                  <dt>{item.name}</dt>
                  <dd>
                    {item.keys.map((keys, index) => (
                      <span key={index}>
                        {index > 0 && <span className="cheat-or">{t('shortcuts.or')}</span>}
                        <kbd>{keys}</kbd>
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )
      })}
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
