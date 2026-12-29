import { LSPPlugin } from '@codemirror/lsp-client'
import type { LSPClient } from '@codemirror/lsp-client'
import { linter } from '@codemirror/lint'
import type { Diagnostic } from '@codemirror/lint'
import { ChangeSet, EditorSelection, StateEffect, StateField } from '@codemirror/state'
import type { EditorState, Extension } from '@codemirror/state'
import { renameAtCursor } from './symbolRename'
import { closeHoverTooltip, Decoration, EditorView, hoverTooltip, keymap, repositionTooltips, showTooltip, ViewPlugin } from '@codemirror/view'
import type { Tooltip, ViewUpdate } from '@codemirror/view'
import type { ServerLanguage } from '../../../shared/languageServer'
import type { RunLanguage } from '../../../shared/run'
import { t } from '../i18n'
import { notices } from '../notifications'
import { showReferences } from './referenceList'
import { renderCodeHover } from './codeHoverCard'
import { preferAbove } from './hoverLayout'
import {
  connectAll,
  connectEmbedded,
  embeddedCode,
  forgetView,
  hiddenUri,
  hiddenVersion,
  isHidden,
  layoutsOf,
  notebookEmbedded,
  noteEmbedded,
  viewsShowing,
  wholeEmbedded
} from './embeddedCode'
import type { Embedded, NotebookCode } from './embeddedCode'
import { documentationHtml } from './codeDocumentation'
import type { Documentation } from './codeDocumentation'
import { languageOf, onHiddenDiagnostics, onServersChange, sameFile, serverRoot } from './languageServer'
import type { PublishedDiagnostics } from './languageServer'
import { navigate, rememberJump } from '../navigation/navigate'

/**
 * What VS Code calls IntelliSense, besides completion, for code files and
 * for code that is not a file of its own (a note's code blocks, a
 * notebook's cells, the scratchpad's code): what a name is when the
 * pointer rests on it, with where it is defined; going to the definition
 * with F12 or a click with Cmd (Ctrl elsewhere); the parameters of a call
 * being typed; and what the server finds wrong, underlined.
 */

interface Position {
  line: number
  character: number
}

interface Range {
  start: Position
  end: Position
}

interface Location {
  uri: string
  range: Range
}

/** A place in an editor as its server knows it. */
interface Place {
  client: LSPClient
  uri: string
  position: Position
  /** The place in this editor, as its text was when asked, of a place in the server's file; null when it is elsewhere. */
  toPos(position: Position): number | null
  /** For code that is not a file of its own, how it is laid out. */
  embedded: Embedded | null
}

/** The server's view of `pos` in `view`, synced first; null where no server reads the code. */
function placeAt(view: EditorView, pos: number): Place | null {
  const plugin = LSPPlugin.get(view)
  if (plugin?.client.connected) {
    plugin.client.sync()
    // Places in the answer are in the text as it was asked about, as the layouts of embedded code are.
    const doc = view.state.doc
    return {
      client: plugin.client,
      uri: plugin.uri,
      position: plugin.toPosition(pos),
      toPos: (position) => {
        try {
          return plugin.fromPosition(position, doc)
        } catch {
          return null
        }
      },
      embedded: null
    }
  }
  const connected = connectEmbedded(view.state, pos, view)
  const position = connected?.embedded.toServer(pos)
  if (!connected || !position) return null
  const { embedded } = connected
  return {
    client: connected.client,
    uri: connected.uri,
    position,
    toPos: (at) => embedded.fromServer(at.line, at.character),
    embedded
  }
}

// ---------------------------------------------------------- Definition

/** The first place the server says the name at `place` is defined; null when it says none. */
async function definitionOf(place: Place): Promise<Location | null> {
  try {
    const result = await place.client.request<object, Location | Location[] | { targetUri: string; targetSelectionRange: Range }[] | null>(
      'textDocument/definition',
      { textDocument: { uri: place.uri }, position: place.position }
    )
    const first = Array.isArray(result) ? result[0] : result
    if (!first) return null
    return 'targetUri' in first ? { uri: first.targetUri, range: first.targetSelectionRange } : first
  } catch {
    return null
  }
}

/** The path of a file in the open folder, from its address; null for one outside it. */
function folderPath(uri: string): string | null {
  const root = serverRoot()
  if (root === null || !uri.startsWith('file://')) return null
  let path: string
  try {
    path = decodeURIComponent(uri.slice('file://'.length))
  } catch {
    return null
  }
  // A Windows path comes as /C:/…
  if (/^\/[A-Za-z]:/.test(path)) path = path.slice(1)
  const base = root.replace(/\\/g, '/').replace(/\/+$/, '') + '/'
  const normal = path.replace(/\\/g, '/')
  return normal.toLowerCase().startsWith(base.toLowerCase()) ? normal.slice(base.length) : null
}

/** Where a definition is, to show: a file of the folder, or this code, with its line; null for one in a library. */
interface Destination {
  /** What to call it, as `helpers.py, line 3`. */
  label: string
  go(): void
}

/**
 * Where the definition at `location` is. `map` takes a place in the text
 * as it was asked about to where it is now, after any typing since.
 */
function destinationOf(view: EditorView, place: Place, location: Location, map: (pos: number) => number = (pos) => pos): Destination | null {
  const line = location.range.start.line
  if (sameFile(location.uri, place.uri)) {
    const asked = place.toPos(location.range.start)
    const pos = asked === null ? null : map(asked)
    if (pos !== null && pos <= view.state.doc.length) {
      return {
        label: t('code.definedHere', { line: String(view.state.doc.lineAt(pos).number) }),
        go: () => {
          rememberJump(view)
          view.dispatch({ selection: EditorSelection.cursor(pos), effects: EditorView.scrollIntoView(pos, { y: 'center' }) })
          view.focus()
        }
      }
    }
    // Another cell of the notebook.
    const target = place.embedded?.locate(line)
    if (!place.embedded || !target) return null
    const owner = place.embedded.owner
    return {
      label:
        target.cell === undefined
          ? t('code.definedHere', { line: String(target.line) })
          : t('code.definedInCell', { cell: String(target.cell + 1), line: String(target.line) }),
      go: () => {
        // The cell's own editor, when it is open, as in the scratchpad, which is no file to open.
        for (const other of viewsShowing(location.uri)) {
          const layout = layoutsOf(other).find(([uri]) => sameFile(uri, location.uri))?.[1]
          const at = layout?.fromServer(line, location.range.start.character)
          if (at === null || at === undefined || at > other.state.doc.length) continue
          other.dispatch({ selection: EditorSelection.cursor(at), effects: EditorView.scrollIntoView(at, { y: 'center' }) })
          other.focus()
          return
        }
        void navigate(owner, target, 'tab')
      }
    }
  }
  if (isHidden(location.uri)) return null
  const path = folderPath(location.uri)
  if (path === null) return null
  return {
    label: t('code.definedIn', { file: path, line: String(line + 1) }),
    go: () => void navigate(path, { line: line + 1, column: location.range.start.character }, 'tab')
  }
}

/** Goes to where the name at `pos` is defined, when it is in the folder. */
export async function goToDefinitionAt(view: EditorView, pos: number, valid?: () => boolean): Promise<boolean> {
  const place = placeAt(view, pos)
  if (!place) return false
  // What is typed while the server answers moves the place it names.
  const typed = { changes: ChangeSet.empty(view.state.doc.length) }
  typing.set(view, [...(typing.get(view) ?? []), typed])
  let location: Location | null
  try {
    location = await definitionOf(place)
  } finally {
    typing.set(view, (typing.get(view) ?? []).filter((entry) => entry !== typed))
  }
  const destination = location && destinationOf(view, place, location, (pos) => typed.changes.mapPos(pos))
  if (!destination || (valid && !valid())) return false
  destination.go()
  return true
}

const referencesPending = new WeakMap<EditorView, symbol>()

/** Use the same embedded layouts, workspace boundary and jump history as F12. */
export async function findReferences(view: EditorView, valid?: () => boolean): Promise<void> {
  const { doc, selection } = view.state
  const place = placeAt(view, selection.main.head)
  if (!place) return notices.publish(t('code.referenceService'))
  const ticket = Symbol()
  referencesPending.set(view, ticket)
  const current = () => (!valid || valid()) && referencesPending.get(view) === ticket && view.dom.isConnected &&
    view.state.doc === doc && selection.eq(view.state.selection) && place.client.connected
  try {
    const locations = await place.client.request<object, Location[] | null>('textDocument/references', {
      textDocument: { uri: place.uri }, position: place.position, context: { includeDeclaration: true }
    })
    if (!current()) return
    const seen = new Set<string>()
    const rows = []
    for (const location of locations ?? []) {
      const { uri, range: { start } } = location
      const destination = destinationOf(view, place, location)
      if (!destination) continue
      const here = sameFile(uri, place.uri)
      const pos = here ? place.toPos(start) : null
      const cell = here && pos === null ? place.embedded?.locate(start.line) : null
      const file = here ? (cell?.cell === undefined ? t('code.referenceHere') :
        t('code.referenceCell', { cell: String(cell.cell + 1) })) : folderPath(uri)
      const line = pos === null ? null : doc.lineAt(pos)
      const label = `${file} · ${line?.number ?? cell?.line ?? start.line + 1}:${line && pos !== null ? pos - line.from + 1 : start.character + 1}`
      if (seen.has(label)) continue
      seen.add(label)
      rows.push({ label, snippet: line?.text.trim().slice(0, 240) ?? '', go: () => {
        if (current()) destination.go()
        else notices.publish(t('code.referenceChanged'))
      } })
    }
    if (!rows.length) return notices.publish(t('code.referenceEmpty'))
    showReferences(rows)
  } catch {
    if (current()) notices.publish(t('code.referenceService'))
  }
}

const goToDefinition = (view: EditorView): boolean => {
  void goToDefinitionAt(view, view.state.selection.main.head)
  return true
}

const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)

/** F12, and a click with Cmd (Ctrl elsewhere), go to the definition, as in VS Code. */
/** For each editor, the changes made since each request for a definition it is waiting on. */
const typing = new WeakMap<EditorView, { changes: ChangeSet }[]>()

const definitionKeys: Extension = [
  keymap.of([
    { key: 'F12', run: goToDefinition },
    { key: 'Shift-F12', run: (view) => { void findReferences(view); return true } }
  ]),
  EditorView.updateListener.of((update) => {
    if (!update.docChanged) return
    for (const entry of typing.get(update.view) ?? []) entry.changes = entry.changes.compose(update.changes)
  }),
  EditorView.domEventHandlers({
    mousedown(event, view) {
      if (event.button !== 0 || !(isMac ? event.metaKey : event.ctrlKey) || event.shiftKey || event.altKey) return false
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
      if (pos === null || !placeAt(view, pos)) return false
      event.preventDefault()
      void goToDefinitionAt(view, pos)
      return true
    }
  })
]

// --------------------------------------------------------------- Hover

/** What the name under the pointer is, from its server, with where it is defined. */
async function hoverSource(view: EditorView, pos: number): Promise<Tooltip | null> {
  const place = placeAt(view, pos)
  if (!place) return null
  const doc = view.state.doc
  try {
    const content = place.client.request<object, { contents: Documentation | Documentation[]; range?: Range } | null>(
      'textDocument/hover',
      { textDocument: { uri: place.uri }, position: place.position }
    )
    // A slow lookup in another file should not delay the signature.
    const definition = definitionOf(place)
    const hover = await content
    // Places in the answer are in the text as it was asked about.
    if (!hover || view.state.doc !== doc) return null
    const html = documentationHtml(hover.contents, languageOf(place.client))
    if (!html.trim()) return null
    const start = hover.range ? place.toPos(hover.range.start) : null
    const end = hover.range ? place.toPos(hover.range.end) : null
    const rect = view.coordsAtPos(start ?? pos)
    return {
      pos: start ?? pos,
      end: end ?? pos,
      above: !rect || preferAbove(view, rect),
      create: () => {
        const dom = document.createElement('div')
        dom.className = 'cm-lsp-hover-tooltip cm-lsp-documentation'
        renderCodeHover(view, dom, html)
        // Where it is defined, as a link, unless that is right here.
        dom.tabIndex = -1
        let disposed = false
        const owner = view.dom.ownerDocument
        function dismiss(event: KeyboardEvent): void {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          if (dom.contains(owner.activeElement)) view.focus()
          view.dispatch({ effects: closeHoverTooltip(hoverTip) })
        }

        const resize = new ResizeObserver(() => {
          const width = view.dom.getBoundingClientRect().width
          // Leave a little space for the border. Extremely narrow panes can use the window.
          dom.style.maxWidth = width >= 240 ? `min(480px, ${width - 18}px)` : 'min(480px, 95vw)'
        })
        return {
          dom,
          mount() {
            resize.observe(view.dom)
            view.dom.addEventListener('keydown', dismiss, true)
            void definition.then((location) => {
              if (disposed || !location || view.state.doc !== doc || !dom.isConnected) return
              if (sameFile(location.uri, place.uri) && place.toPos(location.range.start) === start) return
              const destination = destinationOf(view, place, location)
              if (!destination) return
              const link = document.createElement('button')
              link.type = 'button'
              link.className = 'cm-code-definition-link'
              link.textContent = destination.label
              link.title = t('code.goToDefinition')
              link.addEventListener('mousedown', (event) => {
                event.preventDefault()
                if (event.button === 0) destination.go()
              })
              link.addEventListener('click', (event) => {
                if (event.detail === 0) destination.go()
              })
              dom.appendChild(link)
              repositionTooltips(view)
            })
          },
          destroy() {
            disposed = true
            resize.disconnect()
            view.dom.removeEventListener('keydown', dismiss, true)
          }
        }
      }
    }
  } catch {
    return null
  }
}

// CodeMirror keeps the card open over its contents and combines it with diagnostics.
const hoverTip = hoverTooltip(hoverSource, { hideOn: (tr) => tr.docChanged })
const hoveredName = Decoration.mark({ class: 'cm-code-hover-name' })
const codeHover: Extension = [
  hoverTip,
  EditorView.decorations.compute([hoverTip.active], (state) => {
    const tip = state.field(hoverTip.active)[0]
    return tip?.end && tip.end > tip.pos ? Decoration.set([hoveredName.range(tip.pos, tip.end)]) : Decoration.none
  })
]

// ------------------------------------------------------ Signature help

interface SignatureHelp {
  signatures: { label: string; documentation?: Documentation; parameters?: { label: string | [number, number] }[]; activeParameter?: number }[]
  activeSignature?: number
  activeParameter?: number
}

interface ActiveSignature {
  pos: number
  help: SignatureHelp
  language: ServerLanguage | null
}

const setSignature = StateEffect.define<ActiveSignature | null>()

/** The parameters of the call being typed, shown above it, in code that is not a file of its own. */
const signatureField = StateField.define<ActiveSignature | null>({
  create: () => null,
  update(value, tr) {
    let given = false
    for (const effect of tr.effects) {
      if (effect.is(setSignature)) {
        value = effect.value
        given = true
      }
    }
    if (!value) return value
    if (tr.docChanged && !given) value = { ...value, pos: tr.changes.mapPos(value.pos) }
    // Gone when the cursor leaves the line of the call or goes before it.
    const head = tr.state.selection.main.head
    if (head < value.pos || tr.state.doc.lineAt(head).number !== tr.state.doc.lineAt(value.pos).number) return null
    // Or past the bracket that closes the call.
    return callClosed(tr.state, value.pos, head) ? null : value
  },
  provide: (field) =>
    showTooltip.from(field, (value) =>
      value
        ? {
            pos: value.pos,
            above: true,
            create: () => ({ dom: signatureDom(value) })
          }
        : null
    )
})

function signatureDom({ help, language }: ActiveSignature): HTMLElement {
  const dom = document.createElement('div')
  dom.className = 'cm-lsp-signature-tooltip cm-code-signature'
  const signature = help.signatures[help.activeSignature ?? 0] ?? help.signatures[0]
  const label = document.createElement('div')
  label.className = 'cm-lsp-signature'
  const active = signature.activeParameter ?? help.activeParameter ?? 0
  const parameter = signature.parameters?.[active]?.label
  const range =
    typeof parameter === 'string'
      ? ((at) => (at < 0 ? null : [at, at + parameter.length]))(signature.label.indexOf(parameter))
      : (parameter ?? null)
  if (range) {
    label.append(signature.label.slice(0, range[0]))
    const mark = document.createElement('span')
    mark.className = 'cm-lsp-active-parameter'
    mark.textContent = signature.label.slice(range[0], range[1])
    label.append(mark, signature.label.slice(range[1]))
  } else {
    label.textContent = signature.label
  }
  dom.appendChild(label)
  if (signature.documentation) {
    const docs = document.createElement('div')
    docs.className = 'cm-lsp-documentation'
    docs.innerHTML = documentationHtml(signature.documentation, language)
    dom.appendChild(docs)
  }
  return dom
}

/** Whether the bracket of the call that `pos` is in is closed before `head`. */
function callClosed(state: EditorState, pos: number, head: number): boolean {
  let depth = 0
  for (const char of state.sliceDoc(pos, head)) {
    if (char === '(') depth++
    else if (char === ')' && --depth < 0) return true
  }
  return false
}

/** The latest request for parameters of each editor, so that an older answer arriving late is left out. */
const signatureRequests = new WeakMap<EditorView, number>()

async function askSignature(view: EditorView, pos: number, trigger: string | null): Promise<void> {
  const place = placeAt(view, pos)
  if (!place) return
  const request = (signatureRequests.get(view) ?? 0) + 1
  signatureRequests.set(view, request)
  const doc = view.state.doc
  try {
    const help = await place.client.request<object, SignatureHelp | null>('textDocument/signatureHelp', {
      textDocument: { uri: place.uri },
      position: place.position,
      context: trigger ? { triggerKind: 2, triggerCharacter: trigger, isRetrigger: false } : { triggerKind: 1, isRetrigger: false }
    })
    if (signatureRequests.get(view) !== request) return
    // Still in the call, as after a space typed after a comma, and not past its closing bracket.
    const head = view.state.selection.main.head
    if (pos > view.state.doc.length || (view.state.doc !== doc && view.state.doc.sliceString(0, pos) !== doc.sliceString(0, pos))) return
    if (head < pos || view.state.doc.lineAt(head).number !== view.state.doc.lineAt(pos).number) return
    if (callClosed(view.state, pos, head)) return
    view.dispatch({ effects: setSignature.of(help?.signatures.length ? { pos, help, language: languageOf(place.client) } : null) })
  } catch {
    // Nothing to show.
  }
}

const signatureTyping = ViewPlugin.fromClass(
  class {
    update(update: ViewUpdate): void {
      if (!update.docChanged || !update.transactions.some((tr) => tr.isUserEvent('input.type'))) return
      const head = update.state.selection.main.head
      const typed = update.state.sliceDoc(head - 1, head)
      if (typed === '(' || typed === ',') void askSignature(update.view, head, typed)
    }
  }
)

const signatureHelp: Extension = [
  signatureField,
  signatureTyping,
  keymap.of([
    {
      key: 'Escape',
      run: (view) => {
        if (!view.state.field(signatureField, false)) return false
        view.dispatch({ effects: setSignature.of(null) })
        return true
      }
    },
    {
      key: 'Mod-Shift-Space',
      run: (view) => {
        void askSignature(view, view.state.selection.main.head, null)
        return true
      }
    }
  ])
]

// ---------------------------------------------------------- Diagnostics

/** What each server last found wrong in each hidden file, and for which version of it. */
const published = new Map<string, { client: LSPClient; version: number | null; diagnostics: PublishedDiagnostics['diagnostics'] }>()

onHiddenDiagnostics((client, params) => {
  const uri = hiddenUri(params.uri)
  if (uri === null) return false
  published.set(uri, { client, version: params.version ?? null, diagnostics: params.diagnostics })
  // The linter runs again only when told: forceLinting does nothing once it has run without a change since.
  for (const view of viewsShowing(uri)) view.dispatch({ effects: hiddenPublished.of(null) })
  return true
})

/** Says that a server has found something new about the code of an editor. */
const hiddenPublished = StateEffect.define<null>()

const hiddenRefresh = (update: ViewUpdate): boolean => update.transactions.some((tr) => tr.effects.some((effect) => effect.is(hiddenPublished)))

const SEVERITIES = ['error', 'error', 'warning', 'info', 'hint'] as const

/** What the servers found wrong in the code of an editor, placed in it. */
function hiddenDiagnostics(view: EditorView): Diagnostic[] {
  const found: Diagnostic[] = []
  const length = view.state.doc.length
  for (const [uri, layout] of layoutsOf(view)) {
    const entry = published.get(uri)
    if (!entry) continue
    // An answer about an older version of the code would underline the wrong places.
    const version = hiddenVersion(entry.client, uri)
    if (entry.version !== null && version !== null && entry.version !== version) continue
    for (const item of entry.diagnostics) {
      const from = layout.fromServer(item.range.start.line, item.range.start.character)
      if (from === null || from > length) continue
      const to = layout.fromServer(item.range.end.line, item.range.end.character)
      found.push({
        from,
        to: Math.min(length, Math.max(from, to ?? from)),
        severity: SEVERITIES[item.severity ?? 1] ?? 'error',
        message: item.message,
        source: item.source
      })
    }
  }
  return found
}

/** Sends the code to its server a moment after it changes, so that what is wrong is found without asking for suggestions. */
const hiddenSync = ViewPlugin.fromClass(
  class {
    timer: ReturnType<typeof setTimeout> | undefined
    stopListening: () => void
    constructor(readonly view: EditorView) {
      // Code already there when the editor opens is checked too, and again once its server is ready.
      this.schedule(300)
      this.stopListening = onServersChange(() => this.schedule(0))
    }
    schedule(delay: number): void {
      clearTimeout(this.timer)
      this.timer = setTimeout(() => {
        // What was found in code the editor no longer has is taken away.
        if (connectAll(this.view)) this.view.dispatch({ effects: hiddenPublished.of(null) })
      }, delay)
    }
    update(update: ViewUpdate): void {
      if (update.docChanged) this.schedule(500)
    }
    destroy(): void {
      clearTimeout(this.timer)
      this.stopListening()
      forgetView(this.view)
    }
  }
)

// --------------------------------------------------------------- Setup

const theme = EditorView.baseTheme({
  '.cm-code-hover-name': { background: 'var(--selection)', borderRadius: '3px' },
  '.cm-tooltip .cm-lsp-hover-tooltip': {
    userSelect: 'text',
    cursor: 'text',
    boxSizing: 'border-box',
    overflowWrap: 'anywhere',
    maxHeight: 'min(360px, 50vh)',
    overflow: 'auto'
  },
  '.cm-code-definition-link': {
    display: 'block',
    marginTop: '6px',
    padding: '0',
    border: 'none',
    background: 'none',
    color: 'var(--accent)',
    font: 'inherit',
    fontSize: '12px',
    cursor: 'pointer',
    textAlign: 'left'
  },
  '.cm-code-definition-link:hover': { textDecoration: 'underline' },
  '.cm-tooltip.cm-code-signature': { maxWidth: '36em', padding: '5px 10px', fontSize: '12.5px', lineHeight: '1.45' }
})

/** For a code file with its language server: hover with the definition, and going to it. */
export const fileCodeIntelligence: Extension = [
  codeHover, definitionKeys, theme, keymap.of([{ key: 'F2', run: renameAtCursor }])
]

/** For code that is not a file of its own, laid out for its server by `code`. */
function embeddedIntelligence(code: (state: EditorState, pos: number) => Embedded | null): Extension {
  return [
    embeddedCode.of(code),
    codeHover,
    definitionKeys,
    signatureHelp,
    hiddenSync,
    linter(hiddenDiagnostics, { delay: 100, needsRefresh: hiddenRefresh }),
    theme
  ]
}

/** The code blocks of a note, read by the servers through hidden files beside the note. */
export function noteCodeIntelligence(path: (state: EditorState) => string): Extension {
  // An editor with no file of its own, as a notebook's text cell, has nothing to name a hidden file after.
  return embeddedIntelligence((state, pos) => {
    const owner = path(state)
    return owner ? noteEmbedded(state, pos, owner) : null
  })
}

/** A notebook's code cell, read by its language server with the cells around it. */
export function notebookCodeIntelligence(code: () => NotebookCode | null): Extension {
  return embeddedIntelligence((state) => {
    const cells = code()
    return cells ? notebookEmbedded(state, cells) : null
  })
}

/** The scratchpad's code, read by its server as a hidden file in the open folder. */
export function draftCodeIntelligence(language: RunLanguage): Extension {
  return embeddedIntelligence((state) => wholeEmbedded(state, 'Scratchpad', language))
}
