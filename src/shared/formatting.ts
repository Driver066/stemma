/**
 * The formatting aids: what the buttons of the format bar beside a note or a
 * LaTeX file write, and the code that the language menus insert. The page
 * applies them; the main process names them in the menus. Both find them by id.
 *
 * Templates are written as snippets are: `$1`, `$2`, … are the places Tab
 * visits, `$0` the last one, `${1:text}` a place that starts out holding
 * `text`, and `${VISUAL}` the text that was selected.
 */

import { createTranslator } from './i18n'
import { labKinds, labTitles } from './lab/catalog'
import type { MessageKey } from './i18n'
import { BUILT_IN_CALLOUTS, isCalloutId } from './calloutTypes'
import { TEXT_COLORS } from './textColors'

/** A name in both interface languages. */
export interface Label {
  en: string
  zh: string
}

export type FormatAction =
  /**
   * Puts `before` and `after` around the selection, or takes them away if
   * they are already there. With nothing selected the cursor goes between.
   */
  | { kind: 'wrap'; before: string; after: string }
  /** Makes the lines of the selection headings, list items or quotes, or plain text again. */
  | { kind: 'line'; style: LineStyle }
  /** Inserts the template on lines of its own. */
  | { kind: 'block'; template: string; selected?: string }
  /** Inserts the template where the cursor is. */
  | { kind: 'insert'; template: string; selected?: string }
  /**
   * Inserts math. In the text of a note it goes between dollars; in math,
   * or in a LaTeX file, it goes in as it is.
   */
  | { kind: 'math'; template: string; selected?: string }
  /** Makes the selected lines a callout of this type, or starts one. */
  | { kind: 'callout'; type: string }
  /**
   * Inserts chemistry: as it is inside `\ce{}` or `\pu{}`, and elsewhere
   * in its own `\ce{}`, which in the text of a note goes between dollars.
   */
  | { kind: 'chem'; template: string; selected?: string }
  /** Starts a new structure file, embedded where the cursor is and opened beside to draw in. */
  | { kind: 'structure' }
  /**
   * Gives the selected text a color of `shared/textColors.ts`, or with
   * null takes its color away. The same color again takes it away too.
   */
  | { kind: 'color'; color: string | null; background?: boolean }
  | { kind: 'clear' }
  | { kind: 'blockId' }
  | { kind: 'anchor' }
  /** Centers the paragraphs of the selection (`shared/centered.ts`), or makes them plain again. */
  | { kind: 'center' }
  /** Starts a new drawing (an Excalidraw board), embedded where the cursor is and opened beside to draw in. */
  | { kind: 'drawing' }

export type LineStyle =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'quote'

export interface FormatEntry {
  id: string
  label: Label
  /** What it writes, shown beside the name. */
  syntax?: string
  action: FormatAction
}

/** A button of the format bar: one aid, or a list of aids to choose from. */
export type BarItem =
  | { kind: 'button'; entry: string; icon: BarIcon }
  | { kind: 'choose'; id: string; label: Label; entries: (string | null)[]; icon: BarIcon }
  | { kind: 'separator' }

/**
 * The drawn icons of the bar. The page draws each with an icon of the
 * interface's icon library (renderer/src/icons.tsx), so that the bar looks
 * like the rest of the window.
 */
export type BarIconName =
  | 'bold' | 'italic' | 'strike' | 'underline' | 'highlight' | 'code' | 'mono'
  | 'heading' | 'section' | 'bullet' | 'ordered' | 'task' | 'quote' | 'callout'
  | 'link' | 'image' | 'table' | 'codeBlock' | 'hr'
  | 'more' | 'insert' | 'background' | 'sup' | 'sub' | 'keyboard' | 'clear' | 'break' | 'comment' | 'drawing'
  | 'environment' | 'reference' | 'center' | 'textColor'

/** How a button looks: a glyph in a style, math typeset by KaTeX, a drawn icon, a color, or a short name. */
export type BarIcon =
  | { text: string; style?: 'bold' | 'italic' | 'strike' | 'underline' | 'mark' | 'mono' | 'serif' }
  | { math: string }
  | { icon: BarIconName }
  /** A dot of one of the text colors, by its id. */
  | { swatch: string; background?: boolean }
  | { callout: string }
  /** The start of the aid's name, for an aid with no picture of its own. */
  | { short: true }

const entries: FormatEntry[] = []
const byId = new Map<string, FormatEntry>()

function add(id: string, en: string, zh: string, action: FormatAction, syntax?: string): string {
  const entry: FormatEntry = { id, label: { en, zh }, action, syntax }
  entries.push(entry)
  byId.set(id, entry)
  return id
}

export function formatEntry(id: string): FormatEntry | undefined {
  const entry = byId.get(id)
  if (entry || !id.startsWith('md.callout.')) return entry
  // User-defined kinds are data, not permanent entries in the shared registry.
  const type = id.slice('md.callout.'.length)
  if (!isCalloutId(type)) return undefined
  return { id, label: { en: type, zh: type }, action: { kind: 'callout', type }, syntax: `> [!${type}]` }
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

add('md.bold', 'Bold', '粗体', { kind: 'wrap', before: '**', after: '**' }, '**text**')
add('md.italic', 'Italic', '斜体', { kind: 'wrap', before: '*', after: '*' }, '*text*')
export const HTML_STYLES = [
  ['underline', 'u', 'Underline', '下划线'],
  ['sup', 'sup', 'Text Superscript', '文字上标'],
  ['sub', 'sub', 'Text Subscript', '文字下标'],
  ['small', 'small', 'Small Text', '小号文字'],
  ['kbd', 'kbd', 'Keyboard Key', '键帽']
] as const
for (const [id, tag, en, zh] of HTML_STYLES) {
  add(`md.${id}`, en, zh, { kind: 'wrap', before: `<${tag}>`, after: `</${tag}>` }, `<${tag}>text</${tag}>`)
}
add('md.comment', 'Comment', '注释', { kind: 'wrap', before: '%%', after: '%%' }, '%%text%%')
add('md.clear', 'Clear Formatting', '清除格式', { kind: 'clear' })
add('md.break', 'Line Break', '换行', { kind: 'insert', template: '<br>$0', selected: '${VISUAL}<br>$0' }, '<br>')
add('md.inlineFootnote', 'Inline Footnote', '行内脚注', { kind: 'insert', template: '^[$1]$0', selected: '^[${VISUAL}]$0' }, '^[text]')
add('md.blockId', 'Block ID', '块 ID', { kind: 'blockId' }, '^id')
add('md.anchor', 'Insert Anchor', '插入锚点', { kind: 'anchor' }, '<a id="anchor"></a>')
add('md.strike', 'Strikethrough', '删除线', { kind: 'wrap', before: '~~', after: '~~' }, '~~text~~')
add('md.highlight', 'Highlight', '高亮', { kind: 'wrap', before: '==', after: '==' }, '==text==')
add('md.code', 'Inline Code', '行内代码', { kind: 'wrap', before: '`', after: '`' }, '`code`')
/** The colors text can be given, as `md.color.red` and so on. */
export const TEXT_COLOR_ENTRIES: string[] = TEXT_COLORS.map(({ id, label }) =>
  add(`md.color.${id}`, label.en, label.zh, { kind: 'color', color: id })
)
add('md.color.none', 'Remove Color', '去掉颜色', { kind: 'color', color: null })
export const BACKGROUND_ENTRIES = TEXT_COLORS.map(({ id, label }) =>
  add(`md.background.${id}`, `${label.en} Background`, `${label.zh}背景`, { kind: 'color', background: true, color: id })
)
add('md.background.none', 'Remove Background', '去掉背景色', { kind: 'color', background: true, color: null })
add('md.center', 'Center', '居中', { kind: 'center' }, '<div align="center">')
add('md.paragraph', 'Body Text', '正文', { kind: 'line', style: 'paragraph' })
for (let level = 1; level <= 6; level++) {
  add(
    `md.h${level}`,
    `Heading ${level}`,
    `${level} 级标题`,
    { kind: 'line', style: `h${level}` as LineStyle },
    `${'#'.repeat(level)} `
  )
}
add('md.bullet', 'Bulleted List', '无序列表', { kind: 'line', style: 'bullet' }, '- ')
add('md.ordered', 'Numbered List', '有序列表', { kind: 'line', style: 'ordered' }, '1. ')
add('md.task', 'Task List', '任务列表', { kind: 'line', style: 'task' }, '- [ ] ')
add('md.quote', 'Quote', '引用', { kind: 'line', style: 'quote' }, '> ')
add(
  'md.link',
  'Link',
  '链接',
  { kind: 'insert', template: '[$1]($2)$0', selected: '[${VISUAL}]($1)$0' },
  '[text](url)'
)
add('md.wikilink', 'Link to Note', '双链', { kind: 'insert', template: '[[$1]]$0', selected: '[[${VISUAL}]]$0' }, '[[note]]')
add('md.embed', 'Embed Image or Note', '嵌入图片或笔记', { kind: 'insert', template: '![[$1]]$0' }, '![[file]]')
add('md.drawing', 'New Drawing…', '新建画板…', { kind: 'drawing' }, '![[….excalidraw]]')
add(
  'md.table',
  'Table',
  '表格',
  { kind: 'block', template: '| ${1:A} | ${2:B} |\n| --- | --- |\n| $3 | $4 |\n$0' },
  '| a | b |'
)
add('md.codeblock', 'Code Block', '代码块', { kind: 'block', template: '```$1\n${VISUAL}$2\n```\n$0' }, '```')
add('md.codeblock.python', 'Python Code Block', 'Python 代码块', { kind: 'block', template: '```python\n${VISUAL}$1\n```\n$0' }, '```python')
add('md.codeblock.java', 'Java Code Block', 'Java 代码块', { kind: 'block', template: '```java\n${VISUAL}$1\n```\n$0' }, '```java')
add('md.codeblock.cpp', 'C++ Code Block', 'C++ 代码块', { kind: 'block', template: '```cpp\n${VISUAL}$1\n```\n$0' }, '```cpp')
add('md.hr', 'Divider', '分割线', { kind: 'block', template: '---\n$0' }, '---')
add('md.footnote', 'Footnote', '脚注', { kind: 'insert', template: '[^$1]$0' }, '[^1]')
add('md.inlineMath', 'Inline Math', '行内公式', { kind: 'wrap', before: '$', after: '$' }, '$x$')
add('md.blockMath', 'Display Math', '公式块', { kind: 'block', template: '$$\n${VISUAL}$1\n$$\n$0' }, '$$ … $$')

export const CALLOUT_TYPES: { type: string; label: Label }[] = [
  { type: 'note', label: { en: 'Note', zh: '笔记' } },
  { type: 'tip', label: { en: 'Tip', zh: '提示' } },
  { type: 'info', label: { en: 'Info', zh: '信息' } },
  { type: 'example', label: { en: 'Example', zh: '例子' } },
  { type: 'question', label: { en: 'Question', zh: '问题' } },
  { type: 'warning', label: { en: 'Warning', zh: '注意' } },
  { type: 'danger', label: { en: 'Danger', zh: '危险' } },
  { type: 'success', label: { en: 'Success', zh: '完成' } },
  { type: 'quote', label: { en: 'Quote', zh: '引文' } },
  { type: 'formula', label: { en: 'Formula', zh: '公式' } },
  { type: 'given', label: { en: 'Given', zh: '已知' } }
]
for (const { type, label } of CALLOUT_TYPES) {
  add(`md.callout.${type}`, label.en, label.zh, { kind: 'callout', type }, `> [!${type}]`)
}

// Keep the small callout menu, but let every built-in kind be pinned by name.
const en = createTranslator('en')
const zh = createTranslator('zh-CN')
for (const type of Object.keys(BUILT_IN_CALLOUTS)) {
  if (byId.has(`md.callout.${type}`)) continue
  const key = `callout.${type}` as MessageKey
  add(`md.callout.${type}`, en(key), zh(key), { kind: 'callout', type }, `> [!${type}]`)
}

// ---------------------------------------------------------------------------
// LaTeX
// ---------------------------------------------------------------------------

function command(name: string): FormatAction {
  return { kind: 'insert', template: `\\${name}{$1}$0`, selected: `\\${name}{\${VISUAL}}$0` }
}

function environment(name: string, body = '$1', options = ''): FormatAction {
  return {
    kind: 'block',
    template: `\\begin{${name}}${options}\n    ${body}\n\\end{${name}}\n$0`,
    selected: `\\begin{${name}}${options}\n    \${VISUAL}\n\\end{${name}}\n$0`
  }
}

add('tex.bold', 'Bold', '粗体', command('textbf'), '\\textbf{}')
add('tex.italic', 'Italic', '斜体', command('textit'), '\\textit{}')
add('tex.underline', 'Underline', '下划线', command('underline'), '\\underline{}')
add('tex.emph', 'Emphasis', '强调', command('emph'), '\\emph{}')
add('tex.mono', 'Typewriter', '等宽', command('texttt'), '\\texttt{}')
add('tex.smallcaps', 'Small Capitals', '小型大写', command('textsc'), '\\textsc{}')
for (const [name, en, zh] of [
  ['part', 'Part', '部分'],
  ['chapter', 'Chapter', '章'],
  ['section', 'Section', '节'],
  ['subsection', 'Subsection', '小节'],
  ['subsubsection', 'Subsubsection', '小小节'],
  ['paragraph', 'Paragraph', '段落标题']
] as const) {
  add(
    `tex.${name}`,
    en,
    zh,
    { kind: 'block', template: `\\${name}{$1}\n$0`, selected: `\\${name}{\${VISUAL}}\n$0` },
    `\\${name}{}`
  )
}
add('tex.itemize', 'Bulleted List', '无序列表', environment('itemize', '\\item $1'), 'itemize')
add('tex.enumerate', 'Numbered List', '有序列表', environment('enumerate', '\\item $1'), 'enumerate')
add('tex.description', 'Description List', '描述列表', environment('description', '\\item[$1] $2'), 'description')
add('tex.item', 'Item', '列表项', { kind: 'insert', template: '\\item $0' }, '\\item')
add('tex.environment', 'Environment…', '环境…', {
  kind: 'block',
  template: '\\begin{${1:name}}\n    $2\n\\end{${1:name}}\n$0',
  selected: '\\begin{${1:name}}\n    ${VISUAL}\n\\end{${1:name}}\n$0'
}, '\\begin{} … \\end{}')
add('tex.equation', 'Numbered Equation', '带编号公式', environment('equation'), 'equation')
add('tex.equationStar', 'Equation without Number', '无编号公式', environment('equation*'), 'equation*')
add('tex.align', 'Aligned Equations', '对齐公式组', environment('align', '$1 &= $2'), 'align')
add('tex.alignStar', 'Aligned, without Numbers', '对齐公式组（无编号）', environment('align*', '$1 &= $2'), 'align*')
add('tex.gather', 'Centered Equations', '居中公式组', environment('gather'), 'gather')
add('tex.center', 'Centered', '居中', environment('center'), 'center')
add('tex.flushleft', 'Left-aligned', '左对齐', environment('flushleft'), 'flushleft')
add('tex.flushright', 'Right-aligned', '右对齐', environment('flushright'), 'flushright')
add(
  'tex.figure',
  'Figure',
  '插图',
  {
    kind: 'block',
    template:
      '\\begin{figure}[htbp]\n    \\centering\n    \\includegraphics[width=${1:0.8}\\textwidth]{$2}\n    \\caption{$3}\n    \\label{fig:$4}\n\\end{figure}\n$0'
  },
  'figure'
)
add(
  'tex.table',
  'Table',
  '表格',
  {
    kind: 'block',
    template:
      '\\begin{table}[htbp]\n    \\centering\n    \\caption{$1}\n    \\label{tab:$2}\n    \\begin{tabular}{${3:cc}}\n        \\hline\n        $4 & $5 \\\\\n        \\hline\n    \\end{tabular}\n\\end{table}\n$0'
  },
  'table + tabular'
)
add('tex.tabular', 'Tabular', '表格内容', environment('tabular', '$2 & $3 \\\\', '{${1:cc}}'), 'tabular')
add('tex.theorem', 'Theorem', '定理', environment('theorem'), 'theorem')
add('tex.proof', 'Proof', '证明', environment('proof'), 'proof')
add('tex.minipage', 'Minipage', '小页', environment('minipage', '$2', '{${1:0.45}\\textwidth}'), 'minipage')
add('tex.verbatim', 'Verbatim', '原样输出', environment('verbatim'), 'verbatim')
add('tex.frame', 'Slide (Beamer)', '幻灯片（Beamer）', environment('frame', '$2', '{${1:Title}}'), 'frame')
add('tex.label', 'Label', '标签', { kind: 'insert', template: '\\label{$1}$0' }, '\\label{}')
add('tex.ref', 'Reference', '引用编号', { kind: 'insert', template: '\\ref{$1}$0' }, '\\ref{}')
add('tex.eqref', 'Equation Reference', '公式引用', { kind: 'insert', template: '\\eqref{$1}$0' }, '\\eqref{}')
add('tex.cite', 'Citation', '文献引用', { kind: 'insert', template: '\\cite{$1}$0' }, '\\cite{}')
add('tex.footnote', 'Footnote', '脚注', command('footnote'), '\\footnote{}')
add('tex.href', 'Link', '链接', { kind: 'insert', template: '\\href{$1}{$2}$0', selected: '\\href{$1}{${VISUAL}}$0' }, '\\href{}{}')
add(
  'tex.includegraphics',
  'Picture',
  '图片',
  { kind: 'insert', template: '\\includegraphics[width=${1:0.8}\\textwidth]{$2}$0' },
  '\\includegraphics{}'
)
add('tex.newline', 'Line Break', '换行', { kind: 'insert', template: '\\\\\n$0' }, '\\\\')
add('tex.newpage', 'New Page', '新页', { kind: 'block', template: '\\newpage\n$0' }, '\\newpage')
add('tex.inlineMath', 'Inline Math', '行内公式', { kind: 'wrap', before: '\\(', after: '\\)' }, '\\( … \\)')
add('tex.displayMath', 'Display Math', '行间公式', { kind: 'block', template: '\\[\n    ${VISUAL}$1\n\\]\n$0' }, '\\[ … \\]')
add(
  'tex.template.article',
  'Article',
  '文章（article）',
  {
    kind: 'block',
    template:
      '\\documentclass{article}\n\\usepackage{amsmath, amssymb}\n\\usepackage{graphicx}\n\\usepackage{hyperref}\n\n\\title{$1}\n\\author{$2}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n$0\n\n\\end{document}\n'
  },
  '\\documentclass{article}'
)
add(
  'tex.template.ctex',
  'Chinese Article (ctex)',
  '中文文章（ctex，XeLaTeX）',
  {
    kind: 'block',
    template:
      '% !TeX program = xelatex\n\\documentclass[UTF8]{ctexart}\n\\usepackage{amsmath, amssymb}\n\\usepackage{graphicx}\n\\usepackage{hyperref}\n\n\\title{$1}\n\\author{$2}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n$0\n\n\\end{document}\n'
  },
  '\\documentclass{ctexart}'
)
add(
  'tex.template.homework',
  'Homework',
  '作业',
  {
    kind: 'block',
    template:
      '\\documentclass[11pt]{article}\n\\usepackage[margin=1in]{geometry}\n\\usepackage{amsmath, amssymb, amsthm}\n\\usepackage{enumitem}\n\n\\title{${1:Homework 1}}\n\\author{$2}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n\\section*{Problem 1}\n$0\n\n\\end{document}\n'
  },
  'article + amsthm'
)
add(
  'tex.template.beamer',
  'Slides (Beamer)',
  '幻灯片（Beamer）',
  {
    kind: 'block',
    template:
      '\\documentclass{beamer}\n\\usetheme{${1:Madrid}}\n\n\\title{$2}\n\\author{$3}\n\\date{\\today}\n\n\\begin{document}\n\n\\frame{\\titlepage}\n\n\\begin{frame}{$4}\n    $0\n\\end{frame}\n\n\\end{document}\n'
  },
  '\\documentclass{beamer}'
)

// ---------------------------------------------------------------------------
// Math, for notes and LaTeX files alike
// ---------------------------------------------------------------------------

function math(template: string, selected?: string): FormatAction {
  return { kind: 'math', template, selected }
}

add('math.frac', 'Fraction', '分式', math('\\frac{$1}{$2}$0', '\\frac{${VISUAL}}{$1}$0'), '\\frac{a}{b}')
add('math.sup', 'Superscript', '上标', math('^{$1}$0', '${VISUAL}^{$1}$0'), 'x^{2}')
add('math.sub', 'Subscript', '下标', math('_{$1}$0', '${VISUAL}_{$1}$0'), 'x_{i}')
add('math.sqrt', 'Square Root', '根号', math('\\sqrt{$1}$0', '\\sqrt{${VISUAL}}$0'), '\\sqrt{x}')
add('math.nthroot', 'n-th Root', 'n 次根号', math('\\sqrt[$1]{$2}$0', '\\sqrt[$1]{${VISUAL}}$0'), '\\sqrt[n]{x}')
add('math.sum', 'Sum', '求和', math('\\sum_{${1:i=1}}^{${2:n}} $0'), '\\sum_{i=1}^{n}')
add('math.prod', 'Product', '连乘', math('\\prod_{${1:i=1}}^{${2:n}} $0'), '\\prod_{i=1}^{n}')
add('math.int', 'Integral', '积分', math('\\int_{$1}^{$2} $3 \\,\\mathrm{d}${4:x}$0'), '\\int_a^b f \\,dx')
add('math.oint', 'Contour Integral', '环路积分', math('\\oint_{$1} $2 \\,\\mathrm{d}${3:l}$0'), '\\oint')
add('math.lim', 'Limit', '极限', math('\\lim_{${1:x} \\to ${2:0}} $0'), '\\lim_{x \\to 0}')
add('math.deriv', 'Derivative', '导数', math('\\frac{\\mathrm{d}$1}{\\mathrm{d}${2:x}}$0'), '\\frac{dy}{dx}')
add('math.partial', 'Partial Derivative', '偏导数', math('\\frac{\\partial $1}{\\partial ${2:x}}$0'), '\\frac{\\partial f}{\\partial x}')
add('math.vec', 'Vector', '矢量', math('\\vec{$1}$0', '\\vec{${VISUAL}}$0'), '\\vec{v}')
add('math.hat', 'Hat', '尖帽（单位矢量）', math('\\hat{$1}$0', '\\hat{${VISUAL}}$0'), '\\hat{x}')
add('math.bar', 'Bar', '横线（平均）', math('\\bar{$1}$0', '\\bar{${VISUAL}}$0'), '\\bar{x}')
add('math.dot', 'Dot (Time Derivative)', '点（对时间求导）', math('\\dot{$1}$0', '\\dot{${VISUAL}}$0'), '\\dot{x}')
add('math.ddot', 'Double Dot', '双点', math('\\ddot{$1}$0', '\\ddot{${VISUAL}}$0'), '\\ddot{x}')
add('math.mathbf', 'Bold Symbol', '粗体符号', math('\\mathbf{$1}$0', '\\mathbf{${VISUAL}}$0'), '\\mathbf{F}')
add('math.text', 'Words in Math', '公式里的文字', math('\\text{$1}$0', '\\text{${VISUAL}}$0'), '\\text{}')
add('math.parens', 'Growing Brackets', '自动大小括号', math('\\left( $1 \\right)$0', '\\left( ${VISUAL} \\right)$0'), '\\left( \\right)')
add('math.abs', 'Absolute Value', '绝对值', math('\\left| $1 \\right|$0', '\\left| ${VISUAL} \\right|$0'), '\\left| x \\right|')
add('math.unit', 'Unit', '单位', math('\\,\\mathrm{${1:m}}$0'), '\\,\\mathrm{m}')

function matrix(env: string): FormatAction {
  return math(`\\begin{${env}}\n$1 & $2 \\\\\n$3 & $4\n\\end{${env}}$0`)
}
add('math.pmatrix', 'Matrix ( )', '矩阵 ( )', matrix('pmatrix'), 'pmatrix')
add('math.bmatrix', 'Matrix [ ]', '矩阵 [ ]', matrix('bmatrix'), 'bmatrix')
add('math.vmatrix', 'Determinant', '行列式', matrix('vmatrix'), 'vmatrix')
add('math.cases', 'Cases', '分段函数', math('\\begin{cases}\n$1, & $2 \\\\\n$3, & $4\n\\end{cases}$0'), 'cases')
add('math.aligned', 'Aligned Lines', '多行对齐', math('\\begin{aligned}\n$1 &= $2 \\\\\n&= $3\n\\end{aligned}$0'), 'aligned')

// Chemistry, written with mhchem.
function chem(template: string, selected?: string): FormatAction {
  return { kind: 'chem', template, selected }
}
add('chem.ce', 'Chemical Formula or Equation', '化学式或方程式', math('\\ce{$1}$0', '\\ce{${VISUAL}}$0'), '\\ce{H2O}')
add('chem.pu', 'Quantity with Unit', '数值和单位', math('\\pu{${1:25} ${2:mL}}$0'), '\\pu{25 mL}')
add('chem.arrow', 'Reaction Arrow', '反应箭头', chem(' -> '), '->')
add('chem.equilibrium', 'Equilibrium Arrows', '可逆箭头', chem(' <=> '), '<=>')
add('chem.arrowOver', 'Arrow with Conditions', '带条件的箭头', chem(' ->[${1:\\Delta}] '), '->[\\Delta]')
add('chem.arrowOverUnder', 'Arrow with Conditions Above and Below', '上下都有条件的箭头', chem(' ->[$1][$2] '), '->[above][below]')
add('chem.resonance', 'Resonance Arrow', '共振箭头', chem(' <-> '), '<->')
add('chem.charge', 'Charge', '电荷', chem('^{${1:2+}}'), '^{2+}')
add('chem.hydrate', 'Hydrate Dot', '结晶水的点', chem('*${1:5}H2O'), 'CuSO4*5H2O')
add('chem.aq', 'Aqueous (aq)', '水溶液 (aq)', chem('(aq)'), '(aq)')
add('chem.s', 'Solid (s)', '固体 (s)', chem('(s)'), '(s)')
add('chem.l', 'Liquid (l)', '液体 (l)', chem('(l)'), '(l)')
add('chem.g', 'Gas (g)', '气体 (g)', chem('(g)'), '(g)')
add('chem.gas', 'Gas Given Off ↑', '气体生成 ↑', chem(' ^'), '^')
add('chem.precipitate', 'Precipitate ↓', '沉淀 ↓', chem(' v'), 'v')
add('chem.double', 'Double Bond', '双键', chem('='), '=')
add('chem.triple', 'Triple Bond', '三键', chem('#'), '#')
add('chem.delta', 'Heat Δ', '加热 Δ', chem('\\Delta'), '\\Delta')
add('chem.structure', 'Draw a Structure…', '画结构式…', { kind: 'structure' }, '⌬')
add('chem.smiles', 'SMILES Block', 'SMILES 代码块', { kind: 'block', template: '```smiles\n${1:CCO} ${2:ethanol}\n```\n$0' }, '```smiles')
add(
  'chem.ice',
  'ICE Table',
  'ICE 表',
  { kind: 'block', template: '```ice\n${1:HA(aq) <=> H+(aq) + A-(aq)}\nI: ${2:0.10, 0, 0}\n${3:Ka} = ${4:1.8e-5}\n```\n$0' },
  '```ice'
)
add(
  'chem.reagents',
  'Reagent Table',
  '试剂表',
  { kind: 'block', template: '```reagents\n${1:benzoic acid} | ${2:C7H6O2} | ${3:1.22 g} | ${4:1 equiv}\n$5\n```\n$0' },
  '```reagents'
)
add(
  'chem.calibration',
  'Calibration Curve',
  '标准曲线',
  { kind: 'block', template: '```calibration\nx: ${1:concentration (mg/L)}\ny: ${2:absorbance}\n${3:0, 0.002}\n$4\nunknown: $5\n```\n$0' },
  '```calibration'
)
add(
  'chem.tlc',
  'TLC Plate',
  'TLC 薄层板',
  { kind: 'block', template: '```tlc\nsolvent: ${1:3:1 hexanes/EtOAc}\nfront: ${2:5.0 cm}\n${3:SM}: ${4:2.1}\nco: ${5:2.1, 3.4}\n${6:product}: ${7:3.4}\n```\n$0' },
  '```tlc'
)

export const CHEMISTRY_ENTRIES: (string | null)[] = [
  'chem.ce', 'chem.pu', null,
  'chem.arrow', 'chem.equilibrium', 'chem.arrowOver', 'chem.arrowOverUnder', 'chem.resonance', null,
  'chem.charge', 'chem.hydrate', 'chem.aq', 'chem.s', 'chem.l', 'chem.g', 'chem.gas', 'chem.precipitate', null,
  'chem.double', 'chem.triple', 'chem.delta'
]

/** In a note, chemistry also has drawn structures. */
export const NOTE_CHEMISTRY_ENTRIES: (string | null)[] = [
  ...CHEMISTRY_ENTRIES, null,
  'chem.structure', 'chem.smiles', null,
  'chem.ice', 'chem.reagents', 'chem.calibration', 'chem.tlc'
]

/** Symbols that go in as a command and a space. */
const GREEK: [string, string][] = [
  ['α', 'alpha'], ['β', 'beta'], ['γ', 'gamma'], ['δ', 'delta'], ['ε', 'varepsilon'], ['ζ', 'zeta'],
  ['η', 'eta'], ['θ', 'theta'], ['κ', 'kappa'], ['λ', 'lambda'], ['μ', 'mu'], ['ν', 'nu'], ['ξ', 'xi'],
  ['π', 'pi'], ['ρ', 'rho'], ['σ', 'sigma'], ['τ', 'tau'], ['φ', 'varphi'], ['χ', 'chi'], ['ψ', 'psi'],
  ['ω', 'omega'], ['Γ', 'Gamma'], ['Δ', 'Delta'], ['Θ', 'Theta'], ['Λ', 'Lambda'], ['Π', 'Pi'],
  ['Σ', 'Sigma'], ['Φ', 'Phi'], ['Ψ', 'Psi'], ['Ω', 'Omega']
]

const SYMBOLS: ([string, string, string, string] | null)[] = [
  ['≤', 'leq', 'Less or Equal', '小于等于'],
  ['≥', 'geq', 'Greater or Equal', '大于等于'],
  ['≠', 'neq', 'Not Equal', '不等于'],
  ['≈', 'approx', 'Approximately', '约等于'],
  ['≡', 'equiv', 'Identical', '恒等于'],
  ['∝', 'propto', 'Proportional to', '正比于'],
  ['∼', 'sim', 'Similar', '相似'],
  null,
  ['±', 'pm', 'Plus or Minus', '正负'],
  ['×', 'times', 'Times', '乘'],
  ['·', 'cdot', 'Dot', '点乘'],
  ['÷', 'div', 'Divided by', '除'],
  ['∞', 'infty', 'Infinity', '无穷'],
  ['∂', 'partial', 'Partial', '偏微分'],
  ['∇', 'nabla', 'Nabla', '梯度算符'],
  ['ℏ', 'hbar', 'h-bar', '约化普朗克常数'],
  ['°', 'degree', 'Degree', '度'],
  null,
  ['∈', 'in', 'Element of', '属于'],
  ['∉', 'notin', 'Not an Element of', '不属于'],
  ['⊂', 'subset', 'Subset', '真子集'],
  ['⊆', 'subseteq', 'Subset or Equal', '子集'],
  ['∪', 'cup', 'Union', '并集'],
  ['∩', 'cap', 'Intersection', '交集'],
  ['∅', 'emptyset', 'Empty Set', '空集'],
  ['∀', 'forall', 'For All', '任意'],
  ['∃', 'exists', 'There Exists', '存在'],
  null,
  ['→', 'to', 'Arrow', '箭头'],
  ['⇒', 'Rightarrow', 'Implies', '推出'],
  ['⇔', 'Leftrightarrow', 'If and Only If', '等价'],
  ['↦', 'mapsto', 'Maps to', '映射到'],
  ['⟨⟩', 'langle', 'Angle Brackets', '尖括号']
]

for (const [glyph, name] of GREEK) {
  add(`math.greek.${name}`, glyph, glyph, math(`\\${name} `), `\\${name}`)
}
for (const symbol of SYMBOLS) {
  if (!symbol) continue
  const [glyph, name, en, zh] = symbol
  const action =
    name === 'langle'
      ? math('\\langle $1 \\rangle$0', '\\langle ${VISUAL} \\rangle$0')
      : name === 'degree'
        ? math('^{\\circ}')
        : math(`\\${name} `)
  add(`math.symbol.${name}`, `${glyph}  ${en}`, `${glyph}  ${zh}`, action, name === 'degree' ? '^{\\circ}' : `\\${name}`)
}

const GREEK_IDS = GREEK.map(([, name]) => `math.greek.${name}`)
const SYMBOL_IDS = SYMBOLS.map((symbol) => (symbol ? `math.symbol.${symbol[1]}` : null))

// ---------------------------------------------------------------------------
// The bars
// ---------------------------------------------------------------------------

function icon(name: BarIconName): BarIcon {
  return { icon: name }
}

const MATH_BAR: BarItem[] = [
  { kind: 'button', entry: 'math.frac', icon: { math: '\\footnotesize\\dfrac{x}{y}' } },
  { kind: 'button', entry: 'math.sup', icon: { math: 'x^{2}' } },
  { kind: 'button', entry: 'math.sub', icon: { math: 'x_{2}' } },
  { kind: 'button', entry: 'math.sqrt', icon: { math: '\\sqrt{x}' } },
  { kind: 'button', entry: 'math.sum', icon: { math: '\\textstyle\\sum' } },
  { kind: 'button', entry: 'math.int', icon: { math: '\\textstyle\\int' } },
  { kind: 'button', entry: 'math.vec', icon: { math: '\\vec{v}' } },
  {
    kind: 'choose',
    id: 'group.calculus',
    label: { en: 'Calculus and Accents', zh: '微积分与修饰' },
    icon: { math: '\\partial' },
    entries: [
      'math.deriv', 'math.partial', 'math.lim', 'math.prod', 'math.oint', 'math.nthroot', null,
      'math.hat', 'math.bar', 'math.dot', 'math.ddot', 'math.mathbf', null,
      'math.parens', 'math.abs', 'math.text', 'math.unit'
    ]
  },
  { kind: 'choose', id: 'group.greek', label: { en: 'Greek Letters', zh: '希腊字母' }, icon: { math: '\\alpha' }, entries: GREEK_IDS },
  { kind: 'choose', id: 'group.symbols', label: { en: 'Symbols', zh: '符号' }, icon: { math: '\\leq' }, entries: SYMBOL_IDS },
  {
    kind: 'choose',
    id: 'group.matrices',
    label: { en: 'Matrices and Cases', zh: '矩阵与分段' },
    icon: { math: '\\left(\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}\\right)' },
    entries: ['math.pmatrix', 'math.bmatrix', 'math.vmatrix', 'math.cases', 'math.aligned']
  },
  { kind: 'choose', id: 'group.chemistry', label: { en: 'Chemistry', zh: '化学' }, icon: { math: '\\ce{H2O}' }, entries: CHEMISTRY_ENTRIES }
]

export function calloutEntries(custom: readonly { id: string }[]): string[] {
  return [...new Set([...CALLOUT_TYPES.map(({ type }) => type), ...custom.map(({ id }) => id)])].map((type) => `md.callout.${type}`)
}

export const MORE_STYLES = ['md.strike', 'md.sup', 'md.sub', 'md.small', 'md.kbd', null, 'md.comment', 'md.clear']
// Separate math, mechanics, electromagnetism, waves and light, and the remaining benches.
export const LAB_ENTRIES = labKinds.flatMap(kind => {
  const id = 'md.lab.' + kind, fence = '```lab ' + kind
  const [en, zh] = labTitles[kind]
  add(id, en, zh, { kind: 'block', template: fence + '\n```\n$0' }, fence)
  return ['projectile', 'field', 'standing', 'piston'].includes(kind) ? [null, id] : [id]
})
const NOTE_INSERTS = [
  'md.table', 'md.codeblock', 'md.codeblock.python', 'md.codeblock.cpp', 'md.codeblock.java', null,
  ...LAB_ENTRIES, null,
  'md.hr', 'md.break', 'md.footnote', 'md.inlineFootnote', 'md.blockId', 'md.anchor', null, 'md.drawing'
]

// Keep the former single buttons and menus available to saved layouts.
export const MARKDOWN_TOOLS: BarItem[] = [
  { kind: 'button', entry: 'md.underline', icon: icon('underline') },
  { kind: 'button', entry: 'md.sup', icon: icon('sup') },
  { kind: 'button', entry: 'md.sub', icon: icon('sub') },
  { kind: 'button', entry: 'md.small', icon: { text: 'Aᴀ' } },
  { kind: 'button', entry: 'md.kbd', icon: icon('keyboard') },
  { kind: 'button', entry: 'md.comment', icon: icon('comment') },
  { kind: 'button', entry: 'md.clear', icon: icon('clear') },
  { kind: 'button', entry: 'md.break', icon: icon('break') },
  { kind: 'button', entry: 'md.drawing', icon: icon('drawing') },
  { kind: 'button', entry: 'md.blockId', icon: { text: '^id', style: 'mono' } },
  { kind: 'button', entry: 'md.anchor', icon: { text: '#id', style: 'mono' } },
  { kind: 'button', entry: 'md.footnote', icon: { text: '[¹]' } },
  { kind: 'button', entry: 'md.inlineFootnote', icon: { text: '^[]', style: 'mono' } },
  { kind: 'choose', id: 'group.more', label: { en: 'More Formatting', zh: '更多格式' }, icon: icon('more'), entries: MORE_STYLES },
  { kind: 'choose', id: 'group.background', label: { en: 'Background Color', zh: '背景色' }, icon: icon('background'), entries: [...BACKGROUND_ENTRIES, null, 'md.background.none'] },
  { kind: 'choose', id: 'group.lists', label: { en: 'Lists', zh: '列表' }, icon: icon('bullet'), entries: ['md.bullet', 'md.ordered', 'md.task'] },
  { kind: 'choose', id: 'group.insert', label: { en: 'Insert', zh: '插入' }, icon: icon('insert'), entries: NOTE_INSERTS },
  {
    kind: 'choose', id: 'group.math', label: { en: 'Common Math', zh: '常用公式' }, icon: { math: '\\footnotesize\\dfrac{x}{y}' },
    entries: MATH_BAR.flatMap((item) => item.kind === 'button' ? [item.entry] : item.kind === 'choose' && item.id === 'group.calculus' ? [null, ...item.entries] : [])
  },
  { kind: 'button', entry: 'md.bold', icon: icon('bold') },
  { kind: 'button', entry: 'md.italic', icon: icon('italic') },
  { kind: 'button', entry: 'md.strike', icon: icon('strike') },
  { kind: 'button', entry: 'md.highlight', icon: icon('highlight') },
  { kind: 'button', entry: 'md.code', icon: icon('code') },
  {
    kind: 'choose',
    id: 'group.textColor',
    label: { en: 'Text Color', zh: '文字颜色' },
    icon: icon('textColor'),
    entries: [...TEXT_COLOR_ENTRIES, null, 'md.color.none']
  },
  { kind: 'button', entry: 'md.center', icon: icon('center') },
  {
    kind: 'choose',
    id: 'group.heading',
    label: { en: 'Paragraph and Heading', zh: '段落与标题' },
    icon: icon('heading'),
    entries: ['md.paragraph', null, 'md.h1', 'md.h2', 'md.h3', 'md.h4', 'md.h5', 'md.h6', null, 'md.center']
  },
  { kind: 'button', entry: 'md.bullet', icon: icon('bullet') },
  { kind: 'button', entry: 'md.ordered', icon: icon('ordered') },
  { kind: 'button', entry: 'md.task', icon: icon('task') },
  { kind: 'button', entry: 'md.quote', icon: icon('quote') },
  {
    kind: 'choose',
    id: 'group.callout',
    label: { en: 'Callout', zh: 'Callout' },
    icon: icon('callout'),
    entries: calloutEntries([])
  },
  { kind: 'button', entry: 'md.link', icon: icon('link') },
  { kind: 'button', entry: 'md.wikilink', icon: { text: '[[]]', style: 'mono' } },
  { kind: 'button', entry: 'md.embed', icon: icon('image') },
  { kind: 'button', entry: 'md.table', icon: icon('table') },
  {
    kind: 'choose',
    id: 'group.codeBlock',
    label: { en: 'Code Block', zh: '代码块' },
    icon: icon('codeBlock'),
    entries: ['md.codeblock', 'md.codeblock.python', 'md.codeblock.cpp', 'md.codeblock.java']
  },
  { kind: 'button', entry: 'md.hr', icon: icon('hr') },
  { kind: 'button', entry: 'md.inlineMath', icon: { text: '$', style: 'serif' } },
  { kind: 'button', entry: 'md.blockMath', icon: { text: '$$', style: 'serif' } },
  ...MATH_BAR.map((item) => (item.kind === 'choose' && item.entries === CHEMISTRY_ENTRIES ? { ...item, entries: NOTE_CHEMISTRY_ENTRIES } : item))
]

export const MARKDOWN_BAR: BarItem[] = [
  'md.bold', 'md.italic', 'md.underline', 'md.highlight', 'md.code', 'group.textColor', 'group.more', '|',
  'group.heading', 'group.lists', 'md.quote', 'group.callout', '|',
  'md.link', 'md.wikilink', 'md.embed', 'group.insert', '|',
  'md.inlineMath', 'md.blockMath', 'group.math', 'group.greek', 'group.symbols', 'group.matrices', 'group.chemistry'
].map((id): BarItem => {
  if (id === '|') return { kind: 'separator' }
  const tool = MARKDOWN_TOOLS.find((item) => item.kind === 'button' ? item.entry === id : item.kind === 'choose' && item.id === id)
  if (!tool) throw new Error(`Unknown format button: ${id}`)
  return tool
})

export const LATEX_BAR: BarItem[] = [
  { kind: 'button', entry: 'tex.bold', icon: icon('bold') },
  { kind: 'button', entry: 'tex.italic', icon: icon('italic') },
  { kind: 'button', entry: 'tex.underline', icon: icon('underline') },
  { kind: 'button', entry: 'tex.emph', icon: { text: 'E', style: 'italic' } },
  { kind: 'button', entry: 'tex.mono', icon: icon('mono') },
  { kind: 'separator' },
  {
    kind: 'choose',
    id: 'group.sectioning',
    label: { en: 'Sectioning', zh: '章节' },
    icon: icon('section'),
    entries: ['tex.part', 'tex.chapter', 'tex.section', 'tex.subsection', 'tex.subsubsection', 'tex.paragraph']
  },
  { kind: 'button', entry: 'tex.itemize', icon: icon('bullet') },
  { kind: 'button', entry: 'tex.enumerate', icon: icon('ordered') },
  {
    kind: 'choose',
    id: 'group.alignment',
    label: { en: 'Alignment', zh: '对齐' },
    icon: icon('center'),
    entries: ['tex.center', 'tex.flushleft', 'tex.flushright']
  },
  {
    kind: 'choose',
    id: 'group.environment',
    label: { en: 'Environment', zh: '环境' },
    icon: icon('environment'),
    entries: [
      'tex.environment', null, 'tex.equation', 'tex.equationStar', 'tex.align', 'tex.alignStar', 'tex.gather', null,
      'tex.figure', 'tex.table', 'tex.tabular', 'tex.minipage', null,
      'tex.description', 'tex.theorem', 'tex.proof', 'tex.verbatim', 'tex.frame'
    ]
  },
  {
    kind: 'choose',
    id: 'group.references',
    label: { en: 'Labels and References', zh: '标签与引用' },
    icon: icon('reference'),
    entries: ['tex.label', 'tex.ref', 'tex.eqref', 'tex.cite', 'tex.footnote', 'tex.href']
  },
  { kind: 'button', entry: 'tex.includegraphics', icon: icon('image') },
  { kind: 'separator' },
  { kind: 'button', entry: 'tex.inlineMath', icon: { text: '\\(\\)', style: 'mono' } },
  { kind: 'button', entry: 'tex.displayMath', icon: { text: '\\[\\]', style: 'mono' } },
  ...MATH_BAR
]

// ---------------------------------------------------------------------------
// Code that the Python and C++ menus insert
// ---------------------------------------------------------------------------

add('py.main', 'Main Guard', '主程序入口', { kind: 'insert', template: 'def main():\n    ${1:pass}\n\n\nif __name__ == "__main__":\n    main()\n$0' }, 'if __name__ == "__main__":')
add(
  'py.def',
  'Function with Docstring',
  '带说明的函数',
  {
    kind: 'insert',
    template:
      'def ${1:name}(${2:x}):\n    """${3:What it does.}\n\n    Args:\n        ${2:x}: $4\n\n    Returns:\n        $5\n    """\n    $0'
  },
  'def f(x): """…"""'
)
add('py.class', 'Class', '类', { kind: 'insert', template: 'class ${1:Name}:\n    def __init__(self, $2):\n        $0' }, 'class Name:')
add(
  'py.dataclass',
  'Data Class',
  '数据类',
  { kind: 'insert', template: 'from dataclasses import dataclass\n\n\n@dataclass\nclass ${1:Point}:\n    ${2:x}: ${3:float}\n    $0' },
  '@dataclass'
)
add('py.forRange', 'for … in range', 'for 循环（range）', { kind: 'insert', template: 'for ${1:i} in range(${2:n}):\n    $0' }, 'for i in range(n):')
add('py.forEnumerate', 'for … in enumerate', 'for 循环（enumerate）', { kind: 'insert', template: 'for ${1:i}, ${2:item} in enumerate(${3:items}):\n    $0' }, 'for i, x in enumerate(xs):')
add('py.while', 'while Loop', 'while 循环', { kind: 'insert', template: 'while ${1:condition}:\n    $0' }, 'while …:')
add('py.if', 'if / elif / else', 'if / elif / else', { kind: 'insert', template: 'if ${1:condition}:\n    $2\nelif ${3:condition}:\n    $4\nelse:\n    $0' }, 'if …: elif …: else:')
add('py.try', 'try / except', 'try / except', { kind: 'insert', template: 'try:\n    $1\nexcept ${2:Exception} as ${3:error}:\n    $0' }, 'try: except:')
add('py.withOpen', 'Read a File', '读取文件', { kind: 'insert', template: 'with open(${1:"data.txt"}, encoding="utf-8") as ${2:file}:\n    ${3:text} = ${2:file}.read()\n$0' }, 'with open(…) as f:')
add('py.listComp', 'List Comprehension', '列表推导式', { kind: 'insert', template: '[${1:x} for ${2:x} in ${3:items}]$0' }, '[x for x in xs]')
add('py.dictComp', 'Dict Comprehension', '字典推导式', { kind: 'insert', template: '{${1:k}: ${2:v} for ${1:k}, ${2:v} in ${3:items}.items()}$0' }, '{k: v for …}')
add('py.lambda', 'Lambda', 'lambda 函数', { kind: 'insert', template: 'lambda ${1:x}: $0' }, 'lambda x: …')
add('py.fprint', 'Print with f-string', 'f-string 输出', { kind: 'insert', template: 'print(f"${1:x} = {${2:x}}")$0' }, 'print(f"{x}")')
add('py.input', 'Read Numbers from Input', '读入一行数字', { kind: 'insert', template: '${1:numbers} = list(map(${2:int}, input().split()))\n$0' }, 'list(map(int, input().split()))')
add('py.numpy', 'Import NumPy and Matplotlib', '导入 NumPy 和 Matplotlib', { kind: 'insert', template: 'import numpy as np\nimport matplotlib.pyplot as plt\n$0' }, 'import numpy as np')
add(
  'py.plot',
  'Plot a Function',
  '画函数图像',
  {
    kind: 'insert',
    template:
      'x = np.linspace(${1:0}, ${2:10}, ${3:200})\ny = ${4:np.sin(x)}\n\nplt.plot(x, y)\nplt.xlabel("${5:x}")\nplt.ylabel("${6:y}")\nplt.grid(True)\nplt.show()\n$0'
  },
  'plt.plot(x, y)'
)
add('py.timer', 'Time Some Code', '计时', { kind: 'insert', template: 'import time\n\nstart = time.perf_counter()\n$1\nprint(f"{time.perf_counter() - start:.3f} s")\n$0' }, 'time.perf_counter()')
add(
  'py.argparse',
  'Command-line Arguments',
  '命令行参数',
  {
    kind: 'insert',
    template:
      'import argparse\n\nparser = argparse.ArgumentParser(description="${1:What the program does.}")\nparser.add_argument("${2:path}")\nargs = parser.parse_args()\n$0'
  },
  'argparse'
)

add(
  'c.program',
  'Program',
  '程序骨架',
  { kind: 'insert', template: '#include <stdio.h>\n\nint main(void) {\n    puts("${1:Hello, world!}");\n    $0\n    return 0;\n}\n' },
  'int main(void) { … }'
)
add(
  'c.readInt',
  'Read an Integer',
  '读入整数',
  { kind: 'insert', template: 'int ${1:x};\nif (scanf("%d", &${1:x}) != 1) {\n    return 1;\n}\n$0' },
  'scanf("%d", &x)'
)
add('c.printInt', 'Print an Integer', '输出整数', { kind: 'insert', template: 'printf("%d\\n", ${1:x});\n$0' }, 'printf("%d\\n", x)')
add(
  'c.arrayPointer',
  'Array and Pointer',
  '数组与指针',
  { kind: 'insert', template: 'int ${1:values}[] = {${2:1, 2, 3}};\nint *${3:p} = ${1:values};\nprintf("%d\\n", *${3:p});\n$0' },
  'int *p = values'
)
add(
  'cpp.program',
  'Program',
  '程序骨架',
  { kind: 'insert', template: '#include <iostream>\n#include <vector>\n\nint main() {\n    $0\n    return 0;\n}\n' },
  'int main() { … }'
)
add(
  'cpp.fastio',
  'Fast Input and Output',
  '快速输入输出',
  { kind: 'insert', template: 'std::ios::sync_with_stdio(false);\nstd::cin.tie(nullptr);\n$0' },
  'sync_with_stdio(false)'
)
add('cpp.for', 'for Loop', 'for 循环', { kind: 'insert', template: 'for (${1:int} ${2:i} = 0; ${2:i} < ${3:n}; ++${2:i}) {\n    $0\n}' }, 'for (int i = 0; i < n; ++i)')
add('cpp.forRange', 'Range-based for', '范围 for 循环', { kind: 'insert', template: 'for (${1:const auto&} ${2:x} : ${3:items}) {\n    $0\n}' }, 'for (auto& x : xs)')
add('cpp.while', 'while Loop', 'while 循环', { kind: 'insert', template: 'while (${1:condition}) {\n    $0\n}' }, 'while (…)')
add('cpp.if', 'if / else', 'if / else', { kind: 'insert', template: 'if (${1:condition}) {\n    $2\n} else {\n    $0\n}' }, 'if (…) else')
add('cpp.switch', 'switch', 'switch', { kind: 'insert', template: 'switch (${1:value}) {\ncase ${2:0}:\n    $3\n    break;\ndefault:\n    $0\n    break;\n}' }, 'switch (…)')
add('cpp.function', 'Function', '函数', { kind: 'insert', template: '${1:int} ${2:name}(${3:int x}) {\n    $0\n}' }, 'int f(int x)')
add('cpp.template', 'Function Template', '函数模板', { kind: 'insert', template: 'template <typename ${1:T}>\n${2:T} ${3:name}(${4:const T& x}) {\n    $0\n}' }, 'template <typename T>')
add(
  'cpp.class',
  'Class',
  '类',
  { kind: 'insert', template: 'class ${1:Name} {\npublic:\n    ${1:Name}($2);\n\nprivate:\n    $0\n};' },
  'class Name { … };'
)
add('cpp.struct', 'Struct', '结构体', { kind: 'insert', template: 'struct ${1:Point} {\n    ${2:double} ${3:x};\n    $0\n};' }, 'struct Point { … };')
add(
  'cpp.readVector',
  'Read n Numbers',
  '读入 n 个数',
  { kind: 'insert', template: 'int ${1:n};\nstd::cin >> ${1:n};\nstd::vector<${2:int}> ${3:a}(${1:n});\nfor (auto& x : ${3:a}) std::cin >> x;\n$0' },
  'std::cin >> n; vector a(n)'
)
add('cpp.sort', 'Sort with a Comparison', '自定义排序', { kind: 'insert', template: 'std::sort(${1:a}.begin(), ${1:a}.end(), [](const auto& ${2:x}, const auto& ${3:y}) {\n    return ${2:x} < ${3:y};\n});\n$0' }, 'std::sort(…, lambda)')
add('cpp.map', 'Loop over a Map', '遍历 map', { kind: 'insert', template: 'for (const auto& [${1:key}, ${2:value}] : ${3:counts}) {\n    $0\n}' }, 'for (auto& [k, v] : m)')
add('cpp.cout', 'Print', '输出', { kind: 'insert', template: 'std::cout << ${1:x} << \'\\n\';\n$0' }, 'std::cout << x')
add('cpp.headerGuard', 'Header Guard', '头文件保护', { kind: 'insert', template: '#pragma once\n\n$0' }, '#pragma once')

export const PYTHON_TEMPLATES: (string | null)[] = [
  'py.main', 'py.def', 'py.class', 'py.dataclass', null,
  'py.forRange', 'py.forEnumerate', 'py.while', 'py.if', 'py.try', null,
  'py.listComp', 'py.dictComp', 'py.lambda', 'py.fprint', null,
  'py.withOpen', 'py.input', 'py.argparse', 'py.timer', null,
  'py.numpy', 'py.plot'
]

add('java.program', 'Java Program', 'Java 程序', { kind: 'insert', template: 'public class Main {\n    public static void main(String[] args) {\n        $0\n    }\n}\n' })
add('java.main', 'Main Method', 'main 方法', { kind: 'insert', template: 'public static void main(String[] args) {\n    $0\n}' })
add('java.print', 'Print', '输出', { kind: 'insert', template: 'System.out.println(${1:value});\n$0' })
add('java.input', 'Read Input', '读入数据', { kind: 'insert', template: 'java.util.Scanner in = new java.util.Scanner(System.in);\nint ${1:n} = in.nextInt();\n$0' })
add('java.for', 'Enhanced for Loop', '增强 for 循环', { kind: 'insert', template: 'for (${1:String} ${2:item} : ${3:items}) {\n    $0\n}' })
add('java.method', 'Method', '方法', { kind: 'insert', template: 'static ${1:int} ${2:name}(${3:int x}) {\n    $0\n}' })
add('java.class', 'Class', '类', { kind: 'insert', template: 'class ${1:Name} {\n    $0\n}' })
add('java.try', 'Try / Catch', '捕获异常', { kind: 'insert', template: 'try {\n    $1\n} catch (${2:Exception} e) {\n    $0\n}' })
export const JAVA_TEMPLATES: (string | null)[] = [
  'java.program', 'java.main', 'java.class', 'java.method', null, 'java.print', 'java.input', 'cpp.for', 'java.for', 'cpp.while', 'cpp.if', 'java.try'
]

export const CPP_TEMPLATES: (string | null)[] = [
  'cpp.program', 'cpp.fastio', 'cpp.headerGuard', null,
  'cpp.for', 'cpp.forRange', 'cpp.while', 'cpp.if', 'cpp.switch', null,
  'cpp.function', 'cpp.template', 'cpp.class', 'cpp.struct', null,
  'cpp.readVector', 'cpp.sort', 'cpp.map', 'cpp.cout'
]

// The basic control-flow and declaration snippets use the same syntax in C and C++.
export const C_TEMPLATES: (string | null)[] = [
  'c.program', 'c.readInt', 'c.printInt', 'c.arrayPointer', null,
  'cpp.for', 'cpp.while', 'cpp.if', 'cpp.switch', null,
  'cpp.function', 'cpp.struct', 'cpp.headerGuard'
]

/** All statically registered commands. */
export function allFormatEntries(): readonly FormatEntry[] {
  return entries
}

/** A label in the interface language. */
export function labelIn(label: Label, locale: string): string {
  return locale.startsWith('zh') ? label.zh : label.en
}

/** How an aid is named in a menu or a tooltip: its name and what it writes. */
export function describeEntry(entry: FormatEntry, locale: string): string {
  const name = labelIn(entry.label, locale)
  return entry.syntax && entry.syntax !== name ? `${name}    ${entry.syntax}` : name
}
