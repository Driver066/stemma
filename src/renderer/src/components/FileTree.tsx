import { observeSidebar } from '../illustrations/illustrationMotion'
import { fileActions } from '../fileActions'
import { fileCommands } from '../pageCommands'
import { ChevronRight, FilePlus, FolderOpen, FolderPlus, RotateCw } from 'lucide-react'
import { isToolFile } from '../pdfTools/images'
import { openSavedPages } from '../pdfTools/open'
import type { LucideIcon } from 'lucide-react'
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { DragEvent, KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react'
import type { ContextMenuItem, DirEntry, EntryKind } from '../../../shared/api'
import { attachFilePreview } from '../editor/linkPreview'
import { WORKSPACE_PATH_TYPE } from '../editor/attachments'
import {
  isSameOrInside,
  isValidName,
  joinPath,
  parentDir,
  pathAfterMove,
  splitExtension
} from '../../../shared/paths'
import { describeError } from '../errors'
import { carriesFiles, importDropped } from '../fileImport'
import { copyPaths, createPath, diskChanges, movePaths, moves, renamePath, trashPaths } from '../fileOps'
import { PanelEmpty, PanelHeader } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import { getSettings } from '../settings'
import { FileIcon } from './FileIcon'

export interface FileTreeHandle {
  /** Starts creating a file next to the selected entry. */
  newFile(): void
  /**
   * Opens the folders down to a file or folder, selects it and scrolls it
   * into view. A folder is opened too, to show what is inside. With
   * `rename`, its name field opens.
   */
  reveal(path: string, kind: EntryKind, rename?: boolean): void
}

interface FileTreeProps {
  /** Changes whenever a different folder is opened. */
  root: string
  activePath: string | null
  /**
   * Opens a file: with 'here' in place of the file in the tab in front, as
   * a plain click does; with 'tab' in a tab of its own, as Cmd-click (Ctrl
   * on Windows and Linux), a click of the middle button or the menu's
   * "Open in New Tab" do.
   */
  onOpenFile(path: string, openIn: 'here' | 'tab'): void
}

const isMac = /Mac/.test(navigator.platform)

type Listing = { entries: DirEntry[] } | { error: string }

// Saving a child usually changes only its contents. The same ordered
// listing can keep its rows, focus and preview untouched.
function sameEntries(a: Listing, b: Listing): boolean {
  if (!('entries' in a) || !('entries' in b) || a.entries.length !== b.entries.length) return false
  return a.entries.every((entry, i) => {
    const other = b.entries[i]
    return entry.path === other.path && entry.name === other.name && entry.kind === other.kind
  })
}

type TreeEntry = Pick<DirEntry, 'path' | 'kind'>
type Selection = { anchor: string; end: TreeEntry; paths: Set<string> }

function single(entry: TreeEntry): Selection {
  return { anchor: entry.path, end: entry, paths: new Set([entry.path]) }
}

/** A selected folder already takes all its contents along on a move or deletion. */
function topLevel(entries: DirEntry[]): string[] {
  const paths = new Set(entries.map((entry) => entry.path))
  return [...paths].filter((path) => {
    for (let dir = parentDir(path); dir; dir = parentDir(dir)) {
      if (paths.has(dir)) return false
    }
    return true
  })
}

/** The name that is being typed in the tree, for a new entry or a rename. */
type Editing =
  | { mode: 'create'; dir: string; kind: EntryKind; extension?: string }
  | { mode: 'rename'; path: string; kind: EntryKind }

/** New files without an extension become notes. */
const DEFAULT_EXTENSION = '.md'

export const FileTree = forwardRef<FileTreeHandle, FileTreeProps>(function FileTree(
  { root, activePath, onOpenFile },
  ref
) {
  useLocale()
  // Folder listings by folder path. '' is the workspace root.
  const [listings, setListings] = useState<Record<string, Listing>>({})
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [selected, setSelected] = useState<Selection | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [dropDir, setDropDir] = useState<string | null>(null)
  // The entry to scroll to and focus once its row is drawn.
  const [revealing, setRevealing] = useState<string | null>(null)
  const treeElement = useRef<HTMLElement>(null)

  const expandedRef = useRef(expanded)
  expandedRef.current = expanded
  const dragged = useRef<string[] | null>(null)
  // The newest request per folder, so that a slow answer cannot replace a newer one.
  const requests = useRef(new Map<string, number>())

  const load = useCallback(async (dir: string): Promise<void> => {
    const request = (requests.current.get(dir) ?? 0) + 1
    requests.current.set(dir, request)
    let listing: Listing
    try {
      listing = { entries: await window.stemma.fs.list(dir) }
    } catch (error) {
      listing = { error: describeError(error) }
    }
    if (requests.current.get(dir) !== request) return
    setListings((current) => {
      const before = Object.hasOwn(current, dir) ? current[dir] : null
      if (before && sameEntries(before, listing)) return current
      return { ...current, [dir]: listing }
    })
  }, [])

  const isLoaded = (dir: string): boolean => dir === '' || expandedRef.current.has(dir)

  useEffect(() => {
    setListings({})
    setExpanded(new Set())
    setSelected(null)
    setEditing(null)
    void load('')
  }, [root, load])

  // The tab that is in front is also the selected entry.
  useEffect(() => {
    if (activePath === null) return
    // A plain click can finish opening its file after the next Shift-click.
    setSelected((current) => current?.anchor === activePath ? current : single({ path: activePath, kind: 'file' }))
  }, [activePath])

  // Keep the tree in step with the disk, whoever changes it.
  useEffect(
    () =>
      diskChanges.subscribe((paths) => {
        const dirs = new Set<string>()
        if (paths.includes('')) {
          dirs.add('')
          for (const dir of expandedRef.current) dirs.add(dir)
        } else {
          for (const path of paths) {
            dirs.add(parentDir(path))
            dirs.add(path)
          }
        }
        for (const dir of dirs) {
          if (isLoaded(dir)) void load(dir)
        }
      }),
    [load]
  )

  // A folder that was renamed or moved stays open, and what was moved is selected.
  useEffect(
    () =>
      moves.subscribe(({ from, to }) => {
        const next = new Set<string>()
        for (const dir of expandedRef.current) next.add(pathAfterMove(dir, from, to) ?? dir)
        const destination = parentDir(to)
        if (destination !== '') next.add(destination)
        expandedRef.current = next
        setExpanded(next)
        const moved = (path: string): string => pathAfterMove(path, from, to) ?? path
        setSelected((current) => current && {
          anchor: moved(current.anchor),
          end: { path: moved(current.end.path), kind: current.end.kind },
          paths: new Set([...current.paths].map(moved))
        })
        for (const dir of next) void load(dir)
      }),
    [load]
  )

  const expand = (dir: string): void => {
    if (dir === '' || expandedRef.current.has(dir)) return
    const next = new Set(expandedRef.current).add(dir)
    expandedRef.current = next
    setExpanded(next)
    void load(dir)
  }

  const toggle = (dir: string): void => {
    if (!expanded.has(dir)) {
      expand(dir)
      return
    }
    const next = new Set(expanded)
    next.delete(dir)
    setExpanded(next)
  }

  const refresh = (): void => {
    void load('')
    for (const dir of expanded) void load(dir)
  }

  /** The folder a new entry goes into: the selected folder, or the selected file's folder. */
  const targetDir = (): string => {
    if (!selected) return ''
    const { path, kind } = selected.end
    return kind === 'dir' ? path : parentDir(path)
  }

  /** Asks for the name of a new entry; a file typed without an extension gets `extension`. */
  const startCreate = (dir: string, kind: EntryKind, extension = DEFAULT_EXTENSION): void => {
    expand(dir)
    setEditing({ mode: 'create', dir, kind, extension })
  }

  const reveal = (path: string, kind: EntryKind, rename = false): void => {
    const dirs: string[] = []
    for (let dir = parentDir(path); dir !== ''; dir = parentDir(dir)) dirs.unshift(dir)
    if (kind === 'dir' && !rename) dirs.push(path)
    for (const dir of dirs) expand(dir)
    setSelected(single({ path, kind }))
    setRevealing(path)
    if (rename) setEditing({ mode: 'rename', path, kind })
  }

  useImperativeHandle(ref, () => ({
    newFile: () => startCreate(targetDir(), 'file'),
    reveal
  }))

  // The row shows up once the folders above it are read.
  useEffect(() => {
    if (revealing === null) return
    const row = treeElement.current?.querySelector<HTMLElement>(`.tree-row[data-path="${CSS.escape(revealing)}"]`)
    if (!row) return
    setRevealing(null)
    row.scrollIntoView({ block: 'nearest' })
    // The name field, when it opens, takes the keyboard itself.
    if (editing?.mode !== 'rename' || editing.path !== revealing) row.focus({ preventScroll: true })
  }, [revealing, listings, expanded, editing])

  /** Finishes typing a name. Resolves to an error message, or null when done. */
  const commitName = async (value: string): Promise<string | null> => {
    if (!editing) return null
    let name = value.trim()
    if (name === '') {
      setEditing(null)
      return null
    }
    if (editing.mode === 'create') {
      if (editing.kind === 'file' && splitExtension(name).extension === '') {
        name += editing.extension ?? DEFAULT_EXTENSION
      }
      if (!isValidName(name)) return t('error.invalid-name')
      const path = joinPath(editing.dir, name)
      const error = await createPath(path, editing.kind)
      if (error !== null) return error
      setEditing(null)
      setSelected(single({ path, kind: editing.kind }))
      if (editing.kind === 'file') onOpenFile(path, 'tab')
      return null
    }
    const error = await renamePath(editing.path, name)
    if (error !== null) return error
    setEditing(null)
    return null
  }

  // Filled by renderDir in display order, excluding collapsed children and name fields.
  const visible: DirEntry[] = []
  const selectRange = (end: DirEntry, fallback = end): void => {
    // Keyboard selection can start on a focused row before any click.
    const anchor = visible.find((entry) => entry.path === selected?.anchor) ?? fallback
    const start = visible.indexOf(anchor)
    const last = visible.indexOf(end)
    const range = visible.slice(Math.min(start, last), Math.max(start, last) + 1)
    setSelected({ anchor: anchor.path, end, paths: new Set(range.map((entry) => entry.path)) })
  }

  const targets = (entry: DirEntry): DirEntry[] =>
    selected?.paths.has(entry.path) ? visible.filter((row) => selected.paths.has(row.path)) : [entry]

  const showMenu = async (entry: DirEntry | null): Promise<void> => {
    const entries = entry ? targets(entry) : []
    const multiple = entries.length > 1
    const paths = entries.map((row) => row.path)
    const dir = entry === null ? '' : entry.kind === 'dir' ? entry.path : parentDir(entry.path)
    const file = entry?.kind === 'file' && !multiple ? fileActions(entry.path, false) : null
    const items: ContextMenuItem[] = [
      { id: 'new-file', label: t('tree.newFile') },
      { id: 'new-drawing', label: t('tree.newDrawing') },
      { id: 'new-folder', label: t('tree.newFolder') }
    ]
    if (entry) {
      items.push({ type: 'separator' })
      if (entries.every((row) => row.kind === 'file')) {
        items.push({ id: 'open-tab', label: t(multiple ? 'tree.openInNewTabs' : 'tree.openInNewTab') })
        if (paths.every(isToolFile)) items.push({ id: 'pdf-tools', label: t('tree.openInPdfTools') })
        items.push({ type: 'separator' })
      }
      if (file) items.push(...file.items, { type: 'separator' })
      if (!multiple && entry.kind === 'dir') items.push(
        { id: 'search-folder', label: t('ctx.searchFolder') },
        { id: 'terminal-folder', label: t('ctx.terminalFolder') },
        { type: 'separator' }
      )
      if (!multiple) items.push({ id: 'rename', label: t('tree.rename') })
      items.push({ id: 'trash', label: t('tree.trash') }, { type: 'separator' })
      if (!multiple) {
        items.push({
          id: 'reveal',
          label: t(window.stemma.platform === 'darwin' ? 'tree.revealMac' : 'tree.reveal')
        })
      }
      items.push(
        { id: 'copy-path', label: t(multiple ? 'tree.copyPaths' : 'tree.copyPath') },
        { id: 'copy-relative-path', label: t(multiple ? 'tree.copyRelativePaths' : 'tree.copyRelativePath') }
      )
    }
    const choice = await window.stemma.showContextMenu(items)
    await file?.choose(choice)
    if (choice === 'search-folder') fileCommands.publish({ command: 'search-contents', path: dir })
    else if (choice === 'terminal-folder') fileCommands.publish({ command: 'new-terminal', path: dir })
    else if (choice === 'new-file') startCreate(dir, 'file')
    else if (choice === 'new-drawing') startCreate(dir, 'file', '.excalidraw')
    else if (choice === 'new-folder') startCreate(dir, 'dir')
    else if (!entry) return
    else if (choice === 'open-tab') {
      for (const path of paths) onOpenFile(path, 'tab')
    } else if (choice === 'pdf-tools') void openSavedPages(paths)
    else if (choice === 'rename') setEditing({ mode: 'rename', path: entry.path, kind: entry.kind })
    else if (choice === 'trash') void trashPaths(topLevel(entries))
    else if (choice === 'reveal') void window.stemma.fs.reveal(entry.path)
    else if (choice === 'copy-path') copyPaths(paths, true)
    else if (choice === 'copy-relative-path') copyPaths(paths, false)
  }

  const activate = (entry: DirEntry, openIn: 'here' | 'tab' = 'here'): void => {
    setSelected(single(entry))
    if (entry.kind === 'dir') toggle(entry.path)
    else onOpenFile(entry.path, openIn)
  }

  const onRowKeyDown = (event: KeyboardEvent<HTMLElement>, entry: DirEntry): void => {
    if (event.target !== event.currentTarget) return // typing in the name field
    const moveFocus = (step: number): void => {
      const index = visible.indexOf(entry) + step
      const next = visible[index]
      if (!next) return
      if (event.shiftKey) selectRange(next, entry)
      treeElement.current?.querySelectorAll<HTMLElement>('.tree-row[data-path]')[index]?.focus()
    }
    switch (event.key) {
      case 'Enter':
      case ' ':
        activate(entry, (isMac ? event.metaKey : event.ctrlKey) ? 'tab' : 'here')
        break
      case 'ArrowDown':
        moveFocus(1)
        break
      case 'ArrowUp':
        moveFocus(-1)
        break
      case 'ArrowRight':
        if (entry.kind === 'dir') expand(entry.path)
        break
      case 'ArrowLeft':
        if (entry.kind === 'dir' && expanded.has(entry.path)) toggle(entry.path)
        break
      case 'Escape':
        setSelected(single(entry))
        break
      case 'F2':
        setSelected(single(entry))
        setEditing({ mode: 'rename', path: entry.path, kind: entry.kind })
        break
      case 'Delete':
      case 'Backspace':
        if (event.key === 'Backspace' && !event.metaKey) return
        void trashPaths(topLevel(targets(entry)))
        break
      default:
        return
    }
    event.preventDefault()
  }

  // ---- Dragging entries into folders ----

  const canDropInto = (dir: string): boolean => {
    const from = dragged.current
    return (
      from !== null &&
      from.some((path) => parentDir(path) !== dir) &&
      !from.some((path) => isSameOrInside(dir, path))
    )
  }

  const onDragOver = (event: DragEvent, dir: string): void => {
    if (dragged.current === null) {
      // Files from Finder or another file manager are copied in.
      if (!carriesFiles(event.dataTransfer)) return
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = 'copy'
      setDropDir(dir)
      return
    }
    event.stopPropagation()
    if (!canDropInto(dir)) {
      setDropDir(null)
      return
    }
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setDropDir(dir)
  }

  const onDrop = (event: DragEvent, dir: string): void => {
    const from = dragged.current
    if (from === null) {
      if (!carriesFiles(event.dataTransfer)) return
      event.preventDefault()
      event.stopPropagation()
      setDropDir(null)
      void importDropped(event.dataTransfer, dir).then((written) => {
        if (written.length > 0) expand(dir)
      })
      return
    }
    event.preventDefault()
    event.stopPropagation()
    setDropDir(null)
    if (!canDropInto(dir)) return
    void movePaths(from, dir)
  }

  // Rows whose appearance hasn't changed still act on the latest committed
  // selection and display order. Updating this ref never resets a row's focus.
  const handlers: RowActions = {
    activate, selectRange, onRowKeyDown, onDragOver, onDrop,
    context(entry) {
      if (!selected?.paths.has(entry.path)) setSelected(single(entry))
      void showMenu(entry)
    },
    drag(entry) {
      dragged.current = topLevel(targets(entry))
    },
    endDrag() {
      dragged.current = null
      setDropDir(null)
    }
  }
  const actions = useRef(handlers)
  useLayoutEffect(() => {
    actions.current = handlers
  })

  const renderDir = (dir: string, depth: number) => {
    // An own-property check, so that a folder named like a built-in object
    // property (for example "constructor") is not mistaken for a listing.
    const listing = Object.hasOwn(listings, dir) ? listings[dir] : null
    const creating = editing?.mode === 'create' && editing.dir === dir ? editing : null
    const rows = []
    if (creating) {
      rows.push(
        <li key=":new" role="none">
          <div className="tree-row" data-kind={creating.kind} style={{ paddingLeft: indent(depth) }}>
            <RowIcon kind={creating.kind} name="" open={false} />
            <NameInput initial="" onCommit={commitName} onCancel={() => setEditing(null)} />
          </div>
        </li>
      )
    }
    if (listing === null) return rows
    if ('error' in listing) {
      rows.push(
        <li key=":error" className="tree-note" style={{ paddingLeft: indent(depth) }}>
          {listing.error}
        </li>
      )
      return rows
    }
    if (listing.entries.length === 0 && depth === 0 && !creating) {
      rows.push(
        <li key=":empty" role="presentation">
          <PanelEmpty icon={FolderOpen}>{t('tree.empty')}</PanelEmpty>
        </li>
      )
    }
    for (const entry of listing.entries) {
      visible.push(entry)
      const open = entry.kind === 'dir' && expanded.has(entry.path)
      const renaming = editing?.mode === 'rename' && editing.path === entry.path
      rows.push(
        <li key={entry.path} role="none">
          <TreeRow
            entry={entry}
            intoDir={entry.kind === 'dir' ? entry.path : dir}
            depth={depth}
            open={open}
            selected={selected?.paths.has(entry.path) ?? false}
            dropTarget={entry.kind === 'dir' && dropDir === entry.path}
            actions={actions}
          >
            {renaming ? <NameInput initial={entry.name} onCommit={commitName} onCancel={() => setEditing(null)} /> : null}
          </TreeRow>
          {open && <ul role="group">{renderDir(entry.path, depth + 1)}</ul>}
        </li>
      )
    }
    return rows
  }

  return (
    <nav
      ref={treeElement}
      className="file-tree"
      aria-label={t('tree.title')}
      data-drop-target={dropDir === ''}
      onContextMenu={(event) => {
        event.preventDefault()
        void showMenu(null)
      }}
      onDragOver={(event) => onDragOver(event, '')}
      onDrop={(event) => onDrop(event, '')}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropDir(null)
      }}
    >
      <PanelHeader className="file-tree-header" title={t('tree.title')} help={t('tree.help')}>
        <span className="file-tree-actions">
          <HeaderButton label={t('tree.newFile')} icon={FilePlus} onClick={() => startCreate(targetDir(), 'file')} />
          <HeaderButton label={t('tree.newFolder')} icon={FolderPlus} onClick={() => startCreate(targetDir(), 'dir')} />
          <HeaderButton label={t('tree.refresh')} icon={RotateCw} onClick={refresh} />
        </span>
      </PanelHeader>
      <ul role="tree" aria-multiselectable="true" className="tree-root">
        {renderDir('', 0)}
      </ul>
      <div ref={observeSidebar} className="sidebar-landscape" aria-hidden="true" />
    </nav>
  )
})

interface RowActions {
  activate(entry: DirEntry, openIn: 'here' | 'tab'): void
  selectRange(entry: DirEntry): void
  onRowKeyDown(event: KeyboardEvent<HTMLElement>, entry: DirEntry): void
  onDragOver(event: DragEvent, dir: string): void
  onDrop(event: DragEvent, dir: string): void
  context(entry: DirEntry): void
  drag(entry: DirEntry): void
  endDrag(): void
}

interface RowProps {
  entry: DirEntry
  intoDir: string
  depth: number
  open: boolean
  selected: boolean
  dropTarget: boolean
  actions: RefObject<RowActions>
  children: ReactNode
}

/** Keep every row in the accessible tree. A selection or drag changes
 * only the affected rows and leaves all the other icons and handlers alone. */
const TreeRow = memo(function TreeRow({ entry, intoDir, depth, open, selected, dropTarget, actions, children }: RowProps) {
  const renaming = children !== null
  return (
    <div
      role="treeitem"
      ref={entry.kind === 'file' && !renaming ? attachTreePreview : undefined}
      tabIndex={0}
      className="tree-row"
      aria-expanded={entry.kind === 'dir' ? open : undefined}
      aria-selected={selected}
      aria-label={entry.name}
      data-kind={entry.kind}
      data-path={entry.path}
      data-drop-target={dropTarget}
      style={{ paddingLeft: indent(depth) }}
      title={entry.name}
      draggable={!renaming}
      onClick={(event) => {
        if (renaming) return
        if (event.shiftKey) actions.current.selectRange(entry)
        else actions.current.activate(entry, (isMac ? event.metaKey : event.ctrlKey) ? 'tab' : 'here')
      }}
      onMouseDown={(event) => {
        // The middle button would start scrolling instead.
        if (event.button === 1) event.preventDefault()
      }}
      onAuxClick={(event) => {
        if (event.button === 1 && !renaming && entry.kind === 'file') actions.current.activate(entry, 'tab')
      }}
      onKeyDown={(event) => actions.current.onRowKeyDown(event, entry)}
      onContextMenu={(event: MouseEvent) => {
        event.preventDefault()
        event.stopPropagation()
        actions.current.context(entry)
      }}
      onDragStart={(event) => {
        actions.current.drag(entry)
        // Within the tree this moves entries. The workspace can open or link a file.
        event.dataTransfer.effectAllowed = 'copyMove'
        event.dataTransfer.setData('text/plain', entry.name)
        if (entry.kind === 'file') {
          event.dataTransfer.setData(WORKSPACE_PATH_TYPE, entry.path)
          event.currentTarget.toggleAttribute('data-drag-open', getSettings().openOnFileDrop)
        }
      }}
      onDragEnd={(event) => {
        event.currentTarget.removeAttribute('data-drag-open')
        actions.current.endDrag()
      }}
      onDragOver={(event) => actions.current.onDragOver(event, intoDir)}
      onDrop={(event) => actions.current.onDrop(event, intoDir)}
    >
      <RowIcon kind={entry.kind} name={entry.name} open={open} />
      {children ?? <span className="tree-name">{entry.name}</span>}
    </div>
  )
})

/** A stable callback ref keeps the hover alive across tree updates. The title follows a plain row click. */
function attachTreePreview(row: HTMLDivElement | null) {
  const path = row?.dataset.path
  if (row && path) return attachFilePreview(row, path, () => row.click(), 'tree')
}

function indent(depth: number): number {
  return 8 + depth * 14
}

function HeaderButton(props: { label: string; icon: LucideIcon; onClick(): void }) {
  const Icon = props.icon
  return (
    <button
      type="button"
      className="icon-button"
      title={props.label}
      aria-label={props.label}
      onClick={props.onClick}
    >
      <Icon size={15} />
    </button>
  )
}

/** Folders show a chevron, files an icon for their type. */
function RowIcon({ kind, name, open }: { kind: EntryKind; name: string; open: boolean }) {
  if (kind === 'file') return <FileIcon name={name} />
  return (
    <ChevronRight className="tree-chevron" size={12} strokeWidth={2.25} style={{ transform: open ? 'rotate(90deg)' : undefined }} />
  )
}

interface NameInputProps {
  initial: string
  /** Resolves to an error message to show, or null when the name was accepted. */
  onCommit(value: string): Promise<string | null>
  onCancel(): void
}

/** The text field for typing a name in place, for a new entry or a rename. */
export function NameInput({ initial, onCommit, onCancel }: NameInputProps) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)
  const done = useRef(false)

  useEffect(() => {
    const element = input.current
    if (!element) return
    element.focus()
    // Select the name without its extension, which is the part usually changed.
    element.setSelectionRange(0, splitExtension(initial).stem.length)
  }, [initial])

  const commit = async (): Promise<void> => {
    if (busy.current || done.current) return
    busy.current = true
    const message = await onCommit(input.current?.value ?? '')
    busy.current = false
    if (message === null) done.current = true
    else setError(message)
  }

  return (
    <span className="tree-input-wrap">
      <input
        ref={input}
        className="tree-input"
        defaultValue={initial}
        spellCheck={false}
        aria-label={t('tree.nameLabel')}
        aria-invalid={error !== null}
        onClick={(event) => event.stopPropagation()}
        onChange={() => setError(null)}
        onKeyDown={(event) => {
          // Enter that picks an input method candidate is not the end of the name.
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          if (event.key === 'Enter') {
            event.preventDefault()
            void commit()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            done.current = true
            onCancel()
          }
        }}
        onBlur={() => {
          if (done.current) return
          // Leaving the field keeps a valid name and drops an invalid one.
          if (error !== null) onCancel()
          else void commit().then(() => !done.current && onCancel())
        }}
      />
      {error !== null && (
        <span className="tree-input-error" role="alert">
          {error}
        </span>
      )}
    </span>
  )
}
