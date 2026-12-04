import { useCallback, useEffect, useState } from 'react'
import type { DirEntry } from '../../../shared/api'
import { describeError } from '../errors'
import { t } from '../i18n'

interface FileTreeProps {
  /** Changes whenever a different folder is opened. */
  root: string
  activePath: string | null
  onOpenFile(path: string): void
}

type Listing = { entries: DirEntry[] } | { error: string }

export function FileTree({ root, activePath, onOpenFile }: FileTreeProps) {
  // Folder listings by folder path. '' is the workspace root.
  const [listings, setListings] = useState<Record<string, Listing>>({})
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const load = useCallback(async (dir: string): Promise<void> => {
    let listing: Listing
    try {
      listing = { entries: await window.stemma.fs.list(dir) }
    } catch (error) {
      listing = { error: describeError(error) }
    }
    setListings((current) => ({ ...current, [dir]: listing }))
  }, [])

  useEffect(() => {
    setListings({})
    setExpanded(new Set())
    void load('')
  }, [root, load])

  const toggle = (dir: string): void => {
    const next = new Set(expanded)
    if (next.has(dir)) {
      next.delete(dir)
    } else {
      next.add(dir)
      void load(dir)
    }
    setExpanded(next)
  }

  const refresh = (): void => {
    void load('')
    for (const dir of expanded) void load(dir)
  }

  const renderDir = (dir: string, depth: number) => {
    // An own-property check, so that a folder named like a built-in object
    // property (for example "constructor") is not mistaken for a listing.
    if (!Object.hasOwn(listings, dir)) return null
    const listing = listings[dir]
    if ('error' in listing) {
      return (
        <li className="tree-note" style={{ paddingLeft: indent(depth) }}>
          {listing.error}
        </li>
      )
    }
    if (listing.entries.length === 0 && depth === 0) {
      return <li className="tree-note">{t('tree.empty')}</li>
    }
    return listing.entries.map((entry) => {
      const open = entry.kind === 'dir' && expanded.has(entry.path)
      return (
        <li key={entry.path} role="none">
          <button
            type="button"
            role="treeitem"
            className="tree-row"
            aria-expanded={entry.kind === 'dir' ? open : undefined}
            aria-selected={entry.path === activePath}
            data-kind={entry.kind}
            style={{ paddingLeft: indent(depth) }}
            title={entry.name}
            onClick={() => (entry.kind === 'dir' ? toggle(entry.path) : onOpenFile(entry.path))}
          >
            <Chevron visible={entry.kind === 'dir'} open={open} />
            <span className="tree-name">{entry.name}</span>
          </button>
          {open && <ul role="group">{renderDir(entry.path, depth + 1)}</ul>}
        </li>
      )
    })
  }

  return (
    <nav className="file-tree" aria-label={t('tree.title')}>
      <div className="file-tree-header">
        <span>{t('tree.title')}</span>
        <button type="button" className="icon-button" title={t('tree.refresh')} aria-label={t('tree.refresh')} onClick={refresh}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path
              d="M13 8a5 5 0 1 1-1.5-3.6M13 3v2.5h-2.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      <ul role="tree" className="tree-root">
        {renderDir('', 0)}
      </ul>
    </nav>
  )
}

function indent(depth: number): number {
  return 10 + depth * 14
}

function Chevron({ visible, open }: { visible: boolean; open: boolean }) {
  return (
    <svg
      className="tree-chevron"
      viewBox="0 0 16 16"
      width="12"
      height="12"
      aria-hidden="true"
      style={{ visibility: visible ? 'visible' : 'hidden', transform: open ? 'rotate(90deg)' : undefined }}
    >
      <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
