import { collect } from '../cards/selection'
import { checkReaction } from '../../../shared/chemistry/check'
import { chemGroups, parseReaction } from '../../../shared/chemistry/reaction'
import { parseSpecies } from '../../../shared/chemistry/formula'
import { findWikiLinks, resolveWikiTarget, lineOfSubpath } from '../../../shared/links'
import { sendCalculation, sendCode, sendPlot } from '../drafts/send'
import { openBeside } from '../fileActions'
import { revealInTree } from '../fileOps'
import { workspaceFiles } from '../links/fileIndex'
import { formulaOf, massLine } from './chemistry'
import { notePath } from './notePath'
import { renameAtCursor } from './symbolRename'
import { copyFormula } from './pictures'
import { documentInPanel, documentText, type NotebookMenuTarget } from './registry'
import { embeddedCodeItems } from '../../../shared/codeMenu'
import { codeTarget, runCodeCommand, type CodeTarget } from './codeTarget'
import { EditorSelection } from '@codemirror/state'
import type { EditorState, Text, TransactionSpec } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { Extension } from '@codemirror/state'
import type { ContextMenuItem, ContextMenuRole, MenuCommand } from '../../../shared/api'
import { BACKGROUND_ENTRIES, calloutEntries, HTML_STYLES, formatEntry, labelIn, TEXT_COLOR_ENTRIES } from '../../../shared/formatting'
import type { MessageKey } from '../../../shared/i18n'
import { EDITING_MODES, editingStyle } from '../../../shared/settings'
import type { NoteWidth } from '../../../shared/settings'
import type { NotebookAction } from '../../../shared/languageMenu'
import { MATRIX_MENU, MENU_TITLES, SYMBOLIC_COMMANDS, symbolicEntry } from '../../../shared/languageMenu'
import { accelerator } from '../../../shared/shortcuts'
import { TABLE_CHANGES } from '../../../shared/tableFormat'
import type { TableChange } from '../../../shared/tableFormat'
import { getLocale, t } from '../i18n'
import { docsNameAt, lookUpName } from '../languageCommands'
import { createChannel } from '../events'
import { doxygenStub, javaDocStub } from '../../../shared/functions'
import { findReferences } from './codeIntelligence'
import { docTarget } from './docstring'
import type { DocTarget } from './docstring'
import { pageCommands } from '../pageCommands'
import { getSettings, updateSettings } from '../settings'
import { codeBlockAt, selectedBlock } from './codeRun'
import { cjkSpacePositions } from '../../../shared/cjkSpacing'
import { applyFormatById, centeredBlockAt, clearFormatting, hasTextColor, isWrapped, removeTextColor, selectedTextColor, toggleWrap } from './formatting'
import { isProse } from './languages'
import type { FileKind } from './languages'
import { cellStyle, modeOf, setMode } from './modes'
import { contextAt } from './snippets/context'
import { inMatrix, leaveEnvironment } from './snippets/mathKeys'
import { inTableRow, tableEdit } from './tableCommands'
import { countsSignificantFigures, FRONT_MATTER_READ } from '../../../shared/chemistry/sigfigs'
import { unlink } from './unlink'
import { followLinkAt, linkNodeAt } from './wikiLinks'
import { addToDictionary, applySuggestion, spellFindingAt, suggestionLabel, turnRuleOff } from './spellCheck'
import { wordAt } from './dictionary'

/**
 * The menu of a right-click in the editor, in the manner of Obsidian's: what
 * fits the place clicked (a link, math, a code block, a table, a name in
 * code), the formatting of the selection, then Cut, Copy and Paste. A
 * right-click beside the text of a note offers how wide the text is.
 */

export interface EditorMenuTarget {
  script?: boolean
  view: EditorView
  kind: FileKind
  /** The editor's tab, whose editing mode the menu can switch; null for the scratchpad's Markdown draft. */
  tabId: string | null
  /** Whether the click was beside the text, in the margin or the line numbers. */
  beside: boolean
}

const platform = window.stemma.platform

/** The keys of a shortcut of `shared/shortcuts.ts`, shown beside an item. */
function keys(id: string): string {
  return accelerator(id, platform)
}

/** A menu being put together, with what each of its items does. */
class Menu {
  readonly items: ContextMenuItem[] = []
  private readonly actions: Map<string, () => void>
  constructor(actions?: Map<string, () => void>) {
    this.actions = actions ?? new Map()
  }

  item(label: string, action: () => void, extra: { enabled?: boolean; checked?: boolean; radio?: boolean; accelerator?: string } = {}): this {
    const id = String(this.actions.size + 1)
    this.actions.set(id, action)
    this.items.push({ id, label, ...extra })
    return this
  }

  role(role: ContextMenuRole, label: MessageKey, enabled = true): this {
    this.items.push({ role, label: t(label), enabled })
    return this
  }

  submenu(label: string, fill: (menu: Menu) => void): this {
    const inner = new Menu(this.actions)
    fill(inner)
    if (inner.items.length > 0) this.items.push({ label, items: inner.items })
    return this
  }

  /** A separator, unless the menu is empty so far or already ends with one. */
  separator(): this {
    const last = this.items[this.items.length - 1]
    if (last && !('type' in last)) this.items.push({ type: 'separator' })
    return this
  }

  done(): ContextMenuItem[] {
    while (this.items.length > 0 && 'type' in this.items[this.items.length - 1]) this.items.pop()
    return this.items
  }

  run(id: string | null): void {
    if (id !== null) this.actions.get(id)?.()
  }
}

function command(name: MenuCommand): () => void {
  return () => pageCommands.publish(name)
}

function edit(view: EditorView, change: (state: EditorState) => TransactionSpec | null): () => void {
  return () => {
    const spec = change(view.state)
    if (spec) view.dispatch(spec)
    view.focus()
  }
}

function entryLabel(id: string): string {
  const entry = formatEntry(id)
  return entry ? labelIn(entry.label, getLocale()) : id
}

/** Names longer than this are cut short in a menu. */
const SHOWN_NAME = 36

function shortName(name: string): string {
  return name.length > SHOWN_NAME ? `${name.slice(0, SHOWN_NAME - 1)}…` : name
}

// ---------------------------------------------------------------------------
// Notes
// ---------------------------------------------------------------------------

/** The inline styles of a note, with the marks they are written with. */
const NOTE_STYLES: { id: string; before: string; after: string }[] = [
  { id: 'md.bold', before: '**', after: '**' },
  { id: 'md.italic', before: '*', after: '*' },
  { id: 'md.underline', before: '<u>', after: '</u>' },
  { id: 'md.strike', before: '~~', after: '~~' },
  { id: 'md.highlight', before: '==', after: '==' },
  { id: 'md.code', before: '`', after: '`' },
  { id: 'md.inlineMath', before: '$', after: '$' }
]

/** Bold, italic and the rest, named "Remove bold" where the selection already is. */
function removeColorItem(menu: Menu, view: EditorView): void {
  menu.item(t('editorMenu.removeTextColor'), edit(view, removeTextColor))
}

function noteFormats(menu: Menu, view: EditorView): void {
  const { state } = view
  const selected = !state.selection.main.empty
  for (const style of NOTE_STYLES) {
    const label = entryLabel(style.id)
    const on = selected && isWrapped(state, style.before, style.after)
    const shortcut = style.id === 'md.bold' ? 'bold' : style.id === 'md.italic' ? 'italic' : null
    menu.item(on ? t('editorMenu.remove', { style: label }) : label, edit(view, (now) => applyFormatById(now, style.id, 'markdown')), {
      accelerator: shortcut ? keys(shortcut) : undefined
    })
  }
  menu.submenu(t('editorMenu.moreStyles'), (styles) => {
    for (const [id, tag] of HTML_STYLES) {
      if (id === 'underline') continue
      const label = entryLabel(`md.${id}`)
      const on = selected && isWrapped(state, `<${tag}>`, `</${tag}>`)
      styles.item(on ? t('editorMenu.remove', { style: label }) : label, edit(view, (now) => applyFormatById(now, `md.${id}`, 'markdown')))
    }
  })
  // A small palette; the color the text has now is ticked.
  const current = selectedTextColor(state)
  const colored = hasTextColor(state)
  menu.submenu(t('editorMenu.textColor'), (colors) => {
    for (const id of TEXT_COLOR_ENTRIES) {
      colors.item(entryLabel(id), edit(view, (now) => applyFormatById(now, id, 'markdown')), {
        checked: current !== null && id === `md.color.${current}`
      })
    }
    colors.separator()
    colors.item(entryLabel('md.color.none'), edit(view, removeTextColor), { enabled: colored })
  })
  menu.submenu(t('editorMenu.background'), (colors) => {
    for (const id of BACKGROUND_ENTRIES) colors.item(entryLabel(id), edit(view, (now) => applyFormatById(now, id, 'markdown')))
    colors.separator()
    colors.item(entryLabel('md.background.none'), edit(view, (now) => removeTextColor(now, true)), { enabled: hasTextColor(state, true) })
  })
  // Taking a color away is one click, where there is one.
  if (colored) removeColorItem(menu, view)
  const commented = selected && isWrapped(state, '%%', '%%')
  menu.item(
    commented ? t('editorMenu.remove', { style: t('editorMenu.comment') }) : t('editorMenu.comment'),
    edit(view, (now) => toggleWrap(now, '%%', '%%'))
  )
  menu.separator()
  menu.item(t('editorMenu.clearFormatting'), edit(view, clearFormatting), { enabled: selected })
}

function paragraphs(menu: Menu, view: EditorView): void {
  const kind: FileKind = 'markdown'
  const apply = (id: string): (() => void) => edit(view, (state) => applyFormatById(state, id, kind))
  menu.item(entryLabel('md.paragraph'), apply('md.paragraph'))
  for (let level = 1; level <= 6; level++) menu.item(entryLabel(`md.h${level}`), apply(`md.h${level}`))
  menu.separator()
  for (const id of ['md.bullet', 'md.ordered', 'md.task', 'md.quote']) menu.item(entryLabel(id), apply(id))
  menu.separator()
  menu.item(entryLabel('md.center'), apply('md.center'), { checked: centeredBlockAt(view.state) !== null, accelerator: keys('center') })
}

function inserts(menu: Menu, view: EditorView, inNotebook = false): void {
  const apply = (id: string): (() => void) => edit(view, (state) => applyFormatById(state, id, 'markdown'))
  for (const id of ['md.link', 'md.wikilink', 'md.embed', 'md.footnote', 'md.inlineFootnote', 'md.break', 'md.blockId', 'md.anchor']) menu.item(entryLabel(id), apply(id))
  if (!inNotebook) menu.item(entryLabel('md.drawing'), apply('md.drawing'))
  menu.separator()
  for (const id of ['md.table', 'md.hr', 'md.codeblock', 'md.blockMath']) menu.item(entryLabel(id), apply(id))
  menu.submenu('Callout', (callouts) => {
    for (const id of calloutEntries(getSettings().calloutTypes)) callouts.item(entryLabel(id), apply(id))
  })
  if (!inNotebook) {
    menu.separator()
    menu.item(t('menu.insertTemplate'), command('insert-template'))
  }
}

function tableChanges(menu: Menu, view: EditorView): void {
  const groups: (TableChange | null)[] = [
    'format',
    null,
    'insert-row-above',
    'insert-row-below',
    'delete-row',
    'move-row-up',
    'move-row-down',
    null,
    'insert-column-left',
    'insert-column-right',
    'delete-column',
    'move-column-left',
    'move-column-right',
    null,
    'align-left',
    'align-center',
    'align-right',
    'align-none'
  ]
  for (const change of groups) {
    if (change === null) menu.separator()
    else if ((TABLE_CHANGES as readonly string[]).includes(change)) {
      menu.item(t(`langMenu.md.table.${change}` as MessageKey), edit(view, (state) => tableEdit(state, change)))
    }
  }
}

function symbolic(menu: Menu): void {
  for (const name of SYMBOLIC_COMMANDS) {
    if (name === null) menu.separator()
    else if (name === 'matrix') menu.submenu(t('menu.symbolic.matrix'), matrixCommands)
    else {
      const entry = symbolicEntry(name)
      const id = entry.command as MenuCommand
      menu.item(t(entry.label), command(id), name === 'simplify' ? { accelerator: keys(id) } : {})
    }
  }
}

function matrixCommands(menu: Menu): void {
  for (const name of MATRIX_MENU) {
    if (name === null) menu.separator()
    else {
      const entry = symbolicEntry(name)
      menu.item(t(entry.label), command(entry.command as MenuCommand))
    }
  }
}

/** What fits the place clicked in a note: a link, math, a code block, a table. */
function noteContext(menu: Menu, view: EditorView, surface: 'note' | 'draft' | 'notebook'): void {
  const { state } = view
  const head = state.selection.main.head
  const link = linkNodeAt(view, head)
  if (link) {
    menu.item(t('editorMenu.openLink'), () => followLinkAt(view, link.from, link.to))
    menu.item(t('editorMenu.openLinkNewTab'), () => followLinkAt(view, link.from, link.to, true))
    const remove = unlink(state, link)
    if (remove) menu.item(t('editorMenu.unlink'), edit(view, now => now.doc === state.doc && !now.readOnly ? remove : null))
    const written = state.sliceDoc(link.from, link.to)
    const [wiki] = findWikiLinks(written)
    if (wiki) {
      menu.item(t('ctx.copyLink'), () => void navigator.clipboard.writeText(written))
      const path = resolveWikiTarget(wiki.target, state.facet(notePath)(), workspaceFiles())
      if (path) {
        menu.item(t('outline.openBeside'), async () => {
          const text = wiki.heading ? documentText(path) ?? await window.stemma.fs.read(path).then((file) => file.content, () => '') : ''
          const line = wiki.heading && text ? lineOfSubpath(text, wiki.heading) : null
          openBeside(path, line ? { line } : undefined)
        })
        menu.item(t('tabMenu.showInTree'), () => revealInTree(path, 'file'))
      }
    }
  }

  const context = contextAt(state, head)
  if (context.math) {
    const { from, to } = context.math
    // Shift+Enter belongs to the notebook. Matrix navigation still has a way out.
    if (surface === 'notebook' && inMatrix(state, head, context.math)) {
      const leave = leaveEnvironment(state, head, context.math)
      if (leave) menu.item(t('shortcuts.leaveEnvironment'), edit(view, (now) => now.doc === state.doc ? leave : null))
    }
    const latex = state.sliceDoc(from, to).replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n').trim()
    const groups = chemGroups(state.sliceDoc(from, to)).filter((group) => group.command === 'ce')
    const group = groups.find((g) => head >= from + g.from && head <= from + g.to) ?? (groups.length === 1 ? groups[0] : null)
    if (group) {
      const result = checkReaction(group.text)
      if (result?.edits && !state.readOnly) {
        const changes = result.edits.map((change) => ({
          from: from + group.from + change.from, to: from + group.from + change.to, insert: change.insert
        }))
        menu.item(t('chem.balance'), () => {
          if (view.state.doc === state.doc) view.dispatch({ changes, userEvent: 'input' })
        })
      }
      const species = parseReaction(group.text)?.sides.flat() ?? [parseSpecies(group.text)]
      menu.submenu(t('ctx.mass'), (inner) => {
        for (const part of species) {
          if (!part || part.electron || part.isotope) continue
          const mass = massLine(part) + ' g/mol'
          inner.item(formulaOf(part) + '   ' + mass, () => void navigator.clipboard.writeText(mass))
        }
      })
      menu.separator()
    }
    if (!state.readOnly && surface !== 'notebook') {
      menu.item(t('menu.evaluateMath'), command('evaluate-math'), { accelerator: keys('evaluate-math') })
      menu.item(t('menu.sigfigs'), command('toggle-sigfigs'), {
        checked: countsSignificantFigures(state.sliceDoc(0, Math.min(state.doc.length, FRONT_MATTER_READ)))
      })
      menu.submenu(t('menu.symbolic'), symbolic)
      menu.item(t('menu.plotMath'), command('plot-math'), { accelerator: keys('plot-math') })
    }
    menu.item(t('ctx.copyLatex'), () => void navigator.clipboard.writeText(latex))
    menu.item(t('ctx.formulaImage'), () => copyFormula(latex))
    menu.item(t('ctx.calculator'), () => sendCalculation(latex))
    menu.item(t('ctx.plot'), () => sendPlot(latex))
  }

  const block = context.mode === 'code' ? codeBlockAt(state, head) : null
  if (surface === 'draft' && block?.language) {
    const lang = block.language
    menu.item(t('ctx.code'), () => sendCode(block.code, lang))
    const name = docsNameAt(state, lang === 'c' ? 'cpp' : lang)
    if (name) menu.item(t('editorMenu.lookUp', { name: shortName(name) }), () => lookUpName(name, lang, block.code))
  }
  if (!state.readOnly && !block && inTableRow(state)) menu.submenu(t('langMenu.md.table'), (inner) => tableChanges(inner, view))
}

function markdownItems(menu: Menu, view: EditorView, surface: 'note' | 'draft' | 'notebook'): void {
  noteContext(menu, view, surface)
  menu.separator()
  const selected = !view.state.selection.main.empty
  if (!view.state.readOnly) {
    // With text selected, its styles are at hand, as the selection is what they are for.
    if (selected) noteFormats(menu, view)
    else {
      menu.submenu(t('editorMenu.format'), (inner) => noteFormats(inner, view))
      // In colored text, its color can go without opening the styles.
      if (hasTextColor(view.state)) removeColorItem(menu, view)
    }
    menu.separator()
    menu.submenu(t('editorMenu.paragraph'), (inner) => paragraphs(inner, view))
    menu.submenu(t('editorMenu.insert'), (inner) => inserts(inner, view, surface === 'notebook'))
    menu.separator()
  }
}

function codeItems(menu: Menu, target: CodeTarget): void {
  for (const spec of embeddedCodeItems(target.context, t, platform, shortName(target.name))) {
    if (spec.kind === 'item') {
      menu.item(spec.label, () => runCodeCommand(target, spec.command), { enabled: spec.enabled, accelerator: spec.accelerator })
    }
  }
}

/** Return true only inside the code, leaving ordinary Markdown, inline code and mixed selections alone. */
function blockItems(menu: Menu, view: EditorView, path: string, valid: () => boolean, notebook?: NotebookMenuTarget): boolean {
  const block = selectedBlock(view.state)
  if (!block) return false
  const code = codeTarget(view, path, notebook, valid)
  if (code) codeItems(menu, code)
  else {
    menu.item(t('codeMenu.copyBlock'), () => void navigator.clipboard.writeText(block.code))
    if (!view.state.readOnly && !notebook?.readOnly) {
      const fence = view.state.doc.line(block.fenceLine)
      const mark = /^(`{3,}|~{3,})[ \t]*/.exec(view.state.sliceDoc(block.from, fence.to))
      if (mark && (!block.info || /^[^\s{}]+$/.test(block.info))) {
        const from = block.from + mark[0].length
        menu.submenu(t('codeMenu.language'), (inner) => {
          for (const lang of ['python', 'java', 'cpp', 'c'] as const) {
            inner.item(MENU_TITLES[lang], edit(view, () => ({
              changes: { from, to: from + block.info.length, insert: lang }, userEvent: 'input'
            })))
          }
        })
      }
    }
  }
  return true
}

function stillHere(target: EditorMenuTarget): boolean {
  if (!target.view.dom.isConnected) return false
  if (target.tabId === null) return true
  const document = documentInPanel(target.tabId)
  return document?.view?.() === target.view && document.active?.() !== false
}

function noteMenu(menu: Menu, target: EditorMenuTarget): void {
  const { view } = target
  if (target.tabId && !view.state.selection.main.empty) {
    menu.item(t('cards.sendFront'), () => collect(target.tabId))
    menu.item(t('cards.sendBack'), () => collect(target.tabId, 'back'))
    menu.separator()
  }
  if (target.tabId !== null && blockItems(menu, view, view.state.facet(notePath)(), () => stillHere(target))) {
    menu.separator()
    clipboard(menu, view)
    menu.separator()
    menu.submenu(t('editorMenu.view'), (inner) => viewChoices(inner, target))
    return
  }
  spelling(menu, view)
  markdownItems(menu, view, target.tabId === null ? 'draft' : 'note')
  const selected = !view.state.selection.main.empty
  wordItems(menu, view, selected)
  menu.separator()
  clipboard(menu, view)
  // The draft is shown as the settings say.
  if (target.tabId === null) return
  menu.item(t('tasks.addHere'), () => {
    if (stillHere(target)) pageCommands.publish('add-task-here')
  })
  if (selected) {
    menu.separator()
    menu.item(t('editorMenu.copyToDraft'), command('copy-to-draft'))
  }
  if (!view.state.readOnly && selected && cjkSpacePositions(view.state.doc.toString(), view.state.selection.main.from, view.state.selection.main.to).length > 0) {
    menu.item(t('menu.cjkSpacing'), command('cjk-spacing'))
  }
  menu.separator()
  menu.submenu(t('editorMenu.view'), (inner) => viewChoices(inner, target))
}

/** For the English word clicked: its meaning and synonyms; and reading the note aloud from there, or the selection. */
function wordItems(menu: Menu, view: EditorView, selected: boolean): void {
  const word = wordAt(view.state)
  if (word) {
    const shown = word.text.length > 24 ? `${word.text.slice(0, 23)}…` : word.text
    menu.item(t('editorMenu.lookUpWord', { word: shown }), command('look-up'), { accelerator: keys('look-up') })
    menu.item(t('editorMenu.synonymsOf', { word: shown }), command('show-synonyms'), { accelerator: keys('synonyms') })
  }
  menu.item(t(selected ? 'editorMenu.readSelection' : 'editorMenu.readFromHere'), command('read-aloud'), { accelerator: keys('read-aloud') })
}

// ---------------------------------------------------------------------------
// Code and LaTeX
// ---------------------------------------------------------------------------

export interface DocRequest {
  view: EditorView
  original: Text
  target: DocTarget
}

export const docRequests = createChannel<DocRequest>()

function docItem(menu: Menu, view: EditorView): void {
  const original = view.state.doc
  const target = docTarget(view.state)
  if (target) menu.item(t('doc.edit'), () => docRequests.publish({ view, original, target }))
}

interface CellMenu {
  path: string
  item: NotebookMenuTarget
  count: number
  view?: EditorView
  preview?: Element
  edit(): void
  valid(): boolean
  run(action: NotebookAction): void
}

function previewItems(menu: Menu, target: Element, options: CellMenu): void {
  const selection = window.getSelection()
  const body = target.closest('.nb-markdown')
  const text = body?.contains(selection?.anchorNode ?? null) && body.contains(selection?.focusNode ?? null) ? selection?.toString() : ''
  if (text) menu.item(t('codeMenu.copySelection'), () => void navigator.clipboard.writeText(text))
  const link = target.closest<HTMLAnchorElement>('a[href]')
  if (link) {
    const { wikiTarget, wikiHeading } = link.dataset
    const href = wikiTarget === undefined ? link.getAttribute('href') : wikiTarget + (wikiHeading ? '#' + wikiHeading : '')
    if (href) {
      menu.item(t('editorMenu.openLink'), () => link.click())
      menu.item(t('ctx.copyLink'), () => void navigator.clipboard.writeText(href))
    }
  }
  const latex = target.closest<HTMLElement>('[data-cell-latex]')?.dataset.cellLatex
  if (latex) menu.item(t('ctx.copyLatex'), () => void navigator.clipboard.writeText(latex))
  menu.item(t('codeMenu.copyMarkdown'), () => void navigator.clipboard.writeText(options.item.cell!.source))
  if (!options.item.readOnly) menu.item(t('codeMenu.edit'), options.edit)
}

function cellActions(menu: Menu, { item, count, view, run }: CellMenu): void {
  const kind = item.cell!.cell_type
  const index = item.index
  const add = (to: Menu, action: NotebookAction, enabled = true) =>
    to.item(t(action === 'find' ? 'notebook.findInCell' : `langMenu.nb.${action}`), () => run(action), { enabled })
  add(menu, 'run-above', index > 0)
  add(menu, 'run-to-here')
  add(menu, 'run-below')
  menu.separator()
  menu.submenu(t('ctx.insertCell'), (inner) => {
    add(inner, 'insert-code-above')
    add(inner, 'insert-code-below')
    add(inner, 'insert-markdown-above')
    add(inner, 'insert-markdown-below')
  })
  menu.submenu(t('ctx.cellType'), (inner) => {
    add(inner, 'to-code', kind !== 'code')
    add(inner, 'to-markdown', kind !== 'markdown')
    add(inner, 'to-raw', kind !== 'raw')
  })
  add(menu, 'split', !!view)
  add(menu, 'merge-above', index > 0)
  add(menu, 'merge-below', index < count - 1)
  add(menu, 'move-up', index > 0)
  add(menu, 'move-down', index < count - 1)
  menu.separator()
  if (kind === 'code') add(menu, 'clear-cell')
  add(menu, 'delete')
}

/** A gutter goes straight to cell operations. In text, keep them below the actions for the place clicked. */
export function showCellMenu(options: CellMenu): void {
  const { view, preview, item, path, run } = options
  if (!item.cell) return
  const kind = item.cell.cell_type
  const menu = new Menu()
  const readOnly = item.readOnly || view?.state.readOnly
  const state = view?.state
  const valid = (): boolean => options.valid() && (!view || (!!state && view.dom.isConnected && view.state.doc === state.doc &&
    view.state.readOnly === state.readOnly && view.state.selection.eq(state.selection)))
  if (preview) previewItems(menu, preview, options)
  if (view && kind === 'code' && item.language) {
    const code = codeTarget(view, path, item, valid)
    if (code) codeItems(menu, code)
    if (!readOnly && item.language === 'python') docItem(menu, view)
  }
  if (view && kind === 'markdown') {
    if (!blockItems(menu, view, path, valid, item)) {
      if (!readOnly) spelling(menu, view)
      markdownItems(menu, view, 'notebook')
    }
    const mode = view.state.facet(cellStyle)[0]
    if (mode && !readOnly) {
      menu.submenu(t('notebook.cellStyle'), (inner) => {
        for (const choice of EDITING_MODES) {
          const style = editingStyle(choice)
          if (style === choice) inner.item(t(`mode.${choice}`), () => mode.setStyle(style), { checked: mode.style === choice, radio: true })
        }
      })
    }
  }
  if (!readOnly) {
    menu.separator()
    if (!preview && kind !== 'raw') menu.item(t(kind === 'markdown' ? 'codeMenu.render' : 'langMenu.nb.run'), () => run('run'))
    if (view || preview) menu.submenu(t('codeMenu.cells'), (inner) => cellActions(inner, options))
    else cellActions(menu, options)
  }
  menu.item(t('notebook.findInCell'), () => run('find'), { accelerator: keys('find') })
  if (view) {
    menu.separator()
    clipboard(menu, view)
  }
  const items = menu.done()
  if (items.length) void window.stemma.showContextMenu(items).then((id) => {
    if (id && valid()) menu.run(id)
  })
}

function codeMenu(menu: Menu, target: EditorMenuTarget): void {
  const { view, kind } = target
  const { state } = view
  const script = target.script
  const language = kind === 'python' ? 'python' : 'cpp'
  if (!script) menu.item(t('code.references'), () => void findReferences(view), { accelerator: 'Shift+F12' })
  const name = docsNameAt(state, kind === 'java' ? 'java' : language)
  if (name) {
    menu.item(t('editorMenu.lookUp', { name: shortName(name) }), command('docs-lookup'))
  }
  if (target.tabId && !state.readOnly && !script) {
    menu.item(t('code.renameSymbol'), () => renameAtCursor(view), { accelerator: 'F2' })
  }
  if (kind === 'cpp') menu.item(t('native.send'), command('lang:run-selection'))
  if (kind === 'java') menu.item(t('java.send'), command('lang:run-selection'))
  const makeStub = kind === 'cpp' ? doxygenStub : kind === 'java' ? javaDocStub : null
  if (makeStub && !state.readOnly && makeStub(state.doc.toString(), state.selection.main.head)) {
    menu.item(t(kind === 'cpp' ? 'cpp.doxygen' : 'java.docStub'), edit(view, (now) => {
      const stub = makeStub(now.doc.toString(), now.selection.main.head)
      return stub ? { changes: { from: stub.from, insert: stub.insert }, selection: { anchor: stub.cursor }, userEvent: 'input' } : null
    }))
  }
  if (kind === 'python') {
    docItem(menu, view)
    menu.item(t(state.selection.main.empty ? 'editorMenu.runLine' : 'editorMenu.runSelection'), command('lang:run-selection'))
  }
  menu.item(t(script ? 'java.script' : 'editorMenu.runFile'), command('run'), { accelerator: keys('run') })
  if (!script) menu.item(t(kind === 'java' ? 'java.check' : kind === 'python' ? 'langMenu.python.check' : 'langMenu.cpp.check'), command('check'), { accelerator: keys('check') })
  menu.item(t('langMenu.runInTerminal'), command('lang:run-terminal'))
  menu.item(t('langMenu.runWithCommand'), command('lang:run-command'))
  if (target.tabId && !script) {
    menu.item(t('debug.line'), command('lang:debug-line'), { accelerator: keys('debug-line') })
    menu.item(t('debug.toggle'), command('lang:toggle-breakpoint'), { accelerator: keys('toggle-breakpoint') })
    menu.item(t('debug.clear'), command('lang:clear-breakpoints'))
  }
  menu.separator()
  menu.item(t('langMenu.toggleComment'), command('lang:toggle-comment'), { accelerator: keys('toggle-comment') })
  if (!script) menu.item(t(kind === 'java' ? 'java.format' : kind === 'python' ? 'langMenu.format.python' : 'langMenu.format.cpp'), command('format-code'), { accelerator: keys('format-code') })
  if (kind === 'cpp') menu.item(t('langMenu.cpp.switchHeader'), command('lang:switch-header'))
  menu.separator()
  clipboard(menu, view)
}

function latexMenu(menu: Menu, target: EditorMenuTarget): void {
  const { view } = target
  const name = docsNameAt(view.state, 'latex')
  if (name) menu.item(t('editorMenu.texdoc', { name: shortName(name) }), command('docs-lookup'))
  menu.item(t('langMenu.tex.build'), command('run'), { accelerator: keys('tex-build') })
  menu.item(t('langMenu.tex.stop'), command('lang:tex-stop'))
  menu.item(t('langMenu.tex.log'), command('lang:tex-log'))
  menu.item(t('langMenu.tex.sync'), command('lang:tex-sync'), { accelerator: keys('tex-sync') })
  menu.separator()
  const apply = (id: string): (() => void) => edit(view, (state) => applyFormatById(state, id, 'latex'))
  menu.submenu(t('langMenu.tex.environments'), (inner) => {
    for (const id of ['tex.environment', 'tex.itemize', 'tex.enumerate', 'tex.figure', 'tex.table', 'tex.tabular', 'tex.theorem', 'tex.proof']) inner.item(entryLabel(id), apply(id))
  })
  menu.submenu(t('langMenu.tex.references'), (inner) => {
    for (const id of ['tex.label', 'tex.ref', 'tex.eqref', 'tex.cite']) inner.item(entryLabel(id), apply(id))
  })
  const texts = ['tex.bold', 'tex.italic', 'tex.underline', 'tex.emph', 'tex.mono']
  if (!view.state.selection.main.empty) for (const id of texts) menu.item(entryLabel(id), apply(id))
  else menu.submenu(t('editorMenu.format'), (inner) => texts.forEach((id) => inner.item(entryLabel(id), apply(id))))
  menu.item(t('langMenu.toggleComment'), command('lang:toggle-comment'), { accelerator: keys('toggle-comment') })
  menu.separator()
  clipboard(menu, view)
  menu.separator()
  menu.submenu(t('editorMenu.view'), (inner) => viewChoices(inner, target))
}

function clipboard(menu: Menu, view: EditorView): void {
  const selected = view.state.selection.ranges.some((range) => !range.empty)
  if (!view.state.readOnly) menu.role('cut', 'menu.cut', selected)
  menu.role('copy', 'menu.copy', selected)
  if (!view.state.readOnly) menu.role('paste', 'menu.paste')
  menu.separator()
  menu.role('selectAll', 'menu.selectAll')
}

// ---------------------------------------------------------------------------
// How the text is shown
// ---------------------------------------------------------------------------

/** Where the width a note had before Readable was chosen is kept, to go back to it. */
const OTHER_WIDTH_KEY = 'stemma.otherNoteWidth'

/** The width that is not Readable: the one last set, or the full width. */
function otherWidth(current: NoteWidth): number {
  if (typeof current === 'number') {
    localStorage.setItem(OTHER_WIDTH_KEY, String(current))
    return current
  }
  const kept = Number(localStorage.getItem(OTHER_WIDTH_KEY))
  return Number.isFinite(kept) && kept >= 40 && kept <= 100 ? kept : 100
}

/** The two widths to switch between: Readable, and the other one. */
function widths(menu: Menu): void {
  const current = getSettings().noteWidth
  const other = otherWidth(current)
  menu.item(t('editorMenu.readableWidth'), () => void updateSettings({ noteWidth: 'readable' }), {
    radio: true,
    checked: current === 'readable'
  })
  menu.item(
    other >= 100 ? t('editorMenu.fullWidth') : t('editorMenu.percentWidth', { percent: String(other) }),
    () => void updateSettings({ noteWidth: other }),
    { radio: true, checked: current !== 'readable' }
  )
}

function viewChoices(menu: Menu, target: EditorMenuTarget): void {
  const settings = getSettings()
  if (isProse(target.kind)) {
    widths(menu)
    menu.separator()
    if (!target.view.state.readOnly) {
      menu.item(t('menu.focusMode'), () => void updateSettings({ focusMode: !settings.focusMode }), { checked: settings.focusMode })
      menu.item(t('menu.typewriterScroll'), () => void updateSettings({ typewriterScroll: !settings.typewriterScroll }), { checked: settings.typewriterScroll })
      menu.separator()
    }
  }
  if (target.kind === 'markdown' && target.tabId !== null) {
    const tabId = target.tabId
    const mode = modeOf(tabId)
    menu.submenu(t('langMenu.md.mode'), (inner) => {
      for (const choice of EDITING_MODES) {
        inner.item(t(`mode.${choice}`), () => setMode(tabId, choice), { radio: true, checked: mode === choice })
      }
    })
    menu.item(t('editorMenu.lineNumbers'), () => void updateSettings({ noteLineNumbers: !settings.noteLineNumbers }), {
      checked: settings.noteLineNumbers
    })
  }
  if (!target.view.state.readOnly && (target.kind === 'markdown' || target.kind === 'latex')) {
    menu.item(t('langMenu.formatBar'), () => void updateSettings({ formatBar: !settings.formatBar }), {
      checked: settings.formatBar
    })
  }
}

// ---------------------------------------------------------------------------
// Showing it
// ---------------------------------------------------------------------------

/** Suggestions in the menu for a word marked by the spelling or grammar check. */
const MENU_SUGGESTIONS = 6

/**
 * For a right-click on a word marked by the spelling or grammar check, its
 * suggestions first, as in a word processor, then adding it to the
 * dictionary or turning that kind of suggestion off.
 */
function spelling(menu: Menu, view: EditorView): void {
  const { state } = view
  if (!state.selection.main.empty) return
  const marked = spellFindingAt(state, state.selection.main.head)
  if (!marked) return
  const { finding, from, to } = marked
  const suggestions = finding.suggestions.slice(0, MENU_SUGGESTIONS)
  for (const suggestion of suggestions) {
    menu.item(suggestionLabel(suggestion), () => {
      applySuggestion(view, finding, from, to, suggestion)
      view.focus()
    })
  }
  if (suggestions.length === 0) menu.item(t('spell.noSuggestions'), () => undefined, { enabled: false })
  menu.separator()
  if (finding.kind === 'spelling' && finding.rule === 'SpellCheck') {
    const word = finding.text.trim()
    menu.item(t('spell.addWordNamed', { word: shortName(word) }), () => addToDictionary(word))
  } else if (finding.kind !== 'spelling') {
    menu.item(t('spell.ignoreRuleMenu'), () => turnRuleOff(finding.rule))
  }
  menu.separator()
}

/** The menu for a right-click in the editor, with what its items do. */
export function editorMenu(target: EditorMenuTarget): { items: ContextMenuItem[]; choose(id: string | null): void } {
  const menu = new Menu()
  if (!target.beside && (target.kind === 'python' || target.kind === 'cpp' || target.kind === 'java')) spelling(menu, target.view)
  if (target.beside && isProse(target.kind, target.view.state.facet(notePath)())) viewChoices(menu, target)
  else if (target.kind === 'markdown') noteMenu(menu, target)
  else if (target.kind === 'python' || target.kind === 'cpp' || target.kind === 'java') codeMenu(menu, target)
  else if (target.kind === 'latex') latexMenu(menu, target)
  else clipboard(menu, target.view)
  return { items: menu.done(), choose: (id) => menu.run(id) }
}

/** Shows the menu for a right-click in the editor and carries out the item chosen. */
export async function showEditorMenu(target: EditorMenuTarget): Promise<void> {
  const { items, choose } = editorMenu(target)
  if (items.length === 0) return
  const { doc, selection, readOnly } = target.view.state
  const id = await window.stemma.showContextMenu(items)
  const now = target.view.state
  if (id && stillHere(target) && now.doc === doc && now.readOnly === readOnly && now.selection.eq(selection)) choose(id)
}

/**
 * A right-click on the text puts the cursor where it was clicked, unless it
 * was in the selection, so that the menu acts on the place clicked. The
 * browser's own way, which selects a word on macOS, is kept from happening.
 */
export const rightClickPlacesCursor: Extension = EditorView.domEventHandlers({
  mousedown(event, view) {
    const target = event.target as HTMLElement | null
    if (event.button !== 2 || target?.closest('input, textarea, select, .cm-embed-image')) return false
    // Fields of their own inside the text, such as the note's title, keep their own ways.
    const editable = target?.closest('[contenteditable]:not([contenteditable="false"])')
    if (editable && editable !== view.contentDOM) return false
    // A table or formula shown typeset has already put the cursor at the place in its source.
    if (event.defaultPrevented) return true
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
    event.preventDefault()
    if (pos !== null && !view.state.selection.ranges.some((range) => range.from <= pos && pos <= range.to)) {
      view.dispatch({ selection: EditorSelection.cursor(pos), userEvent: 'select.pointer' })
    }
    view.focus()
    return true
  }
})
