import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { EditorView, tooltips } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import type { EditingStyle } from '../../../shared/settings'
import { diagnosticTooltips } from './diagnosticTooltips'
import { tooltipSpace } from './hoverLayout'
import { callouts } from './callouts'
import { codeBlocks } from './codeBlocks'
import { pythonHighlight } from './pythonHighlight'
import { mathBracketMatching, mathHighlight } from './mathHighlight'
import { livePreview } from './livePreview'
import { hideMarkers } from './hideMarkers'
import { boldHan } from './boldHan'
import { mathPreview } from './mathPreview'
import { blockDrag } from './blockDrag'
import { plotPreview } from './plotPreview'
import { diagramPreview } from './diagramPreview'
import { smilesPreview } from './structurePreview'
import { chemBlockPreview } from './chemBlockPreview'
import { labPreview } from './labPreview'
import { latexStyles } from './latexSyntax'
import { mathMarkTag, mathTag } from './mathSyntax'
import { blockLabels } from './blockLabels'
import { obsidianMarkup } from './obsidianMarkup'
import { wikiLinks } from './wikiLinks'

/**
 * The editor takes all of its colors from CSS variables defined in
 * styles.css, so it follows the light and dark themes without being rebuilt.
 */
const baseRules = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--text)',
    backgroundColor: 'var(--surface)',
    fontSize: '15px'
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-python-escape, .cm-python-escape span': { color: 'var(--syntax-keyword)' },
  '.cm-scroller': {
    fontFamily: 'var(--font-mono)',
    lineHeight: '1.6',
    overflow: 'auto'
  },
  '.cm-content': {
    '--editor-top-padding': '20px',
    padding: 'var(--editor-top-padding) 0 40vh',
    caretColor: 'var(--accent)'
  },
  '.cm-line': { padding: '0 var(--editor-inline-padding, 24px)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
    { backgroundColor: 'var(--selection)' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-gutters': {
    backgroundColor: 'var(--surface)',
    color: 'var(--text-faint)',
    border: 'none',
    paddingLeft: '8px'
  },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--text-muted)' },
  '.cm-foldPlaceholder': {
    backgroundColor: 'var(--hover)',
    border: 'none',
    color: 'var(--text-muted)'
  },
  '.cm-panels': {
    backgroundColor: 'var(--chrome)',
    color: 'var(--text)',
    borderColor: 'var(--border)'
  },
  // The find bar floats over the top right corner instead of pushing the text down.
  '.cm-panels.cm-panels-top': {
    position: 'absolute',
    top: '0',
    right: '18px',
    left: 'auto',
    border: '1px solid var(--border-strong)',
    borderTop: 'none',
    borderRadius: '0 0 8px 8px',
    backgroundColor: 'var(--chrome)',
    boxShadow: 'var(--shadow)'
  },
  '.cm-panels.cm-panels-bottom': { borderTop: '1px solid var(--border)' },
  '.cm-textfield': {
    backgroundColor: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: '4px'
  },
  '.cm-button': {
    backgroundImage: 'none',
    backgroundColor: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: '4px'
  },
  '.cm-selectionMatch': { backgroundColor: 'var(--selection-match)' },
  '.cm-searchMatch': { backgroundColor: 'var(--search-match)' },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--search-match-active)' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    backgroundColor: 'var(--hover)',
    outline: '1px solid var(--border-strong)'
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: '6px',
    boxShadow: 'var(--shadow)'
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': {
    fontFamily: 'var(--font-mono)',
    fontSize: '12.5px',
    maxHeight: '15em',
    padding: '3px'
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '2px 8px', borderRadius: '4px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    backgroundColor: 'var(--accent)',
    color: 'var(--on-accent)'
  },
  '.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '600' },
  '.cm-completionDetail': { color: 'var(--text-muted)', fontStyle: 'normal', marginLeft: '1em' },
  'li[aria-selected] .cm-completionDetail': { color: 'inherit', opacity: '0.8' },
  // What a language server says about a name: its signature and documentation.
  '.cm-tooltip.cm-completionInfo': {
    maxWidth: '28em',
    maxHeight: '16em',
    overflow: 'auto',
    padding: '6px 10px',
    fontSize: '12.5px',
    lineHeight: '1.45'
  },
  // A formula a label names, beside the label chosen after `\eqref{`.
  // Wide enough for a formula's number at its right not to run into it.
  '.cm-reference-info': { fontFamily: 'var(--font-ui)', minWidth: '16em' },
  '.cm-reference-info-headings': { color: 'var(--text-muted)', marginBottom: '4px' },
  '.cm-reference-info-math .katex-display': { margin: '2px 0' },
  '.cm-tooltip.cm-lsp-signature-tooltip': {
    maxWidth: '36em',
    maxHeight: '9.5em',
    overflowY: 'auto',
    padding: '5px 10px',
    fontSize: '12.5px',
    lineHeight: '1.45'
  },
  '.cm-tooltip.cm-lsp-signature-tooltip.cm-lsp-signature-multiple': { paddingLeft: '2.8em' },
  '.cm-lsp-signature-tooltip .cm-lsp-signature-num': { left: '8px', top: '7px' },
  '.cm-lsp-signature-tooltip .cm-lsp-signature': { fontFamily: 'var(--font-mono)' },
  '.cm-lsp-signature-tooltip .cm-lsp-active-parameter': { color: 'var(--accent)' },
  '.cm-lsp-signature-tooltip .cm-lsp-signature-num.cm-lsp-signature-num': { color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' },
  '.cm-lsp-signature-tooltip .cm-lsp-documentation': { color: 'var(--text-muted)', marginTop: '4px', fontSize: '12px' },
  '.cm-lsp-documentation pre, .cm-lsp-documentation code': { fontFamily: 'var(--font-mono)', fontSize: '12px' },
  '.cm-lsp-documentation pre': { whiteSpace: 'pre-wrap' },
  '.cm-lsp-completion-detail': { margin: '0 0 4px', color: 'var(--text-muted)' },
  '.cm-completionIcon': { width: '1.1em', paddingRight: '0.5em', opacity: '0.75', color: 'var(--accent)' },
  'li[aria-selected] .cm-completionIcon': { color: 'inherit' },
  // A math command typeset after its name, as α after \alpha.
  '.cm-completionMath': { marginLeft: '0.8em', fontSize: '1.05em', opacity: '0.9', pointerEvents: 'none' },
  '.cm-completionMath .katex': { fontSize: '1em' }
})

/**
 * Tooltips stay below the title bar: one over the first lines of an editor
 * opens under them instead of covering the window's buttons, where the
 * pointer, crossing it on the way, would keep it open.
 */
const belowTitleBar = tooltips({
  tooltipSpace: (view) => {
    const space = tooltipSpace(view)
    // Diagnostic cards move 6px away from the mark to make room for their arrow.
    if (view.dom.querySelector('.cm-tooltip-hover .check-pointer')) {
      space.top += 6
      space.bottom -= 6
      // A plain lint range can get a second section when code documentation
      // arrives. Choose its side before that reply, even for a short warning.
      const mark = view.contentDOM.querySelector('.cm-lintRange:hover:not(.cm-spell-mark, .cm-grammar-mark, .cm-step-mark, .cm-step-branch)')
      if (mark) {
        const rect = mark.getBoundingClientRect()
        if (rect.top - space.top < space.bottom - rect.bottom) space.top = Math.max(space.top, rect.top)
      }
    }
    // A code hover shares its tooltip host with diagnostics. Keep that host in
    // the editor column, even when the pointer is right beside a divider.
    if (view.dom.querySelector('.cm-lsp-hover-tooltip')) {
      const { left, right, width } = view.dom.getBoundingClientRect()
      if (width >= 240) return { ...space, left: Math.max(space.left, left + 6), right: Math.min(space.right, right - 6) }
    }
    return space
  }
})

const baseTheme: Extension = [baseRules, belowTitleBar, diagnosticTooltips]

// Semantic markers alongside the user's font and color choices. The line
// decoration in CSS applies once even for a heading containing math or links.
const headingLevels = syntaxHighlighting(HighlightStyle.define([
  { tag: t.heading1, class: 'cm-note-heading-1' },
  { tag: t.heading2, class: 'cm-note-heading-2' },
  { tag: t.heading3, class: 'cm-note-heading-3' }
]))

/** Prose files read like a page: a proportional font and a comfortable measure. */
const proseTheme = EditorView.theme({
  // The text column sits in the middle, with the line numbers, if they are
  // shown, right beside it instead of at the far edge.
  // Only while it fits: centring a column wider than the window would push
  // its left edge out of reach of the scroll bar.
  '.cm-scroller': { fontFamily: 'var(--font-prose)', lineHeight: '1.7', justifyContent: 'safe center' },
  '.cm-content': {
    flex: '0 1 var(--note-width)',
    maxWidth: 'var(--note-width)',
    // The text wraps at the column's width even beside a formula or a table
    // wider than it, which scrolls sideways in its own box instead.
    minWidth: '0',
    fontSize: 'var(--editor-font-size)'
  },
  '.cm-gutters': { backgroundColor: 'transparent' },
  // Everything in a quote is muted, typeset formulas too; a callout sets the
  // color back.
  '.cm-quote-line, .cm-quote-frame': { color: 'var(--quote-color, var(--text-muted))' },
  '.cm-quote-line': { boxShadow: 'inset 3px 0 0 var(--border-strong)' },
  '.cm-code-line': {
    fontFamily: 'var(--font-mono)',
    fontSize: '0.92em',
    backgroundColor: 'var(--hover)'
  },
  '.cm-code-line-first': { borderRadius: '6px 6px 0 0', paddingTop: '4px' },
  '.cm-code-line-last': { borderRadius: '0 0 6px 6px', paddingBottom: '4px' },
  '.cm-code-line-first.cm-code-line-last': { borderRadius: '6px' },
  // The size is set on the line, so the code inside is not shrunk a second time.
  '.cm-code-line span': { fontSize: 'inherit' }
})

/** A note shown as its source: the same page layout, in a fixed-width font. */
const sourceTheme = EditorView.theme({
  '.cm-scroller': { lineHeight: '1.7', justifyContent: 'safe center' },
  '.cm-content': {
    flex: '0 1 var(--note-width)',
    maxWidth: 'var(--note-width)',
    minWidth: '0',
    fontSize: 'calc(var(--editor-font-size) * 0.9)'
  },
  '.cm-gutters': { backgroundColor: 'transparent' }
})

/** Colors for program text, in code files and in the code blocks of notes. */
const codeColors = [
  ...latexStyles,
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syntax-comment)', fontStyle: 'italic' },
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword], color: 'var(--syntax-keyword)' },
  { tag: [t.string, t.special(t.string), t.character], color: 'var(--syntax-string)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--syntax-number)' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.macroName], color: 'var(--syntax-function)' },
  { tag: [t.typeName, t.className, t.namespace], color: 'var(--syntax-type)' },
  { tag: [t.tagName, t.attributeName], color: 'var(--syntax-keyword)' },
  { tag: t.definition(t.variableName), color: 'var(--text)' },
  { tag: [t.operator, t.punctuation, t.bracket], color: 'var(--text-muted)' },
  { tag: t.invalid, color: 'var(--danger)' },
  // Math in a note, where it is shown as source.
  { tag: mathTag, color: 'var(--syntax-type)' },
  { tag: mathMarkTag, color: 'var(--text-faint)' }
]

/** Colors for Markdown shown as source: structure stands out, sizes stay the same. */
const sourceHighlightStyle = HighlightStyle.define([
  { tag: t.heading, color: 'var(--accent)', fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  // Quotes first: a link inside a quote or a callout keeps the link's color.
  { tag: t.quote, color: 'var(--quote-color, var(--text-muted))' },
  { tag: [t.link, t.url], color: 'var(--accent)' },
  { tag: t.monospace, color: 'var(--syntax-string)' },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: 'var(--text-faint)' },
  ...codeColors
])

const highlightStyle = HighlightStyle.define([
  // Colors that the color theme or the settings may give; plain text color otherwise.
  { tag: t.heading1, fontSize: '1.6em', '--heading-scale': '1.6', fontWeight: '700', lineHeight: '1.3', color: 'var(--h1-color, inherit)', fontFamily: 'var(--font-heading, inherit)' },
  { tag: t.heading2, fontSize: '1.35em', '--heading-scale': '1.35', fontWeight: '700', lineHeight: '1.3', color: 'var(--h2-color, inherit)', fontFamily: 'var(--font-heading, inherit)' },
  { tag: t.heading3, fontSize: '1.15em', '--heading-scale': '1.15', fontWeight: '700', color: 'var(--h3-color, inherit)', fontFamily: 'var(--font-heading, inherit)' },
  { tag: t.heading4, fontWeight: '700', color: 'var(--h4-color, inherit)', fontFamily: 'var(--font-heading, inherit)' },
  { tag: t.heading5, fontWeight: '700', color: 'var(--h5-color, inherit)', fontFamily: 'var(--font-heading, inherit)' },
  { tag: t.heading6, fontWeight: '700', color: 'var(--h6-color, inherit)', fontFamily: 'var(--font-heading, inherit)' },
  // Quotes and inline styles share a span. Let emphasis and links override the quote color.
  { tag: t.quote, color: 'var(--quote-color, var(--text-muted))' },
  { tag: t.strong, fontWeight: '700', color: 'var(--bold-color, inherit)' },
  { tag: t.emphasis, fontStyle: 'italic', color: 'var(--italic-color, inherit)' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: t.link, color: 'var(--link-color, var(--accent))' },
  { tag: t.url, color: 'var(--link-color, var(--accent))' },
  // Code in a heading is in the same span as the heading's words, and this
  // rule comes later, so it gives the size: smaller than the heading by as
  // much as code elsewhere is smaller than the text, not the text's size.
  { tag: t.monospace, fontFamily: 'var(--font-mono)', fontSize: 'calc(0.92em * var(--heading-scale, 1))' },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: 'var(--text-faint)' },
  ...codeColors
])

export function editorTheme(prose: boolean, latex = false): Extension {
  // Earlier themes win, so the prose overrides come first.
  return [latex ? sourceTheme : prose ? [proseTheme, boldHan] : [], baseTheme, syntaxHighlighting(highlightStyle), pythonHighlight]
}

/** The look of a Markdown note in each editing mode. */
export function markdownTheme(mode: EditingStyle, readOnly: boolean, draggable = true): Extension {
  switch (mode) {
    case 'live':
      return [
        proseTheme,
        headingLevels,
        boldHan,
        baseTheme,
        syntaxHighlighting(highlightStyle),
        pythonHighlight,
        codeBlocks,
        mathHighlight,
        mathPreview,
        plotPreview,
        diagramPreview,
        smilesPreview,
        chemBlockPreview,
        labPreview,
        callouts(true),
        livePreview(true, readOnly),
        hideMarkers,
        wikiLinks({ hideMarks: true, images: true }),
        obsidianMarkup({ hideMarks: true, colored: true }),
        blockLabels(true),
        readOnly || !draggable ? [] : blockDrag
      ]
    case 'live-marks':
      return [
        proseTheme,
        headingLevels,
        boldHan,
        baseTheme,
        syntaxHighlighting(highlightStyle),
        pythonHighlight,
        codeBlocks,
        mathHighlight,
        mathPreview,
        plotPreview,
        diagramPreview,
        smilesPreview,
        chemBlockPreview,
        labPreview,
        callouts(false),
        livePreview(false),
        wikiLinks({ hideMarks: false, images: true }),
        obsidianMarkup({ hideMarks: false, colored: true }),
        blockLabels(false),
        draggable ? blockDrag : []
      ]
    case 'source-highlight':
      return [
        sourceTheme,
        baseTheme,
        syntaxHighlighting(sourceHighlightStyle),
        pythonHighlight,
        mathHighlight,
        wikiLinks({ hideMarks: false, images: false }),
        obsidianMarkup({ hideMarks: false, colored: true })
      ]
    case 'source':
      return [
        sourceTheme,
        baseTheme,
        // No colors, but the bracket at the cursor in math is still shown with its partner.
        mathBracketMatching,
        wikiLinks({ hideMarks: false, images: false, colored: !readOnly }),
        obsidianMarkup({ hideMarks: false, colored: false })
      ]
  }
}

/**
 * The look of the text in a table cell being edited (tableCells.ts): a
 * note's in live preview, without what only whole lines have, such as
 * headings, code blocks and callouts.
 */
export function cellTheme(marks: boolean): Extension {
  return [
    diagnosticTooltips,
    boldHan,
    syntaxHighlighting(highlightStyle),
    mathHighlight,
    mathPreview,
    marks ? hideMarkers : [],
    wikiLinks({ hideMarks: marks, images: true }),
    obsidianMarkup({ hideMarks: marks, colored: true })
  ]
}
