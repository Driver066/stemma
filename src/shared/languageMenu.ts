import {
  calloutEntries,
  BACKGROUND_ENTRIES,
  MORE_STYLES,
  CHEMISTRY_ENTRIES,
  LAB_ENTRIES,
  NOTE_CHEMISTRY_ENTRIES,
  C_TEMPLATES,
  CPP_TEMPLATES,
  JAVA_TEMPLATES,
  describeEntry,
  formatEntry,
  PYTHON_TEMPLATES,
  TEXT_COLOR_ENTRIES
} from './formatting'
import type { CodeContext } from './codeMenu'
import { embeddedCodeItems } from './codeMenu'
import type { CellType } from './notebook'
import type { MessageKey, Translate } from './i18n'
import { EDITING_MODES, isReadingMode } from './settings'
import { accelerator, mainKeys, showKeys } from './shortcuts'
import type { EditingMode, Settings } from './settings'

/**
 * The menu that the menu bar shows for the language of the file in front:
 * Python, C, C++, Markdown, LaTeX or Jupyter. The main process builds it from this
 * description; a chosen item sends its command to the page, as the other
 * menus do. Commands that start with `lang:` are the menu's own.
 */

export const MENU_LANGUAGES = ['python', 'c', 'cpp', 'java', 'markdown', 'latex', 'notebook'] as const
export type MenuLanguage = (typeof MENU_LANGUAGES)[number]

/** What the page tells the main process about the file in front. */
export interface MenuContext {
  language: MenuLanguage | null
  /** The editing mode of a note in front. */
  mode: EditingMode | null
  jshellScript?: boolean
  javaNotebook?: boolean
  nativeNotebook?: 'cpp' | 'c'
  unknownKernel?: boolean
  /** Run shortcuts also work on a note's fence, without offering edits to the markers. */
  onRunnableFence?: boolean
  target?: number
  cell?: CellType
  /** Set only inside a writable Markdown cell, independent of the notebook mode. */
  cellStyle?: EditingMode
  code?: CodeContext
}

/** A Python found on this computer. */
export interface PythonChoice {
  path: string
  /** Such as "Python 3.12.4 · conda: physics". */
  label: string
}

export type MenuSpec =
  | {
      kind: 'item'
      command: string
      label: string
      accelerator?: string
      /**
       * The accelerator is only shown: the editor or another menu already
       * answers the keys, so the menu must not take them.
       */
      shownOnly?: boolean
      type?: 'radio' | 'checkbox'
      checked?: boolean
      enabled?: boolean
    }
  | { kind: 'separator' }
  | { kind: 'submenu'; label: string; items: MenuSpec[] }

export interface LanguageMenu {
  label: string
  items: MenuSpec[]
}

export interface MenuInput {
  context: MenuContext
  settings: Settings
  t: Translate
  locale: string
  platform: string
  /** The Pythons found so far, or null while they are being looked for. */
  pythons: PythonChoice[] | null
}

export const MENU_TITLES: Record<MenuLanguage, string> = {
  python: 'Python',
  c: 'C',
  cpp: 'C++',
  java: 'Java',
  markdown: 'Markdown',
  latex: 'LaTeX',
  notebook: 'Jupyter'
}

/**
 * What the Jupyter menu asks the notebook in front to do, as `lang:nb:<action>`.
 * "Here" is the selected cell.
 */
export const NOTEBOOK_ACTIONS = [
  'find',
  'run-next',
  'run',
  'run-insert',
  'run-all',
  'run-above',
  'run-to-here',
  'run-below',
  'interrupt',
  'restart',
  'restart-clear',
  'restart-run-all',
  'choose-kernel',
  'insert-code-above',
  'insert-code-below',
  'insert-markdown-above',
  'insert-markdown-below',
  'to-code',
  'to-markdown',
  'to-raw',
  'split',
  'merge-below',
  'merge-above',
  'move-up',
  'move-down',
  'delete',
  'undo-delete',
  'clear-cell',
  'clear-all',
  'export-python'
] as const
export type NotebookAction = (typeof NOTEBOOK_ACTIONS)[number]

export function isNotebookAction(value: string): value is NotebookAction {
  return (NOTEBOOK_ACTIONS as readonly string[]).includes(value)
}

const SEPARATOR: MenuSpec = { kind: 'separator' }

function item(command: string, label: string, extra: Partial<Extract<MenuSpec, { kind: 'item' }>> = {}): MenuSpec {
  return { kind: 'item', command, label, ...extra }
}

/**
 * An item whose keys, the shortcut `keys` of `shared/shortcuts.ts`, the
 * editor answers itself while it has the focus. On macOS a menu always
 * takes its keys, also from other fields, so there the keys are only named
 * in the label.
 */
function editorItem(command: string, label: string, keys: string, platform: string): MenuSpec {
  if (platform === 'darwin') return item(command, `${label}  (${showKeys(mainKeys(keys, platform), platform)})`)
  return item(command, label, { accelerator: accelerator(keys, platform), shownOnly: true })
}

/** An item whose keys another menu answers already, and that only shows them. */
function shownItem(command: string, label: string, keys: string, platform: string): MenuSpec {
  return item(command, label, { accelerator: accelerator(keys, platform), shownOnly: true })
}

/** What F5 and F6 do for the file in front, named as its own menu names them. */
export function runLabels(language: MenuLanguage | null): { run: MessageKey; check: MessageKey } {
  switch (language) {
    case 'python':
      return { run: 'langMenu.run', check: 'langMenu.python.check' }
    case 'java':
      return { run: 'langMenu.cpp.run', check: 'java.check' }
    case 'c':
    case 'cpp':
      return { run: 'langMenu.cpp.run', check: 'langMenu.cpp.check' }
    case 'markdown':
      return { run: 'editorMenu.runBlock', check: 'run.checkBlock' }
    case 'latex':
      return { run: 'langMenu.tex.build', check: 'menu.checkCode' }
    case 'notebook':
      return { run: 'langMenu.nb.run', check: 'menu.checkCode' }
    default:
      return { run: 'menu.runCode', check: 'menu.checkCode' }
  }
}

/** The aids that the editor gives keys of their own, by the shortcut that names the keys. */
const KEYED_AIDS: Record<string, string> = {
  'md.bold': 'bold',
  'md.italic': 'italic',
  'md.center': 'center',
  'tex.bold': 'bold',
  'tex.italic': 'italic'
}

/** Items that insert aids, with the keys of those that have them. */
function withKeys(specs: MenuSpec[], platform: string): MenuSpec[] {
  return specs.map((spec) => {
    if (spec.kind !== 'item') return spec
    const keys = KEYED_AIDS[spec.command.slice('lang:insert:'.length)]
    return keys ? editorItem(spec.command, spec.label, keys, platform) : spec
  })
}

/** The commands of symbolic math, as the Edit menu and the context menu list them. */
export const SYMBOLIC_COMMANDS: (string | null)[] = [
  'simplify',
  'expand',
  'factor',
  null,
  'diff',
  'integrate',
  'definite',
  'series',
  'solve',
  'analyze',
  null,
  'matrix',
  null,
  'lagrange',
  'hamilton',
  null,
  'minpoly',
  'galois',
  'cayley'
]

/** The matrix commands, in the submenu that the entry `matrix` of SYMBOLIC_COMMANDS stands for. */
export const MATRIX_MENU: (string | null)[] = [
  'inverse',
  'transpose',
  'det',
  'rank',
  'trace',
  null,
  'rref',
  'nullspace',
  'columnspace',
  null,
  'eigen',
  'charpoly',
  'diagonalize',
  'exp'
]

/** The command and the label's key of an entry of SYMBOLIC_COMMANDS: the Cayley table needs no SymPy, and has its own. */
export function symbolicEntry(name: string): { command: string; label: MessageKey } {
  if (name === 'cayley') return { command: 'cayley-table', label: 'menu.cayleyTable' }
  return { command: `symbolic-${name}`, label: `menu.symbolic.${name}` as MessageKey }
}

function symbolicItems(t: Translate, platform: string): MenuSpec[] {
  return SYMBOLIC_COMMANDS.map((name) => {
    if (name === null) return SEPARATOR
    if (name === 'matrix') {
      const items = MATRIX_MENU.map((each) => (each === null ? SEPARATOR : item(symbolicEntry(each).command, t(symbolicEntry(each).label))))
      return { kind: 'submenu', label: t('menu.symbolic.matrix'), items } satisfies MenuSpec
    }
    const entry = symbolicEntry(name)
    const label = t(entry.label)
    return name === 'simplify' ? shownItem('symbolic-simplify', label, 'symbolic-simplify', platform) : item(entry.command, label)
  })
}

/** The aids with these ids, as items that insert them. */
function inserts(ids: readonly (string | null)[], locale: string): MenuSpec[] {
  return ids.map((id) => {
    if (id === null) return SEPARATOR
    const entry = formatEntry(id)
    return item(`lang:insert:${id}`, entry ? describeEntry(entry, locale) : id)
  })
}

/** The last -std option is the one the compiler uses. */
export function compilerStandard(flags: string): string | null {
  return [...flags.matchAll(/(?:^|\s)-std=(\S+)/g)].at(-1)?.[1] ?? null
}

/** The compiler options with another standard. */
export function withCompilerStandard(flags: string, standard: string): string {
  const option = `-std=${standard}`
  if (compilerStandard(flags)) return flags.replace(/(^|\s)-std=\S+/g, `$1${option}`)
  return `${option} ${flags}`.trim()
}

export const COMPILER_STANDARDS: Record<'c' | 'cpp', readonly string[]> = {
  c: ['c99', 'c11', 'c17', 'c23'],
  cpp: ['c++11', 'c++14', 'c++17', 'c++20', 'c++23']
}

function pythonMenu({ t, locale, settings, pythons, platform }: MenuInput): MenuSpec[] {
  const labels = runLabels('python')
  const chosen = settings.pythonPath.trim()
  const interpreters: MenuSpec[] = [
    item('lang:python:', t('langMenu.python.auto'), { type: 'radio', checked: chosen === '' }),
    ...(pythons === null
      ? [item('lang:none', t('langMenu.python.searching'), { enabled: false })]
      : pythons.map((python) =>
          item(`lang:python:${python.path}`, python.label, { type: 'radio', checked: python.path === chosen })
        )),
    // A Python set by hand that was not found among them still shows as chosen.
    ...(chosen && pythons !== null && !pythons.some((python) => python.path === chosen)
      ? [item(`lang:python:${chosen}`, chosen, { type: 'radio', checked: true })]
      : []),
    SEPARATOR,
    item('lang:python-refresh', t('langMenu.python.refresh')),
    item('settings', t('langMenu.python.choose'))
  ]
  return [
    shownItem('run', t(labels.run), 'run', platform),
    item('lang:run-terminal', t('langMenu.runInTerminal')),
    item('lang:run-command', t('langMenu.runWithCommand')),
    editorItem('lang:debug-line', t('debug.line'), 'debug-line', platform),
    editorItem('lang:toggle-breakpoint', t('debug.toggle'), 'toggle-breakpoint', platform),
    item('lang:clear-breakpoints', t('debug.clear')),
    item('lang:python-interactive', t('langMenu.python.interactive')),
    item('lang:run-selection', t('langMenu.python.runSelection')),
    item('lang:python-choose-session', t('langMenu.python.chooseSession')),
    item('lang:pytest', t('langMenu.python.pytest')),
    shownItem('check', t(labels.check), 'check', platform),
    shownItem('stop-run', t('langMenu.stop'), 'stop-run', platform),
    SEPARATOR,
    { kind: 'submenu', label: t('langMenu.python.interpreter'), items: interpreters },
    item('lang:python-repl', t('langMenu.python.repl')),
    item('lang:pip-install', t('langMenu.python.pip')),
    SEPARATOR,
    shownItem('format-code', t('langMenu.format.python'), 'format-code', platform),
    editorItem('lang:toggle-comment', t('langMenu.toggleComment'), 'toggle-comment', platform),
    { kind: 'submenu', label: t('langMenu.insertCode'), items: inserts(PYTHON_TEMPLATES, locale) },
    SEPARATOR,
    {
      kind: 'submenu',
      label: t('langMenu.docs'),
      items: [
        item('docs-lookup', t('langMenu.python.docsLookup')),
        item('docs-open', t('langMenu.python.docsOpen')),
        item('lang:open-url:https://docs.python.org/3/library/index.html', t('langMenu.python.docsLibrary')),
        item('lang:open-url:https://numpy.org/doc/stable/reference/index.html', t('langMenu.python.docsNumpy'))
      ]
    }
  ]
}

function javaMenu({ t, locale, platform, context: { jshellScript } }: MenuInput): MenuSpec[] {
  const labels = runLabels('java')
  return [
    shownItem('run', t(jshellScript ? 'java.script' : labels.run), 'run', platform),
    item('lang:run-terminal', t(jshellScript ? 'langMenu.runInTerminal' : 'langMenu.cpp.runInTerminal')),
    item('lang:run-command', t('langMenu.runWithCommand')),
    ...jshellScript ? [] : [
      editorItem('lang:debug-line', t('debug.line'), 'debug-line', platform),
      editorItem('lang:toggle-breakpoint', t('debug.toggle'), 'toggle-breakpoint', platform),
      item('lang:clear-breakpoints', t('debug.clear')),
      shownItem('check', t(labels.check), 'check', platform),
    ],
    shownItem('stop-run', t('langMenu.stop'), 'stop-run', platform),
    SEPARATOR,
    item('lang:jshell', t('java.shell')),
    item('lang:run-selection', t('java.send')),
    SEPARATOR,
    item('lang:java-jdk', t('java.choose')),
    item('settings', t('java.classpath')),
    ...jshellScript ? [] : [shownItem('format-code', t('java.format'), 'format-code', platform)],
    SEPARATOR,
    editorItem('lang:toggle-comment', t('langMenu.toggleComment'), 'toggle-comment', platform),
    { kind: 'submenu', label: t('langMenu.insertCode'), items: inserts(JAVA_TEMPLATES, locale) },
    SEPARATOR,
    item('docs-lookup', t('java.lookup')),
    item('docs-open', t('docs.java'))
  ]
}

function compilerMenu(language: 'c' | 'cpp', { t, locale, settings, platform }: MenuInput): MenuSpec[] {
  const labels = runLabels(language)
  const isC = language === 'c'
  const standard = compilerStandard(isC ? settings.cFlags : settings.cppFlags)
  return [
    shownItem('run', t(labels.run), 'run', platform),
    item('lang:run-terminal', t('langMenu.cpp.runInTerminal')),
    item('lang:run-command', t('langMenu.runWithCommand')),
    editorItem('lang:debug-line', t('debug.line'), 'debug-line', platform),
    editorItem('lang:toggle-breakpoint', t('debug.toggle'), 'toggle-breakpoint', platform),
    item('lang:clear-breakpoints', t('debug.clear')),
    item('lang:native-open', t('native.open')),
    item('lang:run-selection', t('native.send')),
    item('lang:native-choose', t('native.choose')),
    item('lang:native-restart', t('native.restart')),
    platform === 'win32'
      ? item('lang:run-debug', t('langMenu.cpp.debug'))
      : item('lang:run-sanitize', t('langMenu.cpp.sanitize')),
    shownItem('check', t(labels.check), 'check', platform),
    shownItem('stop-run', t('langMenu.stop'), 'stop-run', platform),
    SEPARATOR,
    {
      kind: 'submenu',
      label: t(isC ? 'langMenu.c.standard' : 'langMenu.cpp.standard'),
      items: COMPILER_STANDARDS[language].map((option) =>
        item(`lang:std:${option}`, option.toUpperCase(), { type: 'radio', checked: standard === option })
      )
    },
    item('settings', t('langMenu.cpp.compiler')),
    SEPARATOR,
    shownItem('format-code', t('langMenu.format.cpp'), 'format-code', platform),
    editorItem('lang:toggle-comment', t('langMenu.toggleComment'), 'toggle-comment', platform),
    item('lang:switch-header', t('langMenu.cpp.switchHeader')),
    { kind: 'submenu', label: t('langMenu.insertCode'), items: inserts(isC ? C_TEMPLATES : CPP_TEMPLATES, locale) },
    SEPARATOR,
    {
      kind: 'submenu',
      label: t('langMenu.docs'),
      items: [
        item('docs-lookup', t('langMenu.cpp.docsLookup')),
        item('docs-open', t(isC ? 'langMenu.c.docsOpen' : 'langMenu.cpp.docsOpen')),
        item(`lang:open-url:https://en.cppreference.com/w/${language}/header`, t('langMenu.cpp.docsHeaders')),
        isC
          ? item('lang:open-url:https://en.cppreference.com/w/c/io', t('langMenu.c.docsIO'))
          : item('lang:open-url:https://en.cppreference.com/w/cpp/algorithm', t('langMenu.cpp.docsAlgorithms'))
      ]
    }
  ]
}

function markdownEditingItems({ t, locale, settings, platform, context }: MenuInput): MenuSpec[] {
  return [
    {
      kind: 'submenu',
      label: t('langMenu.md.format'),
      items: [
        ...withKeys(inserts(['md.bold', 'md.italic', 'md.underline', 'md.strike', 'md.highlight', 'md.code'], locale), platform),
        { kind: 'submenu', label: t('editorMenu.textColor'), items: inserts([...TEXT_COLOR_ENTRIES, null, 'md.color.none'], locale) },
        { kind: 'submenu', label: t('editorMenu.background'), items: inserts([...BACKGROUND_ENTRIES, null, 'md.background.none'], locale) },
        { kind: 'submenu', label: t('editorMenu.moreStyles'), items: inserts(MORE_STYLES.filter((id) => id !== 'md.strike'), locale) },
        ...withKeys(inserts(['md.center', null, 'md.link', 'md.wikilink', 'md.embed', 'md.footnote', 'md.inlineFootnote', 'md.break', 'md.blockId', 'md.anchor'], locale), platform)
      ]
    },
    {
      kind: 'submenu',
      label: t('langMenu.md.heading'),
      items: [
        ...inserts(['md.paragraph', null], locale),
        ...[1, 2, 3, 4, 5, 6].map((level) => {
          const entry = formatEntry(`md.h${level}`)
          return item(`lang:insert:md.h${level}`, entry ? describeEntry(entry, locale) : `H${level}`, {
            accelerator: accelerator('heading', platform, level)
          })
        })
      ]
    },
    {
      kind: 'submenu',
      label: t('langMenu.md.lists'),
      items: inserts(['md.bullet', 'md.ordered', 'md.task', 'md.quote'], locale)
    },
    {
      kind: 'submenu',
      label: 'Callout',
      items: inserts(calloutEntries(settings.calloutTypes), locale)
    },
    {
      kind: 'submenu',
      label: t(context.language === 'notebook' ? 'editorMenu.insert' : 'langMenu.md.blocks'),
      items: inserts(['md.codeblock', 'md.codeblock.python', 'md.codeblock.cpp', 'md.codeblock.java', null, 'md.table', 'md.hr', null, 'md.drawing'], locale)
    },
    {
      kind: 'submenu',
      label: t('langMenu.md.table'),
      items: [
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
      ].map((change) => (change === null ? SEPARATOR : item(`lang:table:${change}`, t(`langMenu.md.table.${change}` as MessageKey))))
    },
    {
      kind: 'submenu',
      label: t('langMenu.math'),
      items: [
        ...inserts(
          ['md.inlineMath', 'md.blockMath', null, 'math.frac', 'math.sqrt', 'math.sum', 'math.int', 'math.lim', 'math.deriv', 'math.partial', null, 'math.pmatrix', 'math.cases', 'math.aligned'],
          locale
        ),
        SEPARATOR,
        // Working with math the note has, the same items as in the Edit menu, which answers their keys.
        shownItem('evaluate-math', t('menu.evaluateMath'), 'evaluate-math', platform),
        item('toggle-sigfigs', t('menu.sigfigs')),
        { kind: 'submenu', label: t('menu.symbolic'), items: symbolicItems(t, platform) },
        shownItem('plot-math', t('menu.plotMath'), 'plot-math', platform),
        SEPARATOR,
        shownItem('formulas', t('menu.formulas'), 'formulas', platform)
      ]
    },
    { kind: 'submenu', label: t('langMenu.chemistry'), items: inserts(NOTE_CHEMISTRY_ENTRIES, locale) },
    { kind: 'submenu', label: t('lab.menu'), items: inserts(LAB_ENTRIES, locale) },
    item('insert-template', t('menu.insertTemplate')),
    item('cjk-spacing', t('menu.cjkSpacing')),
    SEPARATOR
  ]
}

function markdownMenu(input: MenuInput): MenuSpec[] {
  const { t, settings, context } = input
  const reading = context.mode !== null && isReadingMode(context.mode)
  return [
    ...(reading ? [] : markdownEditingItems(input)),
    {
      kind: 'submenu',
      label: t('langMenu.md.mode'),
      items: EDITING_MODES.map((mode) =>
        item(`lang:mode:${mode}`, t(`mode.${mode}`), { type: 'radio', checked: context.mode === mode })
      )
    },
    ...(reading ? [] : [item('lang:toggle-format-bar', t('langMenu.formatBar'), { type: 'checkbox', checked: settings.formatBar })]),
    SEPARATOR,
    item('export-pdf', t('menu.exportPdf')),
    item('export-word', t('menu.exportWord')),
    item('export-tex', t('menu.exportTex')),
    item('export-tex-build', t('menu.exportTexBuild')),
    item('export-notebook', t('menu.exportNotebook')),
    SEPARATOR,
    {
      kind: 'submenu',
      label: t('langMenu.docs'),
      items: [
        item('lang:docs-open', t('langMenu.md.docsOpen')),
        item('lang:open-url:https://help.obsidian.md/Editing+and+formatting/Callouts', t('langMenu.md.docsCallouts')),
        item('lang:open-url:https://katex.org/docs/supported', t('langMenu.md.docsKatex'))
      ]
    }
  ]
}

function latexMenu({ t, locale, settings, platform }: MenuInput): MenuSpec[] {
  const engine = settings.texTool === 'tectonic' ? 'tectonic' : settings.texEngine
  const engines: [string, string][] = [
    ['pdflatex', 'pdfLaTeX'],
    ['xelatex', 'XeLaTeX'],
    ['lualatex', 'LuaLaTeX'],
    ['tectonic', 'Tectonic']
  ]
  return [
    editorItem('run', t('langMenu.tex.build'), 'tex-build', platform),
    {
      kind: 'submenu',
      label: t('langMenu.tex.engine'),
      items: engines.map(([id, name]) => item(`lang:tex-engine:${id}`, name, { type: 'radio', checked: engine === id }))
    },
    item('lang:tex-build-on-save', t('langMenu.tex.buildOnSave'), { type: 'checkbox', checked: settings.texBuildOnSave }),
    item('lang:tex-stop', t('langMenu.tex.stop')),
    editorItem('lang:tex-sync', t('langMenu.tex.sync'), 'tex-sync', platform),
    item('lang:tex-log', t('langMenu.tex.log')),
    SEPARATOR,
    {
      kind: 'submenu',
      label: t('langMenu.tex.text'),
      items: withKeys(inserts(['tex.bold', 'tex.italic', 'tex.underline', 'tex.emph', 'tex.mono', 'tex.smallcaps', null, 'tex.footnote', 'tex.href', 'tex.newline', 'tex.newpage'], locale), platform)
    },
    {
      kind: 'submenu',
      label: t('langMenu.tex.sections'),
      items: inserts(['tex.part', 'tex.chapter', 'tex.section', 'tex.subsection', 'tex.subsubsection', 'tex.paragraph'], locale)
    },
    {
      kind: 'submenu',
      label: t('langMenu.tex.environments'),
      items: inserts(
        ['tex.environment', null, 'tex.itemize', 'tex.enumerate', 'tex.description', 'tex.item', null, 'tex.figure', 'tex.table', 'tex.tabular', 'tex.includegraphics', null, 'tex.center', 'tex.minipage', 'tex.theorem', 'tex.proof', 'tex.verbatim', 'tex.frame'],
        locale
      )
    },
    {
      kind: 'submenu',
      label: t('langMenu.math'),
      items: inserts(
        ['tex.inlineMath', 'tex.displayMath', 'tex.equation', 'tex.equationStar', 'tex.align', 'tex.alignStar', 'tex.gather', null, 'math.frac', 'math.sqrt', 'math.sum', 'math.int', 'math.lim', 'math.deriv', 'math.partial', null, 'math.pmatrix', 'math.cases'],
        locale
      )
    },
    { kind: 'submenu', label: t('langMenu.chemistry'), items: inserts(CHEMISTRY_ENTRIES, locale) },
    {
      kind: 'submenu',
      label: t('langMenu.tex.references'),
      items: inserts(['tex.label', 'tex.ref', 'tex.eqref', 'tex.cite'], locale)
    },
    {
      kind: 'submenu',
      label: t('langMenu.tex.templates'),
      items: inserts(['tex.template.article', 'tex.template.ctex', 'tex.template.homework', 'tex.template.beamer'], locale)
    },
    editorItem('lang:toggle-comment', t('langMenu.toggleComment'), 'toggle-comment', platform),
    item('lang:toggle-format-bar', t('langMenu.formatBar'), { type: 'checkbox', checked: settings.formatBar }),
    SEPARATOR,
    {
      kind: 'submenu',
      label: t('langMenu.docs'),
      items: [
        item('docs-lookup', t('langMenu.tex.docsLookup')),
        item('lang:texdoc:symbols-a4', t('langMenu.tex.docsSymbols')),
        item(`lang:texdoc:${locale.startsWith('zh') ? 'lshort-zh-cn' : 'lshort'}`, t('langMenu.tex.docsLshort')),
        item('lang:docs-open', t('langMenu.tex.docsOpen'))
      ]
    }
  ]
}

/**
 * An item whose keys only work in a notebook's command mode, single letters
 * that no menu may take: they are named in the label, on every system.
 */
function commandModeItem(command: string, label: string, keys: string, platform: string): MenuSpec {
  return item(command, `${label}  (${showKeys(mainKeys(keys, platform), platform)})`)
}

function notebookMenu({ t, platform, context }: MenuInput): MenuSpec[] {
  const nb = (action: NotebookAction): string => `lang:nb:${action}`
  const label = (action: NotebookAction): string => action === 'run' && context.cell === 'markdown'
    ? t('codeMenu.render') : t(`langMenu.nb.${action}` as MessageKey)
  const readOnly = context.mode !== null && isReadingMode(context.mode)
  const modes: MenuSpec = {
    kind: 'submenu', label: t('codeMenu.mode'),
    items: EDITING_MODES.map((mode) => item('lang:mode:' + mode, t(`mode.${mode}`), { type: 'radio', checked: context.mode === mode }))
  }
  const interrupt = commandModeItem(nb('interrupt'), label('interrupt'), 'cell-interrupt', platform)
  const find = editorItem(nb('find'), t('notebook.findInCell'), 'find', platform)
  const docs: MenuSpec = {
    kind: 'submenu',
    label: t('langMenu.docs'),
    items: [
      ...(context.unknownKernel ? [] : context.nativeNotebook ? [
        item('docs-lookup', t('langMenu.cpp.docsLookup')),
        item('docs-open', t(context.nativeNotebook === 'c' ? 'langMenu.c.docsOpen' : 'langMenu.cpp.docsOpen'))
      ] : context.javaNotebook ? [
        item('docs-lookup', t('java.lookup')),
        item('docs-open', t('docs.java'))
      ] : [
        item('docs-lookup', t('langMenu.python.docsLookup')),
        item('docs-open', t('langMenu.python.docsOpen')),
        item('lang:open-url:https://docs.python.org/3/library/index.html', t('langMenu.python.docsLibrary')),
        item('lang:open-url:https://numpy.org/doc/stable/reference/index.html', t('langMenu.python.docsNumpy'))
      ]).filter((entry) => entry.kind !== 'item' || entry.command !== 'docs-lookup' || context.mode === null ||
        (context.code?.scope === 'cell' && context.code.symbol)),
      item('lang:open-url:https://jupyterlab.readthedocs.io/en/stable/user/notebook.html', t('langMenu.nb.docsJupyter'))
    ]
  }
  if (readOnly) return [find, interrupt, SEPARATOR, modes, docs]
  return [
    editorItem(nb('run-next'), label('run-next'), 'cell-run-next', platform),
    ...(context.cell === 'raw' ? [] : [shownItem(nb('run'), label('run'), 'run', platform)]),
    editorItem(nb('run-insert'), label('run-insert'), 'cell-run-insert', platform),
    SEPARATOR,
    item(nb('run-all'), label('run-all')),
    item(nb('run-above'), label('run-above')),
    item(nb('run-to-here'), label('run-to-here')),
    item(nb('run-below'), label('run-below')),
    SEPARATOR,
    interrupt,
    commandModeItem(nb('restart'), label('restart'), 'cell-restart', platform),
    item(nb('restart-clear'), label('restart-clear')),
    item(nb('restart-run-all'), label('restart-run-all')),
    item(nb('choose-kernel'), label('choose-kernel')),
    SEPARATOR,
    {
      kind: 'submenu',
      label: t('langMenu.nb.cells'),
      items: [
        commandModeItem(nb('insert-code-above'), label('insert-code-above'), 'cell-above', platform),
        commandModeItem(nb('insert-code-below'), label('insert-code-below'), 'cell-below', platform),
        item(nb('insert-markdown-above'), label('insert-markdown-above')),
        item(nb('insert-markdown-below'), label('insert-markdown-below')),
        SEPARATOR,
        commandModeItem(nb('to-code'), label('to-code'), 'cell-code', platform),
        commandModeItem(nb('to-markdown'), label('to-markdown'), 'cell-markdown', platform),
        commandModeItem(nb('to-raw'), label('to-raw'), 'cell-raw', platform),
        SEPARATOR,
        editorItem(nb('split'), label('split'), 'cell-split', platform),
        commandModeItem(nb('merge-below'), label('merge-below'), 'cell-merge', platform),
        item(nb('merge-above'), label('merge-above')),
        SEPARATOR,
        item(nb('move-up'), label('move-up')),
        item(nb('move-down'), label('move-down')),
        SEPARATOR,
        commandModeItem(nb('delete'), label('delete'), 'cell-delete', platform),
        commandModeItem(nb('undo-delete'), label('undo-delete'), 'cell-undo-delete', platform)
      ]
    },
    ...(context.cell && context.cell !== 'code' ? [] : [item(nb('clear-cell'), label('clear-cell'))]),
    item(nb('clear-all'), label('clear-all')),
    SEPARATOR,
    ...(context.unknownKernel ? [] : [item(nb('export-python'), context.nativeNotebook ? t('notebook.nativeSource') : label('export-python')), SEPARATOR]),
    find,
    modes,
    docs
  ]
}

/** Only the operations which can be applied to the editor of one cell. */
function cellMarkdownMenu(input: MenuInput): MenuSpec[] {
  const { t, context } = input
  const filter = (specs: MenuSpec[]): MenuSpec[] => {
    const result: MenuSpec[] = []
    for (const spec of specs) {
      if (spec.kind === 'separator') {
        if (result.length && result.at(-1)?.kind !== 'separator') result.push(spec)
      } else if (spec.kind === 'submenu') {
        const items = filter(spec.items)
        if (items.length) result.push({ ...spec, items })
      } else if (spec.command === 'formulas' || (/^lang:(insert|table):/.test(spec.command) && !['lang:insert:md.drawing', 'lang:insert:chem.structure'].includes(spec.command))) {
        result.push(spec)
      }
    }
    if (result.at(-1)?.kind === 'separator') result.pop()
    return result
  }
  const items = filter(markdownEditingItems(input))
  items.push(SEPARATOR, {
    kind: 'submenu', label: t('notebook.cellStyle'),
    items: EDITING_MODES.filter((mode) => !isReadingMode(mode)).map((mode) =>
      item('lang:cell-style:' + mode, t(`mode.${mode}`), { type: 'radio', checked: context.cellStyle === mode }))
  })
  return items
}

/** One document menu, then any active cell and code-language menus in nesting order. */
export function languageMenus(input: MenuInput): LanguageMenu[] {
  const first = languageMenu(input)
  if (!first) return []
  const menus = [first]
  const { context, t, platform } = input
  if (context.cellStyle) menus.push({ label: MENU_TITLES.markdown, items: cellMarkdownMenu(input) })
  if (context.code) {
    const items = embeddedCodeItems(context.code, t, platform)
    if (items.length) menus.push({ label: MENU_TITLES[context.code.language], items })
  }
  return menus
}

/** The menu for the language of the file in front, or null if it has none. */
export function languageMenu(input: MenuInput): LanguageMenu | null {
  const { language } = input.context
  if (language === null) return null
  const tools = [SEPARATOR, item('check-environment', input.t('menu.checkEnvironment'))]
  if (language === 'java') return { label: MENU_TITLES.java, items: [...javaMenu(input), ...tools] }
  const items =
    language === 'python'
      ? pythonMenu(input)
      : language === 'cpp' || language === 'c'
        ? compilerMenu(language, input)
        : language === 'markdown'
          ? markdownMenu(input)
          : language === 'notebook'
            ? notebookMenu(input)
            : latexMenu(input)
  if (language !== 'markdown' && language !== 'latex' && !(language === 'notebook' && input.context.mode && isReadingMode(input.context.mode))) items.push(...tools)
  return { label: MENU_TITLES[language], items }
}
