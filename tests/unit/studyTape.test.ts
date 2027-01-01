import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { frontMatter } from '../../src/renderer/src/editor/frontMatter'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { wikiLinkSyntax } from '../../src/renderer/src/editor/wikiLinkSyntax'
import { addTape, erasePairs, lineTools, tapeTargets } from '../../src/renderer/src/editor/tapeRanges'
import { withoutHidden } from '../../src/shared/noteMarkdown'

function note(doc: string): EditorState {
  return EditorState.create({ doc, extensions: [
    markdown({ base: markdownLanguage, extensions: [mathSyntax, wikiLinkSyntax, frontMatter, obsidianSyntax] })
  ] })
}

function cover(state: EditorState, from = 0, to = state.doc.length) {
  return state.update({ changes: addTape(tapeTargets(state, from, to)) }).state
}

describe('study tape', () => {
  it('covers a backwards drag, preserving the answer through export and removal', () => {
    const before = note('借书用 borrow。')
    const after = cover(before, 10, 4)
    expect(after.doc.toString()).toBe('借书用 %%tape%%borrow%%/tape%%。')
    expect(withoutHidden(after.doc.toString())).toBe(before.doc.toString())
    expect(cover(after, 5, 18).doc.toString()).toBe(after.doc.toString())
    const { tapes } = lineTools(after, after.doc.line(1))
    expect(after.update({ changes: erasePairs(tapes) }).newDoc.toString()).toBe(before.doc.toString())
  })

  it('splits lines and skips list markers, comments, code, links and formulas', () => {
    const before = note('# 复习\n\n- **借入** 和 `lend`\n- $x+y$ [[笔记]] [label](dest) %%why%%\n\n~~~js\nanswer()\n~~~')
    const after = cover(before)
    expect(after.doc.line(1).text).toBe('# %%tape%%复习%%/tape%%')
    expect(after.doc.line(3).text).toBe('- **%%tape%%借入%%/tape%%** %%tape%%和%%/tape%% `lend`')
    for (const n of [4, 6, 7, 8]) expect(after.doc.line(n).text).toBe(before.doc.line(n).text)
    expect(withoutHidden(after.doc.toString())).toBe(withoutHidden(before.doc.toString()))
  })

  it('leaves literal and unpaired markers visible and ignores empty drags', () => {
    const state = note('`%%tape%%a%%/tape%%` %%tape%%b')
    expect(lineTools(state, state.doc.line(1)).tapes).toHaveLength(0)
    expect(tapeTargets(state, 2, 2)).toEqual([])
    expect(cover(note('---\nx: label\n---\n')).doc.toString()).toBe('---\nx: label\n---\n')
  })

  it('targets only paired styles, including nested styles and color, keeping tapes, code and unrelated attributes', () => {
    const state = note('**==%%tape%%力%%/tape%%==** <u>m</u> <span style="color: var(--color-red)">a</span> <span id="b">b</span> `**x**`')
    const { formats } = lineTools(state, state.doc.line(1))
    expect(state.update({ changes: erasePairs(formats) }).newDoc.toString())
      .toBe('%%tape%%力%%/tape%% m a <span id="b">b</span> `**x**`')
  })
})
