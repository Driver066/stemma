import {
  acceptCompletion,
  autocompletion,
  completeAnyWord,
  completeFromList,
  completionStatus,
  ifNotIn,
  pickedCompletion,
  startCompletion
} from '@codemirror/autocomplete'
import type { Completion, CompletionContext, CompletionResult, CompletionSource } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { EditorState, Prec } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { codeBlockAt } from './codeRun'
import { rankedSource, rankingSupport, serverResults } from './completionRanking'
import { notePath } from './notePath'
import { serverSuggestions } from './languageServer'
import { noteCodeIntelligence } from './codeIntelligence'
import { embeddedSuggestions } from './embeddedCode'
import type { FileKind } from './languages'
import { contextAt } from './snippets/context'
import { LATEX_COMMANDS } from './snippets/latexCommands'
import { linePrefix } from './snippets/mathKeys'
import { referenceCompletion } from './referenceCompletion'
import { commandSample, listAfterSubscript, mathSampleColumn, SUBSCRIPT_VALID, subscriptBefore, usedSymbolOptions, userMacroOptions, withSample } from './mathCompletion'
import { insertExpansion, moveStop, tabstopField, tabstopTheme } from './snippets/tabstops'
import { parseTemplate } from './snippets/template'

/**
 * Completion as you type: names in Python and C++ code, in files and in a
 * note's code blocks, and LaTeX commands after a backslash in math and in
 * LaTeX files. Enter takes the highlighted suggestion; in code files Tab
 * does too, as in VS Code.
 */

const words = (text: string): string[] => text.trim().split(/\s+/)

// ---------------------------------------------------------------- LaTeX

/** Commands that take arguments, with where the cursor goes, as in a snippet. */
const LATEX_TEMPLATES: Record<string, string> = {
  frac: '\\frac{$0}{$1}$2',
  dfrac: '\\dfrac{$0}{$1}$2',
  tfrac: '\\tfrac{$0}{$1}$2',
  cfrac: '\\cfrac{$0}{$1}$2',
  binom: '\\binom{$0}{$1}$2',
  dbinom: '\\dbinom{$0}{$1}$2',
  sqrt: '\\sqrt{$0}$1',
  begin: '\\begin{$0}\n$1\n\\end{$0}$2',
  overset: '\\overset{$0}{$1}$2',
  underset: '\\underset{$0}{$1}$2',
  stackrel: '\\stackrel{$0}{$1}$2',
  xrightarrow: '\\xrightarrow{$0}$1',
  xleftarrow: '\\xleftarrow{$0}$1'
}

/** Commands with one argument in braces. */
const ONE_ARGUMENT = words(`
  text textbf textit textrm textsf texttt textnormal mathrm mathbf mathit mathsf mathtt mathbb
  mathcal mathfrak mathscr boldsymbol bm operatorname hat widehat bar overline underline vec
  overrightarrow overleftarrow tilde widetilde dot ddot dddot check breve acute grave mathring
  overbrace underbrace boxed cancel bcancel xcancel sout phantom hphantom vphantom label tag
  color pmod textcolor
`)

/** The commands of a LaTeX document, outside its math, that KaTeX does not know. */
const DOCUMENT_COMMANDS = words(`
  documentclass usepackage title author date maketitle tableofcontents part chapter section
  subsection subsubsection paragraph item emph ref eqref cite caption includegraphics footnote
  url href input include newcommand renewcommand centering hline newpage clearpage noindent
  bibliography bibliographystyle appendix
`)

/** Of those, the ones with one argument in braces. */
const DOCUMENT_ONE_ARGUMENT = words(`
  documentclass usepackage title author date part chapter section subsection subsubsection
  paragraph emph ref eqref cite caption includegraphics footnote url input include
  bibliography bibliographystyle
`)

/** The commands a student writes most, put first among equal matches. */
const COMMON = new Set(
  words(`
  frac dfrac sqrt sum prod int iint iiint oint lim limits infty partial nabla cdot cdots ldots
  times div pm mp leq geq neq approx equiv sim propto to mapsto rightarrow Rightarrow
  leftrightarrow Leftrightarrow implies iff in notin subset subseteq cup cap emptyset forall
  exists alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu
  nu xi pi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma
  Phi Psi Omega sin cos tan sec csc cot arcsin arccos arctan sinh cosh tanh log ln exp det max
  min sup inf hat bar vec dot ddot tilde overline underline mathbb mathbf mathrm mathcal text
  left right big Big langle rangle lfloor rfloor lceil rceil quad qquad begin end binom
  operatorname boldsymbol ell hbar Re Im circ angle perp parallel deg prime dagger otimes oplus
  `)
)

/** KaTeX's own color names, such as `blueA`, which are rarely wanted. */
const KATEX_COLOR = /^(?:blue|gold|gray|green|grey|kaBlue|kaGreen|maroon|mint|orange|pink|purple|red|teal|yellow)[A-Z]$/

function latexOption(name: string, math = true): Completion {
  const takesOne = ONE_ARGUMENT.includes(name) || DOCUMENT_ONE_ARGUMENT.includes(name)
  const template = LATEX_TEMPLATES[name] ?? (takesOne ? `\\${name}{$0}$1` : null)
  const option: Completion = {
    label: '\\' + name,
    type: template ? 'function' : 'keyword',
    boost: COMMON.has(name) ? 2 : KATEX_COLOR.test(name) ? -10 : 0,
    apply: template ? templateApply(template) : undefined
  }
  return math ? withSample(option, commandSample(name, template)) : option
}

/** Inserts `template` as a snippet in place of what is typed. */
function templateApply(template: string): Completion['apply'] {
  return (view, completion, from, to) => applyTemplate(view, completion, from, to, template)
}

function applyTemplate(view: EditorView, completion: Completion, from: number, to: number, template: string): void {
  const prefix = template.includes('\n') ? linePrefix(view.state, from) : ''
  const text = prefix ? template.replaceAll('\n', '\n' + prefix) : template
  view.dispatch({
    ...insertExpansion(view.state, from, to, parseTemplate(text)),
    annotations: pickedCompletion.of(completion)
  })
}

let mathOptions: Completion[] | null = null
let documentOptions: Completion[] | null = null

/** The commands of math, built the first time they are needed. */
function allMathOptions(): Completion[] {
  mathOptions ??= LATEX_COMMANDS.map((name) => latexOption(name))
  return mathOptions
}

/** The commands of math and those of a document. */
function allDocumentOptions(): Completion[] {
  const known = new Set(LATEX_COMMANDS)
  documentOptions ??= [...allMathOptions(), ...DOCUMENT_COMMANDS.filter((name) => !known.has(name)).map((name) => latexOption(name, false))]
  return documentOptions
}

/** The command being typed before the cursor, from its backslash. */
function latexCommandBefore(context: CompletionContext, options: () => Completion[]): CompletionResult | null {
  const typed = context.matchBefore(/\\[A-Za-z]*$/)
  if (!typed) return null
  // `\\` is a line break, not the start of a command.
  if (typed.from > 0 && context.state.sliceDoc(typed.from - 1, typed.from) === '\\') return null
  // A bare backslash shows the list only when asked for, as with Ctrl-Space.
  if (typed.to - typed.from < 2 && !context.explicit) return null
  return { from: typed.from, options: options(), validFor: /^\\[A-Za-z]*$/ }
}

/** The commands of math with the user's own from the settings, which take the place of any they redefine. */
function mathWithMacros(): Completion[] {
  const macros = userMacroOptions(templateApply)
  if (macros.length === 0) return allMathOptions()
  const own = new Set(macros.map((macro) => macro.label))
  return [...macros, ...allMathOptions().filter((option) => !own.has(option.label))]
}

/**
 * Inside the math of a note: LaTeX commands, with the user's own, after a
 * backslash; and the symbols with subscripts the note already uses, both
 * there and after a subscript is begun, as `v_` or `\omega_`.
 */
export function noteMathCompletion(context: CompletionContext): CompletionResult | null {
  const near = context.state.sliceDoc(Math.max(0, context.pos - 40), context.pos)
  if (!near.includes('\\') && !near.includes('_')) return null
  if (contextAt(context.state, context.pos, 'typing').math === null) return null
  const subscript = subscriptBefore(context)
  if (subscript) {
    const options = usedSymbolOptions(context.state, context.pos, subscript.head)
    return options.length > 0 ? { from: subscript.from, options, validFor: SUBSCRIPT_VALID } : null
  }
  return latexCommandBefore(context, () => [...mathWithMacros(), ...usedSymbolOptions(context.state, context.pos, '\\')])
}

/** LaTeX commands anywhere in a LaTeX file but its comments. */
export function latexFileCompletion(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(0, context.pos - line.from)
  if (/(^|[^\\])%/.test(before)) return null
  return latexCommandBefore(context, allDocumentOptions)
}

// ---------------------------------------------------------------- Python

const PYTHON_KEYWORDS = words(`
  and as assert async await break continue del elif else except finally global in is lambda
  nonlocal not or pass raise return with yield
`).map((label) => ({ label, type: 'keyword' }))

const PYTHON_MODULES = words(`
  math cmath random statistics fractions decimal itertools functools collections os sys re
  json csv time datetime pathlib typing dataclasses copy heapq bisect string numpy scipy sympy
  matplotlib pandas
`).map((label) => ({ label, type: 'namespace' }))

/** The parts of a few modules that most scripts in science and maths use. */
const PYTHON_MEMBERS: Record<string, string> = {
  math: `pi e tau inf nan sqrt isqrt exp log log2 log10 log1p pow sin cos tan asin acos atan atan2
    sinh cosh tanh asinh acosh atanh degrees radians hypot dist floor ceil trunc fabs factorial
    comb perm gcd lcm isclose isfinite isinf isnan fsum prod copysign fmod modf`,
  cmath: `pi e tau inf nan sqrt exp log log10 phase polar rect sin cos tan isclose`,
  random: `random randint randrange uniform choice choices sample shuffle seed gauss normalvariate`,
  statistics: `mean median mode stdev pstdev variance pvariance quantiles fmean geometric_mean harmonic_mean`
}

const PYTHON_CONSTANTS = new Set(words('pi e tau inf nan'))

const javaNames = completeFromList([
  ...words('abstract assert boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public record return short static super switch synchronized this throw throws try var void while true false null').map((label) => ({ label, type: 'keyword' })),
  ...words('String System Scanner Math Integer Double Arrays Object List ArrayList Map HashMap Set HashSet Exception StringBuilder').map((label) => ({ label, type: 'class' })),
  ...words('out println print printf main args length size nextInt nextLine').map((label) => ({ label }))
])
const javaMembers = new Map([
  ['Math', 'abs ceil floor round min max pow sqrt cbrt hypot sin cos tan exp log log10 random toDegrees toRadians PI E'],
  ['String', 'valueOf format join copyValueOf'],
  ['stringValue', 'length charAt substring contains startsWith endsWith trim strip isEmpty equals equalsIgnoreCase split indexOf replace toLowerCase toUpperCase'],
  ['scannerValue', 'hasNext hasNextLine hasNextInt hasNextDouble next nextLine nextInt nextLong nextDouble close']
])

/** Basic suggestions before JDT LS is ready. Limit the declaration scan
 * to simple local names. Full type resolution belongs to the server. */
const javaMemberCompletion: CompletionSource = (context) => {
  const typed = context.matchBefore(/[a-zA-Z_]\w*\.\w*$/)
  if (!typed) return null
  const [name, prefix] = typed.text.split('.')
  let members = name === 'Math' || name === 'String' ? javaMembers.get(name) : undefined
  if (!members) {
    const before = context.state.sliceDoc(Math.max(0, typed.from - 8000), typed.from)
    for (const match of before.matchAll(/\b(String|Scanner)\s+([a-zA-Z_]\w*)\b/g)) {
      if (match[2] === name) members = javaMembers.get(match[1] === 'String' ? 'stringValue' : 'scannerValue')
    }
  }
  if (!members) return null
  return {
    from: context.pos - prefix.length, validFor: /^\w*$/,
    options: words(members).map((label) => ({ label, type: label === 'PI' || label === 'E' ? 'constant' : 'method' }))
  }
}
export const javaLocal = ifNotIn(['StringLiteral', 'LineComment', 'BlockComment', 'CharacterLiteral', 'TextBlock'],
  (context) => javaMemberCompletion(context) ?? merged(context, [javaNames, completeAnyWord]))

const pythonDontComplete = ['String', 'FormatString', 'Comment']

/** Keywords, module names after `import`, and the parts of a few modules after a dot. */
export const pythonCompletion: CompletionSource = ifNotIn(pythonDontComplete, (context) => {
  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(0, context.pos - line.from)
  const module = /^\s*(?:import|from)\s+([\w.]*)$/.exec(before) ?? /^\s*import\s+(?:[\w.]+\s*,\s*)+([\w.]*)$/.exec(before)
  if (module) return { from: context.pos - module[1].length, options: PYTHON_MODULES, validFor: /^\w*$/ }
  const member = /\b([A-Za-z_]\w*)\.(\w*)$/.exec(before)
  if (member) {
    // Only the module names listed, not what every object has, such as `constructor`.
    if (!Object.hasOwn(PYTHON_MEMBERS, member[1])) return null
    const names = PYTHON_MEMBERS[member[1]]
    return {
      from: context.pos - member[2].length,
      options: words(names).map((label) => ({ label, type: PYTHON_CONSTANTS.has(label) ? 'constant' : 'function' })),
      validFor: /^\w*$/
    }
  }
  const word = context.matchBefore(/\w+$/)
  if (!word && !context.explicit) return null
  return { from: word?.from ?? context.pos, options: PYTHON_KEYWORDS, validFor: /^\w*$/ }
})

// ---------------------------------------------------------------- C++

const CPP_WORDS: [string, string][] = [
  [
    'keyword',
    `alignas alignof auto bool break case catch char char16_t char32_t class const constexpr
     const_cast continue decltype default delete do double dynamic_cast else enum explicit
     extern false float for friend goto if inline int long mutable namespace new noexcept
     nullptr operator private protected public register reinterpret_cast return short signed
     sizeof static static_assert static_cast struct switch template this throw true try typedef
     typeid typename union unsigned using virtual void volatile while`
  ],
  [
    'type',
    `size_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t string vector array
     deque list map set multimap multiset unordered_map unordered_set pair tuple queue
     priority_queue stack bitset complex function optional variant string_view ostream istream
     stringstream ifstream ofstream`
  ],
  [
    'function',
    `printf scanf puts getchar putchar malloc free memset memcpy strlen strcmp strcpy abs fabs
     sqrt pow exp log log2 log10 sin cos tan asin acos atan atan2 floor ceil round fmod hypot
     sort stable_sort reverse max min swap max_element min_element accumulate fill find count
     lower_bound upper_bound binary_search unique next_permutation make_pair make_tuple getline
     to_string stoi stol stoll stod push_back emplace_back begin end size empty clear insert erase`
  ],
  ['variable', 'std cout cin cerr endl INT_MAX INT_MIN LLONG_MAX LLONG_MIN M_PI']
]

/** The names a beginner writes most, put first among equal matches. */
const CPP_COMMON = new Set(words('cout cin endl std int double return include vector string printf scanf for while if else'))

const CPP_OPTIONS: Completion[] = CPP_WORDS.flatMap(([type, list]) =>
  words(list).map((label) => ({ label, type, boost: CPP_COMMON.has(label) ? 1 : 0 }))
)

const CPP_DIRECTIVES = words('include define undef ifdef ifndef if elif else endif pragma').map((label) => ({
  label,
  type: 'keyword'
}))

const CPP_HEADERS = words(`
  iostream cstdio cstdlib cstring cmath string vector array map set unordered_map unordered_set
  algorithm numeric queue stack deque list utility functional iomanip sstream fstream climits
  cfloat complex random chrono bitset tuple optional cassert bits/stdc++.h
`).map((label) => ({ label, type: 'namespace' }))

// ---------------------------------------------------------------- C

const C_WORDS: [string, string][] = [
  [
    'keyword',
    `auto break case char const continue default do double else enum extern float for goto if
     inline int long register restrict return short signed sizeof static struct switch typedef
     union unsigned void volatile while _Bool _Complex _Static_assert bool true false`
  ],
  ['type', 'size_t ptrdiff_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t FILE time_t'],
  [
    'function',
    `main printf scanf fprintf sprintf snprintf sscanf puts fputs fgets getchar putchar fopen fclose
     fread fwrite fflush malloc calloc realloc free memset memcpy memmove memcmp strlen strcmp strncmp
     strcpy strncpy strcat strchr strstr atoi atof strtol strtod abs labs fabs sqrt pow exp log log2
     log10 sin cos tan asin acos atan atan2 floor ceil round fmod hypot qsort bsearch rand srand time
     exit isdigit isalpha isspace toupper tolower`
  ],
  ['variable', 'NULL EOF stdin stdout stderr INT_MAX INT_MIN LLONG_MAX LLONG_MIN RAND_MAX M_PI EXIT_SUCCESS EXIT_FAILURE']
]

/** The names a beginner writes most in C, put first among equal matches. */
const C_COMMON = new Set(words('printf scanf int double return include main for while if else'))

const C_OPTIONS: Completion[] = C_WORDS.flatMap(([type, list]) =>
  words(list).map((label) => ({ label, type, boost: C_COMMON.has(label) ? 1 : 0 }))
)

const C_HEADERS = words(`
  stdio.h stdlib.h string.h math.h stdbool.h stdint.h ctype.h time.h limits.h float.h assert.h
  errno.h stddef.h stdarg.h complex.h inttypes.h signal.h locale.h setjmp.h tgmath.h stdatomic.h
  threads.h
`).map((label) => ({ label, type: 'namespace' }))

// ------------------------------------------------------------ C and C++

const cppDontComplete = ['String', 'RawString', 'CharLiteral', 'Comment', 'LineComment', 'BlockComment']

const cppNames = ifNotIn(cppDontComplete, completeFromList(CPP_OPTIONS))
const cNames = ifNotIn(cppDontComplete, completeFromList(C_OPTIONS))
const cppWords = ifNotIn(cppDontComplete, completeAnyWord)

/** Whether the code at `context` is C rather than C++: a `.c` file, or a `c` block in a note. */
function isC(context: CompletionContext): boolean {
  const file = context.state.facet(notePath)()
  if (/\.c$/i.test(file)) return true
  if (!/\.(md|markdown)$/i.test(file)) return false
  return codeBlockAt(context.state, context.pos)?.language === 'c'
}

/** Directives after `#`, headers after `#include <`, then keywords and the names in the file. */
export function cppCompletion(context: CompletionContext): CompletionResult | null | Promise<CompletionResult | null> {
  const c = isC(context)
  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(0, context.pos - line.from)
  const header = /^\s*#\s*include\s*[<"]([\w./+]*)$/.exec(before)
  if (header) return { from: context.pos - header[1].length, options: c ? C_HEADERS : CPP_HEADERS, validFor: /^[\w./+]*$/ }
  const directive = /^\s*#\s*(\w*)$/.exec(before)
  if (directive) return { from: context.pos - directive[1].length, options: CPP_DIRECTIVES, validFor: /^\w*$/ }
  if (/^\s*#/.test(before)) return null
  return c ? cNames(context) : cppNames(context)
}

/** For ranking a language server's suggestions, which come for C or C++ as the file is. */
const C_AND_CPP_COMMON = new Set([...CPP_COMMON, ...C_COMMON])

// ---------------------------------------------------------------- Notes

let python: typeof import('@codemirror/lang-python') | null = null
void import('@codemirror/lang-python').then((module) => (python = module))

/**
 * The completion for the code block the cursor is in. The languages inside
 * a note only lend it their syntax, so their completion is called from here.
 */
function noteCodeCompletion(context: CompletionContext): CompletionResult | null | Promise<CompletionResult | null> {
  const block = codeBlockAt(context.state, context.pos)
  if (!block || block.codeLine > context.state.doc.lines) return null
  if (context.pos < context.state.doc.line(block.codeLine).from) return null
  if (block.language === 'cpp' || block.language === 'c') return noteCpp(context)
  if (block.language === 'java') return noteJava(context)
  if (block.language === 'python') return notePython(context)
  return null
}

/** Asks every source and gives one result from the start of the word, without the same name twice. */
async function merged(context: CompletionContext, sources: CompletionSource[]): Promise<CompletionResult | null> {
  const results = await Promise.all(sources.map((source) => source(context)))
  const found = results.filter((result): result is CompletionResult => result !== null)
  if (found.length === 0) return null
  const from = Math.min(...found.map((result) => result.from))
  const seen = new Set<string>()
  const options = found
    .filter((result) => result.from === from)
    .flatMap((result) => result.options)
    .filter((option) => !seen.has(option.label) && Boolean(seen.add(option.label)))
  return { from, options, validFor: /^\w*$/ }
}

/** The kind of local that CodeMirror collects here, even in an unfinished declaration. */
function pythonDeclarationType(name: SyntaxNode): string | null {
  const parent = name.parent
  if (name.name !== 'VariableName' || !parent) return null
  switch (parent.name) {
    case 'FunctionDefinition':
      return 'function'
    case 'ClassDefinition':
      return 'class'
    case 'CapturePattern':
    case 'AsPattern':
      return 'variable'
    case 'ParamList':
      return ['AssignOp', '*', '**'].includes(name.prevSibling?.name ?? '') ? null : 'variable'
    case 'AssignStatement':
    case 'ForStatement': {
      const end = parent.getChild(parent.name === 'ForStatement' ? 'in' : 'AssignOp')
      return end && name.from > end.from ? null : 'variable'
    }
    case 'ImportStatement': {
      const keyword = parent.getChild('import')
      if (!keyword || name.from < keyword.to || name.nextSibling?.name === 'as') return null
      return parent.firstChild?.name === 'from' ? 'variable' : 'namespace'
    }
    default:
      return null
  }
}

/** Drop just this declaration before merging, so another definition or a built-in survives. */
function withoutDeclaration(context: CompletionContext, local: CompletionResult | null): CompletionResult | null {
  if (!local?.options.length) return local
  const name = syntaxTree(context.state).resolveInner(context.pos, -1)
  const type = pythonDeclarationType(name)
  if (!type) return local
  const label = context.state.sliceDoc(name.from, name.to)
  const self = local.options.find((option) => option.label === label && option.type === type)
  return self ? { ...local, options: local.options.filter((option) => option !== self) } : local
}

/** What the editor knows of Python by itself: the file's names, the built-ins, keywords and a few modules. */
export async function pythonLocal(context: CompletionContext): Promise<CompletionResult | null> {
  python ??= await import('@codemirror/lang-python')
  const local = withoutDeclaration(context, python.localCompletionSource(context))
  return merged(context, [() => local, python.globalCompletion, pythonCompletion])
}

/** What the editor knows of C++ by itself. */
function cppLocal(context: CompletionContext): Promise<CompletionResult | null> {
  return merged(context, [cppCompletion, cppWords])
}

/** How long a suggestion waits for the server before the editor's own suggestions are shown. */
const SERVER_WAIT_MS = 1500

/** The word being typed and the line before it, which a late answer must still fit. */
function placeOf(context: CompletionContext): { from: number; before: string } {
  const from = context.matchBefore(/[\w$]*/)?.from ?? context.pos
  return { from, before: context.state.sliceDoc(context.state.doc.lineAt(from).from, from) }
}

/**
 * The language server's suggestions when it has some in time, else the
 * editor's own. A server that answers late, as on its first question while
 * it reads the libraries, has its answer shown when it comes, if the word
 * it was for is still being typed. `localOnly` says where the editor's own
 * are better.
 */
function preferServer(
  local: CompletionSource,
  localOnly?: (context: CompletionContext) => boolean,
  common?: ReadonlySet<string>,
  ask: (context: CompletionContext) => Promise<CompletionResult | null> = codeServerSuggestions
): CompletionSource {
  let late: { view: EditorView; from: number; before: string; result: CompletionResult } | null = null
  // Among names that match as well, the ones a beginner writes most come first.
  const ranked = (result: CompletionResult): CompletionResult => {
    const marked = common
      ? { ...result, options: result.options.map((option) => (common.has(option.label) ? { ...option, boost: 1 } : option)) }
      : result
    serverResults.add(marked)
    return marked
  }

  return async (context) => settled(context, await choose(context))

  async function choose(context: CompletionContext): Promise<CompletionResult | null> {
    if (localOnly?.(context)) return local(context)
    const place = placeOf(context)
    if (late && late.view === context.view && late.from === place.from && late.before === place.before) {
      const result = late.result
      late = null
      return ranked(result)
    }
    late = null
    const asking = ask(context)
    let timer: ReturnType<typeof setTimeout> | undefined
    const slow = new Promise<'slow'>((resolve) => {
      timer = setTimeout(() => resolve('slow'), SERVER_WAIT_MS)
    })
    const server = await Promise.race([asking, slow])
    clearTimeout(timer)
    if (server === 'slow') {
      const view = context.view
      void asking.then((result) => {
        if (!result?.options.length || !view) return
        const now = view.state
        const head = now.selection.main.head
        const line = now.doc.lineAt(head)
        // Still in the same word, after the same text on its line.
        if (place.from < line.from || place.from > head) return
        if (!/^[\w$]*$/.test(now.sliceDoc(place.from, head))) return
        if (now.sliceDoc(line.from, place.from) !== place.before) return
        late = { view, from: place.from, before: place.before, result }
        startCompletion(view)
      })
      return local(context)
    }
    if (server?.options.length) return ranked(server)
    // A server that has nothing yet, as clangd while it reads newly
    // included headers, says the word is done with; the editor's own
    // suggestions show instead, and the next key asks again.
    const own = await local(context)
    return own?.options.length || !server ? own : { from: server.from, options: [] }
  }
}

/**
 * Nothing to suggest, said in a way that asks again if the text changed
 * while the server was being asked: the editor drops a source that answers
 * null after more was typed, until the next key, so `std::cou` typed while
 * the server answered for `std::` would show nothing.
 */
function settled(context: CompletionContext, result: CompletionResult | null): CompletionResult | null {
  if (result || !context.view || context.view.state.doc === context.state.doc) return result
  return { from: context.pos, options: [] }
}

/**
 * The server's suggestions in a code file, or, in code that is not a file
 * of its own, as a notebook's cells, through the hidden file made for it.
 */
async function codeServerSuggestions(context: CompletionContext): Promise<CompletionResult | null> {
  return (await serverSuggestions(context)) ?? embeddedSuggestions(context)
}

/** The code blocks of a note, through the servers when they run. */
const noteJava = preferServer(javaLocal, undefined, undefined, embeddedSuggestions)
const notePython = preferServer(pythonLocal, undefined, undefined, embeddedSuggestions)
const noteCpp = preferServer(cppLocal, inDirective, C_AND_CPP_COMMON, embeddedSuggestions)

/**
 * Whether the cursor is on a line such as `#include`: clangd offers these
 * as templates to fill in, which typing the line out does better.
 */
function inDirective(context: CompletionContext): boolean {
  const line = context.state.doc.lineAt(context.pos)
  return /^\s*#/.test(line.text)
}

// ---------------------------------------------------------------- Setup

const sources = (source: CompletionSource): Extension => EditorState.languageData.of(() => [{ autocomplete: source }])

/**
 * In a LaTeX file, which has no math snippets, the places in a command
 * such as `\frac{}{}` that Tab moves through.
 */
const templateStops: Extension = [
  tabstopField,
  tabstopTheme,
  Prec.high(
    keymap.of([
      { key: 'Tab', run: (view) => step(view, 1) },
      { key: 'Shift-Tab', run: (view) => step(view, -1) }
    ])
  )
]

function step(view: EditorView, direction: 1 | -1): boolean {
  const spec = moveStop(view.state, direction)
  if (!spec) return false
  view.dispatch(spec)
  return true
}

/** Tab takes the suggestion, as Enter does, in code files. */
const tabAccepts = Prec.highest(
  keymap.of([{ key: 'Tab', run: (view) => completionStatus(view.state) === 'active' && acceptCompletion(view) }])
)

// The sources below are matched and ordered by completionRanking, which also keeps what was picked.
const UI = { icons: false, maxRenderedOptions: 60 }
/** In notes and LaTeX files, each math command is typeset beside its name. */
const MATH_UI = { ...UI, addToOptions: [mathSampleColumn] }
/** In code, each suggestion shows what kind of name it is, as a function or a module, as in VS Code. */
const CODE_UI = { ...UI, icons: true }

// The plot scratchpad uses just the math suggestions of a Markdown note.
export function mathTypingCompletion(): Extension {
  return [autocompletion(MATH_UI), sources(rankedSource(noteMathCompletion, 'latex')), listAfterSubscript, rankingSupport()]
}

/** The language of the code block at the cursor of a note, for what is remembered of picks there. */
const noteCodeScope = (context: CompletionContext): string => codeBlockAt(context.state, context.pos)?.language ?? 'code'

/**
 * The completion for a kind of file; nothing for plain text. In Python and
 * C++ files the language server, once it runs, gives the suggestions, and
 * the editor's own stand in until then.
 */
export function completion(kind: FileKind, activateOnTyping = true, services = true): Extension {
  const codeUI = { ...CODE_UI, activateOnTyping }
  switch (kind) {
    case 'markdown':
      return [
        activateOnTyping ? mathTypingCompletion() : [autocompletion(), rankingSupport()],
        // Not ranked by what was picked before: the labels keep the order of the note.
        activateOnTyping ? sources(referenceCompletion) : [],
        sources(rankedSource((ctx) => activateOnTyping || ctx.explicit ? noteCodeCompletion(ctx) : null, noteCodeScope)),
        services ? noteCodeIntelligence((state: EditorState) => state.facet(notePath)()) : []
      ]
    case 'latex':
      if (!activateOnTyping) return []
      return [autocompletion(MATH_UI), sources(rankedSource(latexFileCompletion, 'latex')), templateStops, rankingSupport()]
    case 'java':
      return [autocompletion({ ...codeUI, override: [rankedSource(preferServer(javaLocal), 'java')] }), tabAccepts, rankingSupport(true)]
    case 'python':
      return [autocompletion({ ...codeUI, override: [rankedSource(preferServer(pythonLocal), 'python')] }), tabAccepts, rankingSupport(true)]
    case 'cpp':
      return [
        autocompletion({ ...codeUI, override: [rankedSource(preferServer(cppLocal, inDirective, C_AND_CPP_COMMON), 'cpp')] }),
        tabAccepts,
        rankingSupport(true)
      ]
    case 'text':
      return []
  }
}
