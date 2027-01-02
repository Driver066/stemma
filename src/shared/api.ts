/**
 * The contract between the main process and the renderer.
 *
 * All paths that cross this boundary are relative to the workspace root and
 * use forward slashes. The renderer never sees or supplies absolute paths.
 */

import type { SearchKind } from './fileSearch'
import type { EnvironmentReport } from './environment'
import type { FoundText, TextSearchOptions } from './textSearch'
import type { IpadStatus, IpadUpdate } from './ipad'
import type { DraftCommand, DraftSaved } from './drafts'
import type { TimerAction, TimerAlarm, TimerKind, TimerState } from './timer'
import type { TaskAction, TaskSource, TaskState } from './tasks'
import type { MenuContext } from './languageMenu'
import type { BrowserApi } from './browser'
import type { Formula } from './formulas/model'
import type { SymbolicAnswer, SymbolicRequest } from './symbolic'
import type { OcrAnswer, OcrMode, OcrProgress, OcrStatus, ScreenshotAnswer } from './formulaOcr'
import type { FunctionEntry } from './functions'
import type { Entry as DictionaryEntry } from './dictionary/wordnet'
import type { DocsEvent, DocsHit, DocsId, DocsLanguage, DocsSource, PackageDoc } from './docs'
import type { ServerLanguage, ServerStatus } from './languageServer'
import type { KernelEvent, KernelSpecInfo, KernelStart, NativeKernelStatus } from './kernel'
import type { RunEvent, RunLanguage, RunRequest, RunTools, ToolChoice } from './run'
import type { SampleEvent, SampleRequest, SampleSet, StoredSamples } from './samples'
import type { TexEvent, TexToolInfo } from './latex'
import type { BacklinkResult } from './backlinks'
import type { PdfExportOptions } from './pdfExport'
import type { ProblemPages } from './homework'
import type { PdfPlace } from './synctex'
import type { Settings } from './settings'
import type { TerminalEvent } from './terminal'
import type { ImportedSnippets, SnippetCall, UserSnippets } from './userSnippets'

/** A snapshot of a file in its history. */
export interface Snapshot {
  /** Names the snapshot: when its stretch of editing began, in milliseconds since 1970. */
  time: number
  /** When its text was last saved. */
  savedAt: number
  /** Its size in characters. */
  size: number
}

/** A file that has snapshots in its history. */
export interface HistoryFile {
  path: string
  /** The time of its newest snapshot. */
  latest: number
}

export interface WordIssue {
  kind: 'image' | 'equation'
  line: number
  sample: string
}

/** A PDF written by File > Export to PDF. */
export interface PdfExportResult {
  /** The absolute path of the file, for display only. */
  path: string
  /** Its workspace-relative path, or null if it was saved outside the workspace. */
  inWorkspace: string | null
  /** In homework mode, the pages of each problem; otherwise null. */
  problems?: ProblemPages[] | null
}

/** What the PDF toolbox wrote: each file, its absolute path and its place in the workspace, if it is there. */
export interface PdfToolsSaved {
  files: { path: string; inWorkspace: string | null }[]
}

/** A note laid out as a PDF for the export dialog's preview. */
export interface PdfPreview {
  data: Uint8Array
  /** In homework mode, the pages of each problem; otherwise null. */
  problems: ProblemPages[] | null
}

export interface WorkspaceInfo {
  /** Absolute path of the workspace folder, for display only. */
  root: string
  /** The folder name, shown in the title bar. */
  name: string
  /** True for the sandbox, a temporary folder of samples that is deleted when it is left. */
  sandbox?: boolean
  /** A note to open as the folder opens, such as the sandbox's guide to itself. */
  startFile?: string
  /** A task that opened this folder in a new window. */
  startSource?: TaskSource
}

/** A folder in the list of recent ones. */
export interface RecentFolder {
  /** Its absolute path. */
  path: string
  /** Its name, as the list shows it. */
  name: string
  /** Its path as the list shows it, with the home folder as ~. */
  display: string
  /** True if another window shows it, which then comes to the front instead. */
  openElsewhere?: boolean
  /** True if it is the folder of the window that asked. */
  current?: boolean
}

export interface DirEntry {
  name: string
  /** Path relative to the workspace root, with forward slashes. */
  path: string
  kind: 'file' | 'dir'
}

export interface FileContent {
  content: string
  /** Modification time on disk when the file was read. */
  mtimeMs: number
}

export type WriteResult =
  | { ok: true; mtimeMs: number }
  /** The file changed on disk since it was last read, so nothing was written. */
  | { ok: false; reason: 'conflict'; mtimeMs: number }

/** How text is matched: see `shared/textSearch.ts`. With `replace`, every match comes with what replaces it. */
export interface SearchMatchOptions extends TextSearchOptions {
  every?: boolean
  replace?: string
}

/** A line of a file that contains the text searched for. */
export interface TextMatch {
  path: string
  /** Line number, counted from 1. */
  line: number
  /** Where the match starts in the line, counted from 0, and how long it is. */
  column: number
  length: number
  /** The line, shortened to fit the results, and where the match starts in it. */
  preview: string
  previewStart: number
  /** When replacing: the text that matches, and what it turns into. */
  text?: string
  replacement?: string
}

/** The functions defined in one file of the workspace. */
export interface FileFunctions {
  /** Workspace-relative path. */
  path: string
  functions: FunctionEntry[]
}

export interface TextSearchResult {
  matches: TextMatch[]
  /** True if there were more matching lines than are returned. */
  truncated: boolean
  /** True if the search stopped because its regular expression took too long. */
  tooSlow?: boolean
}

/** A tag of the notes in the workspace, with how often it is used and where. */
export interface TagSummary {
  /** Without its `#`, as first met. */
  tag: string
  count: number
  /** Where it is used, the first of them when there are many. */
  places: TextMatch[]
}

/** A visible item of the current Electron application menu, for the non-Mac title bar. */
export interface TitleMenuItem {
  id: number
  label: string
  type: string
  enabled: boolean
  checked?: boolean
  shortcut?: string
  items?: TitleMenuItem[]
}

/** An item of the menu bar, as the command palette lists it. */
export interface MenuEntry {
  /** Valid until the entries are asked for again. */
  id: string
  label: string
  /** The menus above it, outermost first. */
  path: string[]
  /** Its keys as the platform writes them, if it has some. */
  shortcut: string | null
  /** For an item with a check mark: whether it is checked. */
  checked?: boolean
}

export type MenuCommand =
  | 'save'
  | 'save-all'
  | 'about'
  | 'check-environment'
  /** Lets the user choose which exercise history to reset. */
  | 'reset-exercises'
  | 'open-folder'
  | 'open-sandbox'
  | 'sandbox-learning-path'
  | 'copy-sandbox'
  | 'reset-sandbox'
  | 'toggle-sidebar'
  /** Another view of the file in front, in a split to the right of it. */
  | 'open-view'
  | 'new-file'
  | 'settings'
  | 'quick-open'
  /** The command palette: every command of the menus, the pages of the settings and the manual, searched by name. */
  | 'command-palette'
  /** The search box, searching only the text of the files. */
  | 'search-contents'
  /** The search box, searching the text of the files and replacing what it finds. */
  | 'replace-in-files'
  /** Formats the Python or C++ file in front, or the code block at the cursor in a note. */
  | 'format-code'
  /** Puts spaces between Chinese and Latin text in the note in front, or in its selection. */
  | 'cjk-spacing'
  /** Looks up the word at the cursor: macOS's dictionary, or the offline one elsewhere. */
  | 'look-up'
  /** The offline dictionary's card for the word at the cursor, with its synonyms. */
  | 'show-synonyms'
  /** Reads the note aloud from the cursor, or the selection; stops if it is reading. */
  | 'read-aloud'
  | 'run'
  | 'check'
  | 'stop-run'
  | 'toggle-output'
  | 'new-terminal'
  | 'toggle-terminal'
  | 'formulas'
  | 'export-pdf'
  | 'export-word'
  | 'open-pdf-tools'
  | 'export-tex'
  /** Exports the note to LaTeX, then builds the PDF. */
  | 'export-tex-build'
  /** Exports the note to a Mathematica notebook, its plot blocks as Wolfram Language. */
  | 'export-notebook'
  | 'evaluate-math'
  /** The selection of the note in front, added to the end of the Markdown draft. */
  | 'copy-to-draft'
  /** Turns counting significant figures on or off for the note in front. */
  | 'toggle-sigfigs'
  /** Symbolic math with SymPy on the math at the cursor. */
  | 'symbolic-simplify'
  | 'symbolic-expand'
  | 'symbolic-factor'
  | 'symbolic-diff'
  | 'symbolic-integrate'
  | 'symbolic-definite'
  | 'symbolic-series'
  | 'symbolic-solve'
  | 'symbolic-analyze'
  | 'symbolic-eigen'
  | 'symbolic-charpoly'
  | 'symbolic-inverse'
  | 'symbolic-transpose'
  | 'symbolic-det'
  | 'symbolic-rank'
  | 'symbolic-trace'
  | 'symbolic-rref'
  | 'symbolic-nullspace'
  | 'symbolic-columnspace'
  | 'symbolic-diagonalize'
  | 'symbolic-exp'
  | 'symbolic-lagrange'
  | 'symbolic-hamilton'
  | 'symbolic-minpoly'
  | 'symbolic-galois'
  /** The Cayley table of the group named by the math at the cursor. */
  | 'cayley-table'
  /** A ```plot block that draws the math at the cursor. */
  | 'plot-math'
  /** Recognizes math in a part of the screen, the clipboard's picture, or a picture to be given. */
  | 'ocr-screenshot'
  | 'ocr-clipboard'
  | 'ocr-open'
  /** Clips the page of the browser tab in front into a note. */
  | 'clip-web-page'
  /** Shows the documentation of the name at the cursor. */
  | 'docs-lookup'
  /** Opens the documentation of the language of the file in front. */
  | 'docs-open'
  | 'open-manual'
  /** Back and forward in the tab in front: see `renderer/navigation`. */
  | 'navigate-back'
  | 'navigate-forward'
  | 'navigate-last-edit'
  | 'new-browser-tab'
  | 'insert-template'
  | 'file-history'
  | 'show-files'
  | 'show-outline'
  | 'show-links'
  | 'show-formulas'
  | 'show-constants'
  | 'show-chemistry'
  | 'show-functions'
  | 'show-variables'
  | 'show-problems'
  | 'show-timer'
  | 'show-tasks'
  | 'add-task-here'
  | 'show-web'
  | 'show-samples'
  | 'show-cards'
  | 'show-tablet'
  /** Shows or hides the scratchpad, the bar of drafts on the right. */
  | 'toggle-drafts'
  /** Opens the scratchpad on a draft. */
  | DraftCommand
  /** An item of the menu for the language of the file in front; see `shared/languageMenu.ts`. */
  | `lang:${string}`

/** What formatting code gave: the new text, or why there is none. `tool` is null if no formatter was found. */
export type FormatResult =
  | { ok: true; text: string; tool: string }
  | { ok: false; tool: string | null; message: string }

export type EntryKind = 'file' | 'dir'

/** What the system does for a context menu item of its own, such as Paste. */
export type ContextMenuRole = 'cut' | 'copy' | 'paste' | 'selectAll'

/**
 * One line of a context menu. The chosen item's `id` is returned; an item
 * with a `role` is carried out by the system and returns nothing. An
 * `accelerator` is only shown: the keys already belong to someone else.
 */
/** What to do with unsaved changes of files about to close. */
export type UnsavedChoice = 'save' | 'discard' | 'cancel'

/** The unsaved edits of a file, kept so that a crash does not lose them. */
export interface RecoveredFile {
  /** Workspace-relative path. */
  path: string
  /** The text in its editor, with `\n` line breaks. */
  text: string
  /** The modification time of the version on disk the edits were made to, or null if unknown. */
  diskMtimeMs: number | null
  /** When the edits were kept, in milliseconds. */
  time: number
}

export type ContextMenuItem =
  | { id: string; label: string; enabled?: boolean; checked?: boolean; radio?: boolean; accelerator?: string }
  | { role: ContextMenuRole; label: string; enabled?: boolean; accelerator?: string }
  | { label: string; items: ContextMenuItem[]; enabled?: boolean }
  | { type: 'separator' }

export interface StemmaApi {
  readAnki(bytes: Uint8Array): Promise<import('./anki').AnkiPackage>
  platform: string
  /** The interface language tag chosen by the main process, such as "zh-CN". */
  locale: string
  /** Subscribes to changes of the interface language. Returns an unsubscribe function. */
  onLocaleChange(listener: (locale: string) => void): () => void
  workspace: {
    /** The workspace restored from the last session, if it still exists. */
    current(): Promise<WorkspaceInfo | null>
    /** Shows the folder picker. Resolves to null if the user cancels. */
    pick(): Promise<WorkspaceInfo | null>
    /** Reuses an open sandbox. Only an explicit, confirmed reset replaces it. */
    openSandbox(start?: 'guide' | 'learning-path'): Promise<WorkspaceInfo>
    resetSandbox(): Promise<WorkspaceInfo | null>
    copySandbox(): Promise<string | null>
    /**
     * Leaves the sandbox, which is deleted, for the folder that was open
     * before it, or for none.
     */
    leaveSandbox(): Promise<WorkspaceInfo | null | undefined>
    /** The folders opened lately that are still there, the latest first. */
    recent(): Promise<RecentFolder[]>
    /**
     * Opens a folder of the list of recent ones in this window. Resolves to
     * null when nothing changes here: when another window shows the folder,
     * which comes to the front instead, or with `newWindow`, which opens it
     * in a window of its own.
     */
    openRecent(path: string, newWindow?: boolean): Promise<WorkspaceInfo | null>
    /** Takes a folder off the list of recent ones; null empties the list. */
    forgetRecent(path: string | null): Promise<void>
    /** Opens a new window on the welcome page. */
    newWindow(): Promise<void>
    /** Calls `listener` when the list of recent folders changes. */
    onRecentChange(listener: () => void): () => void
    /**
     * Calls `listener` when the menus ask this window to open a folder, which
     * it does once its documents are saved, with `openRecent`.
     */
    onOpenRequest(listener: (path: string) => void): () => void
  }
  /**
   * The id of this page, which tells its window apart. The addresses of the
   * folder's files carry it, as the windows show different folders.
   */
  pageId: number
  /** The window around the page, for the title bar to leave room for the window's own controls. */
  frame: {
    isFullScreen(): boolean
    onFullScreenChange(listener: (fullScreen: boolean) => void): () => void
    /** How far the page is zoomed with View > Zoom In and Zoom Out: 1 at actual size. */
    zoomFactor(): number
    /**
     * How tall the title bar is in screen points, so that the window's controls
     * line up with it: the traffic lights on macOS, the overlaid buttons elsewhere.
     */
    setTitleBarHeight(height: number): void
  }
  fs: {
    list(dir: string): Promise<DirEntry[]>
    read(path: string): Promise<FileContent>
    /**
     * Writes a file. When `expectedMtimeMs` is given and the file on disk is
     * newer, the write is refused with a conflict instead of overwriting.
     */
    write(path: string, content: string, expectedMtimeMs?: number): Promise<WriteResult>
    /** Writes a file of bytes, such as a PDF with new marks, as `write` writes text. */
    writeBinary(path: string, data: Uint8Array, expectedMtimeMs?: number): Promise<WriteResult>
    /** The modification time of a file, or null if it does not exist. */
    mtime(path: string): Promise<number | null>
    /** Creates an empty file or a folder. Fails if something with that name exists. */
    create(path: string, kind: EntryKind): Promise<void>
    /**
     * Creates a file with these bytes, such as a pasted picture, and the
     * folders it needs. Fails if something with that name exists.
     */
    createBinary(path: string, data: Uint8Array): Promise<void>
    /** Copies the saved bytes next to a file under a new, unused name. */
    duplicate(path: string): Promise<string>
    /** Renames or moves a file or folder. Never replaces an existing one. */
    move(from: string, to: string): Promise<void>
    /** A confirmation is valid only for the selected entries in this window and folder. */
    confirmTrash(paths: string[], unsaved: string[]): Promise<{ token: string; save: boolean } | null>
    /** Trashes the confirmed entries in order, reporting any partial success. */
    trash(token: string): Promise<{ trashed: string[]; error?: string }>
    /** Shows a file or folder in the system file manager. */
    reveal(path: string): Promise<void>
    /** Every file in the workspace that the file tree can show. */
    files(): Promise<string[]>
    /** Every folder in the workspace that the file tree can show, empty ones too. */
    folders(): Promise<string[]>
    /**
     * Searches the text of the workspace's files, ignoring case. A newer
     * search cancels one that is still running, which then resolves empty.
     */
    search(query: string, scope?: { folder?: string; exclude?: string[]; kind?: SearchKind; options?: SearchMatchOptions }): Promise<TextSearchResult>
    /** The tags of the notes in the workspace, most used first, leaving out the files `exclude` names. */
    tags(exclude?: string[]): Promise<TagSummary[]>
    /**
     * Every match of `query` in `text`, each with what `replacement` turns it
     * into: found here, where a regular expression that takes too long can be
     * stopped. Null when it took too long.
     */
    findText(text: string, query: string, options: TextSearchOptions, replacement: string): Promise<FoundText[] | null>
  }
  /**
   * Subscribes to changes on disk inside the workspace, whoever made them.
   * The listener gets the changed paths; '' means anything may have changed.
   */
  onFilesChanged(listener: (paths: string[]) => void): () => void
  /** Looks for the programs that features use: Python and its packages, compilers, LaTeX, clangd. */
  checkEnvironment(): Promise<EnvironmentReport>
  /** Shows a native context menu at the pointer. Resolves to the chosen id, or null. */
  showContextMenu(items: ContextMenuItem[]): Promise<string | null>
  /** Asks whether to save the unsaved changes to `files`, which are about to close. */
  askUnsaved(files: string[]): Promise<UnsavedChoice>
  /**
   * A drawing that ChemDraw put on the clipboard, as its binary CDX in
   * base64, or null if the clipboard holds none.
   */
  chemDrawClipboard(): Promise<string | null>
  settings: {
    /** The settings as they were when the window loaded. */
    initial: Settings
    /** Changes some settings and resolves to all settings as stored. */
    update(change: Partial<Settings>): Promise<Settings>
    /** Subscribes to settings changes. Returns an unsubscribe function. */
    onChange(listener: (settings: Settings) => void): () => void
  }
  snippets: {
    /** The user's own snippets as they were when the window loaded. */
    initial: UserSnippets
    /** Stores new snippets and variables and resolves to them as read. */
    save(source: string, variables: string): Promise<UserSnippets>
    /** Reads snippets and variables without storing them, to show what is wrong. */
    check(source: string, variables: string): Promise<UserSnippets>
    /** Asks for a LaTeX Suite data.json or snippets file and reads it. Null if none is chosen. */
    pickImport(): Promise<ImportedSnippets | null>
    /**
     * Runs replacement function `index` of the stored snippets: its text,
     * false when it declines, null when it fails. Synchronous, because a
     * snippet expands while a key is being handled.
     */
    call(index: number, args: SnippetCall): string | false | null
    onChange(listener: (snippets: UserSnippets) => void): () => void
  }
  languageServer: {
    installJava(): Promise<void>
    /** Starts the language server for a language in the open folder, unless it runs already. */
    start(language: ServerLanguage): Promise<ServerStatus>
    /** Where the server program for a language is, or null if it is not there. Starts nothing. */
    find(language: ServerLanguage): Promise<string | null>
    send(language: ServerLanguage, message: string): void
    onMessage(listener: (language: ServerLanguage, message: string) => void): () => void
    /** A server ended: `crashed` unless it was stopped on purpose, as when its settings changed. */
    onExit(listener: (language: ServerLanguage, crashed: boolean) => void): () => void
  }
  terminal: {
    /**
     * Starts the user's shell in the open folder, or in its folder `cwd`.
     * Resolves to its id and the shell's name.
     */
    create(cols: number, rows: number, cwd?: string, mode?: import('./terminal').TerminalMode): Promise<{ id: number; title: string }>
    write(id: number, data: string): void
    resize(id: number, cols: number, rows: number): void
    kill(id: number): void
    /** Says that `length` more characters of a terminal's output were drawn. */
    ack(id: number, length: number): void
    onEvent(listener: (event: TerminalEvent) => void): () => void
  }
  run: {
    /**
     * Runs or checks code, after stopping a run that is still going.
     * Resolves to the new run's id; what happens next arrives as events.
     */
    start(request: RunRequest): Promise<number>
    stop(id: number): Promise<void>
    /** Sends text to the input of a running program. Null ends its input. */
    input(id: number, text: string | null, control?: boolean): Promise<void>
    /** The Python and the C and C++ compilers that runs use with the current settings. */
    tools(): Promise<RunTools>
    /** Every installation of the language found on the computer, for the settings to offer. */
    choices(language: RunLanguage): Promise<ToolChoice[]>
    onEvent(listener: (event: RunEvent) => void): () => void
  }
  samples: {
    /** Paths name the source file. Only Save writes its companion .samples.json. */
    load(path: string): Promise<StoredSamples>
    save(path: string, set: SampleSet, revision: string | null): Promise<StoredSamples>
    /** Resolves once the last case finishes or the run stops. */
    run(request: SampleRequest): Promise<void>
    stop(token: string): Promise<void>
    onEvent(listener: (event: SampleEvent) => void): () => void
  }
  kernel: {
    /** Starts the Jupyter kernel of a notebook; how it goes arrives as events for `request.session`. */
    start(request: KernelStart): Promise<void>
    /** Runs code in a started kernel. Resolves to false when the kernel is not running. */
    execute(session: string, id: string, code: string): Promise<boolean>
    /** Answers the kernel's request for input, as from `input()`. */
    input(session: string, value: string): Promise<void>
    interrupt(session: string): Promise<void>
    restart(session: string): Promise<void>
    stop(session: string): Promise<void>
    /** The Jupyter kernel specs installed, as the Python in the settings sees them. */
    specs(): Promise<KernelSpecInfo[]>
    nativeStatus(): Promise<NativeKernelStatus>
    onEvent(listener: (event: KernelEvent) => void): () => void
  }
  tex: {
    /**
     * Builds the LaTeX document that the file at `path` belongs to. Resolves
     * to the build's id; how it went arrives as events. `manual` is false for
     * a build that a save started.
     */
    build(path: string, manual?: boolean): Promise<number>
    /** Stops the build of the document at `root`. */
    stop(root: string): Promise<void>
    /** The build tool that the current settings use. */
    tool(): Promise<TexToolInfo>
    /**
     * Where a line of a LaTeX file is in the PDF of its document, from the
     * last build: the PDF's path, the page and the rectangles to mark.
     */
    toPdf(path: string, line: number): Promise<(PdfPlace & { pdf: string }) | null>
    /**
     * The line of the source that a point on a page of a built PDF comes
     * from. `x` and `y` are in PDF points from the page's top left corner.
     */
    toSource(pdf: string, page: number, x: number, y: number): Promise<{ path: string; line: number } | null>
    onEvent(listener: (event: TexEvent) => void): () => void
  }
  formulas: {
    /**
     * The user's own formulas: the `[!formula]` callouts in the notes of the
     * open folder. A newer scan cancels one still running, which then resolves empty.
     */
    scan(): Promise<Formula[]>
    /** Works out math with SymPy, in the Python of the settings. */
    symbolic(request: SymbolicRequest): Promise<SymbolicAnswer>
    /** Which models for recognizing math the Python of the settings has. */
    ocrStatus(): Promise<OcrStatus>
    /** Recognizes the math in a PNG picture, with the model of the settings. */
    recognize(png: Uint8Array, mode: OcrMode): Promise<OcrAnswer>
    /** Stops the picture being recognized; it resolves as cancelled. */
    cancelRecognize(): void
    /** Subscribes to how the picture being recognized comes along. */
    onRecognizeProgress(listener: (progress: OcrProgress) => void): () => void
    /** Lets the user pick a part of the screen and gives the picture. */
    screenshot(): Promise<ScreenshotAnswer>
    /** The picture on the clipboard, as PNG, or null if it holds none. */
    clipboardPicture(): Promise<Uint8Array | null>
  }
  functions: {
    /**
     * The functions defined in the Python, notebook, C and C++ files of the
     * open folder. A newer scan cancels one still running, which then resolves empty.
     */
    scan(): Promise<FileFunctions[]>
  }
  docs: {
    /** The documentation sets, whether each is on the computer, and any download under way. */
    list(): Promise<DocsSource[]>
    /**
     * Downloads a set; how it goes arrives as events. In `language` only, when
     * given; otherwise in the interface's language if there is one, else in English.
     */
    install(id: DocsId, language?: DocsLanguage): Promise<void>
    /** Asks for a zip of a set that was downloaded by hand, and unpacks it. Resolves to false if none was picked. */
    installFromFile(id: DocsId): Promise<boolean>
    stop(id: DocsId): Promise<void>
    remove(id: DocsId): Promise<void>
    /** Names in the sets on the computer, best first; in one set with `only`. */
    search(query: string, only?: DocsId): Promise<DocsHit[]>
    /** What an installed Python package says about a dotted name, or null. */
    inspect(name: string): Promise<PackageDoc | null>
    onEvent(listener: (event: DocsEvent) => void): () => void
  }
  /** Subscribes to application menu commands. Returns an unsubscribe function. */
  onMenuCommand(listener: (command: MenuCommand) => void): () => void
  /** Subscribes to the shortcuts of `shared/shortcuts.ts` that chose a menu item by its key, for the exercises. */
  onMenuShortcut(listener: (id: string) => void): () => void
  menu: {
    /** Tells the menu bar what is in front, so that it shows the menu for its language. */
    setContext(context: MenuContext): void
    /** Shows the menu for the language in front under the pointer. */
    popupLanguage(): void
    onBar(listener: (items: TitleMenuItem[]) => void): () => void
    choose(id: number): void
    /** The items of the menu bar that can be chosen now, for the command palette. */
    entries(): Promise<MenuEntry[]>
    /** Chooses an item that `entries` gave, as a click on it would. */
    run(id: string): void
  }
  dictionary: {
    /** A word's senses and synonyms in the offline dictionary (WordNet); null when it is not there. */
    lookUp(word: string): Promise<DictionaryEntry | null>
    /**
     * Shows the system dictionary's panel for the text selected in the
     * window, as Look Up does on macOS. False elsewhere, where there is none.
     */
    showDefinition(): Promise<boolean>
  }
  code: {
    formatterAvailable(language: 'python' | 'cpp'): Promise<boolean>
    /** Formats code of the file at `path` with the formatter that is installed. */
    format(language: 'python' | 'cpp', text: string, path: string): Promise<FormatResult>
    /** Opens the documentation of a TeX package with texdoc. False if it could not. */
    texdoc(name: string): Promise<boolean>
  }
  /**
   * Registers the handler that saves all unsaved documents before the window
   * closes. It resolves to the paths that could not be saved; if there are
   * any, the user is asked before the window closes. Null keeps the window
   * open, as the user chose.
   */
  onBeforeClose(handler: () => Promise<string[] | null>): () => void
  /** The built-in browser. */
  browser: BrowserApi
  links: {
    /** The notes that link to the file at `path`, and those that write its name without a link. */
    backlinks(path: string): Promise<BacklinkResult>
  }
  history: {
    /** The snapshots kept of the file at `path`, newest first. */
    list(path: string): Promise<Snapshot[]>
    /** The text of one snapshot, by its time. */
    read(path: string, time: number): Promise<string>
    /** The files of the workspace that have snapshots, deleted ones too, newest first. */
    files(): Promise<HistoryFile[]>
  }
  recovery: {
    /**
     * Keeps the unsaved edits of the documents open in this window's folder,
     * `root`, in place of those kept before, so that a crash or a forced quit
     * does not lose them. Nothing is kept when `root` is no longer the
     * window's folder, or for the sandbox.
     */
    keep(root: string, files: RecoveredFile[]): Promise<void>
    /**
     * Unsaved edits that a window of this folder kept and did not take back,
     * because it ended without closing: asks whether to restore them. Resolves
     * to the files to restore, or null if there are none, or the user gives
     * them up or puts them off. Given up, they are gone.
     */
    offer(): Promise<RecoveredFile[] | null>
    /** Forgets the edits that `offer` gave, once they are back in their editors. */
    restored(): Promise<void>
  }
  ipad: {
    addresses(): Promise<string[]>
    start(address: string): Promise<IpadStatus>
    approve(): Promise<void>
    finish(): Promise<boolean>
    stop(): Promise<void>
    onChange(listener: (status: IpadUpdate) => void): () => void
  }
  drafts: {
    /** A draft as last kept, or null if there is none. */
    read(id: string): Promise<string | null>
    /** Keeps a draft, so that it outlives a quit or a crash; empty text forgets it. */
    write(id: string, text: string): Promise<void>
    /** Calls `listener` when another window keeps a draft, which every window shares. */
    onChange(listener: (id: string, text: string) => void): () => void
    /**
     * Asks where to save a draft as a file named `name` by default, in the
     * open folder, and writes it. Resolves to where it went, or null if the
     * user cancelled.
     */
    saveAs(name: string, content: string | Uint8Array): Promise<DraftSaved | null>
  }
  timer: {
    /** The timers as they are now; the main process keeps them for every window. */
    get(): Promise<TimerState>
    /** Starts, pauses or changes a timer; resolves to the state after. */
    act(action: TimerAction): Promise<TimerState>
    /** Calls `listener` whenever the timers change, in any window or as one ends. */
    onChange(listener: (state: TimerState) => void): () => void
    /** Calls `listener` when a timer ends, with the timers after it, in the window in front only: it plays the chime. */
    onAlarm(listener: (alarm: TimerAlarm, state: TimerState) => void): () => void
    /** Calls `listener` when a timer should be shown, as when its notification is clicked. */
    onShow(listener: (kind: TimerKind) => void): () => void
  }
  tasks: {
    /** The to-do list as it is now; the main process keeps it for every window. */
    get(): Promise<TaskState>
    /** Changes the list; resolves to the list after. */
    act(action: TaskAction): Promise<TaskState>
    /** Follow an existing task in its own folder. False if that folder must be opened by hand. */
    openSource(id: string): Promise<boolean>
    onOpenSource(listener: (source: TaskSource) => void): () => void
    /** Calls `listener` whenever the list changes, in any window. */
    onChange(listener: (state: TaskState) => void): () => void
    /**
     * Adds a line jotted down in the quick capture, reading its `#group`
     * and `@day` words, and closes the quick-capture window.
     */
    capture(line: string): Promise<void>
    /** Closes the quick-capture window this page is in. */
    closeCapture(): void
    /** Calls `listener` when a task was jotted down with the quick capture. */
    onCaptured(listener: () => void): () => void
  }
  word: {
    check(path: string, source: string | null): Promise<WordIssue[]>
    exportNote(path: string, options: PdfExportOptions): Promise<{ path: string; warnings: number } | null>
  }
  pdf: {
    /**
     * Asks where to save and exports the note at `path` as a PDF, laid out
     * as it reads with the export dialog's `options`. Resolves to the file
     * written, or null if the user cancelled.
     */
    exportNote(path: string, options: PdfExportOptions): Promise<PdfExportResult | null>
    /** The note at `path` as a PDF with `options`, for the export dialog's preview. */
    preview(path: string, options: PdfExportOptions): Promise<PdfPreview>
    /**
     * In the hidden page that lays out a note for export: the note is ready to
     * print, or, with `error`, could not be laid out and must not be printed.
     * In homework mode, `problems` are the titles of its problems, in order.
     */
    ready(error?: string, problems?: string[]): void
  }
  pdfTools: {
    /**
     * Asks where to save a PDF made in the toolbox, suggesting `name` in the
     * workspace folder `near`, and writes it. Resolves to null if cancelled.
     */
    save(near: string, name: string, data: Uint8Array): Promise<PdfToolsSaved | null>
    /** Asks for a folder and writes the PDFs split off into it, numbering any name that is taken. */
    saveMany(near: string, files: { name: string; data: Uint8Array }[]): Promise<PdfToolsSaved | null>
    /** A HEIC photo as JPEG bytes; only macOS can convert it. */
    convertPhoto(data: Uint8Array): Promise<Uint8Array>
    /** Asks whether to close `count` toolbox tabs whose pages are not saved. Resolves to true to close them. */
    confirmDiscard(count: number): Promise<boolean>
  }
}

/**
 * The scheme under which the page loads the workspace's files, such as the
 * pictures shown in notes: `stemma-file://workspace/<path>`, each part of
 * the path URI-encoded.
 */
export const FILE_SCHEME = 'stemma-file'

/** The address of a workspace file for the page, such as for an `<img>`. */
export function workspaceFileUrl(relPath: string, version = 0): string {
  const encoded = relPath.split('/').map(encodeURIComponent).join('/')
  return `${FILE_SCHEME}://${workspaceHost()}/${encoded}${version ? `?v=${version}` : ''}`
}

/**
 * The host of the addresses of the folder's files: `workspace-<page id>`,
 * since each window shows a folder of its own, or plain `workspace`, the
 * folder of the window in front, where the page has no id, as in tests.
 */
function workspaceHost(): string {
  const id = (globalThis as { stemma?: { pageId?: unknown } }).stemma?.pageId
  return typeof id === 'number' ? `workspace-${id}` : 'workspace'
}

export const IPC = {
  linksBacklinks: 'links:backlinks',
  historyList: 'history:list',
  recoveryKeep: 'recovery:keep',
  recoveryOffer: 'recovery:offer',
  recoveryRestored: 'recovery:restored',
  historyRead: 'history:read',
  historyFiles: 'history:files',
  workspaceCurrent: 'workspace:current',
  workspacePick: 'workspace:pick',
  workspaceSandbox: 'workspace:sandbox',
  workspaceResetSandbox: 'workspace:reset-sandbox',
  workspaceCopySandbox: 'workspace:copy-sandbox',
  workspaceLeaveSandbox: 'workspace:leave-sandbox',
  workspaceRecent: 'workspace:recent',
  workspaceOpenRecent: 'workspace:open-recent',
  workspaceForgetRecent: 'workspace:forget-recent',
  workspaceNewWindow: 'workspace:new-window',
  workspaceRecentChanged: 'workspace:recent-changed',
  workspaceOpenRequest: 'workspace:open-request',
  pageId: 'app:page-id',
  frameFullScreen: 'frame:full-screen',
  frameFullScreenChanged: 'frame:full-screen-changed',
  frameTitleBarHeight: 'frame:title-bar-height',
  ankiRead: 'anki:read',
  fsList: 'fs:list',
  fsRead: 'fs:read',
  fsWrite: 'fs:write',
  fsWriteBinary: 'fs:writeBinary',
  fsMtime: 'fs:mtime',
  fsCreate: 'fs:create',
  fsDuplicate: 'fs:duplicate',
  fsCreateBinary: 'fs:create-binary',
  fsMove: 'fs:move',
  fsConfirmTrash: 'fs:confirm-trash',
  fsTrash: 'fs:trash',
  fsReveal: 'fs:reveal',
  fsFiles: 'fs:files',
  fsFolders: 'fs:folders',
  fsSearch: 'fs:search',
  fsTags: 'fs:tags',
  fsFindText: 'fs:find-text',
  fsChanged: 'fs:changed',
  contextMenu: 'ui:context-menu',
  askUnsaved: 'ui:ask-unsaved',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  settingsChanged: 'settings:changed',
  menuCommand: 'menu:command',
  menuShortcut: 'menu:shortcut',
  menuContext: 'menu:context',
  menuPopupLanguage: 'menu:popup-language',
  menuBar: 'menu:bar',
  menuChoose: 'menu:choose',
  menuEntries: 'menu:entries',
  menuRun: 'menu:run',
  formatterAvailable: 'code:formatterAvailable',
  codeFormat: 'code:format',
  codeTexdoc: 'code:texdoc',
  dictionaryLookUp: 'dictionary:look-up',
  dictionaryShowDefinition: 'dictionary:show-definition',
  beforeClose: 'app:before-close',
  readyToClose: 'app:ready-to-close',
  wordCheck: 'word:check',
  wordExport: 'word:export',
  pdfExport: 'pdf:export',
  ipadAddresses: 'ipad:addresses',
  ipadStart: 'ipad:start',
  ipadApprove: 'ipad:approve',
  ipadFinish: 'ipad:finish',
  ipadStop: 'ipad:stop',
  ipadChanged: 'ipad:changed',
  draftsRead: 'drafts:read',
  draftsWrite: 'drafts:write',
  draftsSaveAs: 'drafts:save-as',
  draftsChanged: 'drafts:changed',
  timerGet: 'timer:get',
  timerAct: 'timer:act',
  timerChanged: 'timer:changed',
  timerAlarm: 'timer:alarm',
  timerShow: 'timer:show',
  tasksGet: 'tasks:get',
  tasksAct: 'tasks:act',
  tasksOpenSource: 'tasks:open-source',
  tasksChanged: 'tasks:changed',
  tasksCloseCapture: 'tasks:close-capture',
  tasksCapture: 'tasks:capture',
  tasksCaptured: 'tasks:captured',
  pdfReady: 'pdf:ready',
  pdfPreview: 'pdf:preview',
  pdfToolsSave: 'pdf-tools:save',
  pdfToolsSaveMany: 'pdf-tools:save-many',
  pdfToolsConvertPhoto: 'pdf-tools:convert-photo',
  pdfToolsConfirmDiscard: 'pdf-tools:confirm-discard',
  locale: 'app:locale',
  localeChanged: 'app:locale-changed',
  snippetsGet: 'snippets:get',
  snippetsSave: 'snippets:save',
  snippetsCheck: 'snippets:check',
  snippetsImport: 'snippets:import',
  snippetsCall: 'snippets:call',
  chemDrawClipboard: 'clipboard:chemdraw',
  snippetsChanged: 'snippets:changed',
  terminalCreate: 'terminal:create',
  terminalWrite: 'terminal:write',
  terminalResize: 'terminal:resize',
  terminalKill: 'terminal:kill',
  terminalAck: 'terminal:ack',
  javaInstall: 'java:install',
  lspStart: 'lsp:start',
  lspFind: 'lsp:find',
  lspSend: 'lsp:send',
  lspMessage: 'lsp:message',
  lspExit: 'lsp:exit',
  terminalEvent: 'terminal:event',
  runStart: 'run:start',
  runStop: 'run:stop',
  runInput: 'run:input',
  runTools: 'run:tools',
  runChoices: 'run:choices',
  runEvent: 'run:event',
  samplesLoad: 'samples:load',
  samplesSave: 'samples:save',
  samplesRun: 'samples:run',
  samplesStop: 'samples:stop',
  samplesEvent: 'samples:event',
  samplesFinished: 'samples:finished',
  texBuild: 'tex:build',
  texStop: 'tex:stop',
  texTool: 'tex:tool',
  environmentCheck: 'environment:check',
  texToPdf: 'tex:to-pdf',
  texToSource: 'tex:to-source',
  texEvent: 'tex:event',
  kernelStart: 'kernel:start',
  kernelExecute: 'kernel:execute',
  kernelInput: 'kernel:input',
  kernelInterrupt: 'kernel:interrupt',
  kernelRestart: 'kernel:restart',
  kernelStop: 'kernel:stop',
  kernelSpecs: 'kernel:specs',
  kernelNativeStatus: 'kernel:nativeStatus',
  kernelEvent: 'kernel:event',
  formulasScan: 'formulas:scan',
  formulasSymbolic: 'formulas:symbolic',
  formulasOcrStatus: 'formulas:ocr-status',
  formulasRecognize: 'formulas:recognize',
  formulasRecognizeCancel: 'formulas:recognize-cancel',
  formulasRecognizeProgress: 'formulas:recognize-progress',
  formulasScreenshot: 'formulas:screenshot',
  formulasClipboardPicture: 'formulas:clipboard-picture',
  functionsScan: 'functions:scan',
  docsList: 'docs:list',
  docsInstall: 'docs:install',
  docsInstallFromFile: 'docs:install-from-file',
  docsStop: 'docs:stop',
  docsRemove: 'docs:remove',
  docsSearch: 'docs:search',
  docsInspect: 'docs:inspect',
  docsEvent: 'docs:event'
} as const
