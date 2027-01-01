import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState, StateEffect } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { describe, expect, it, vi } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { macrosChanged, mathItems } from '../../src/renderer/src/editor/noteMath'
import { readingField, setReading } from '../../src/renderer/src/editor/reading'
import { setMathMacros } from '../../src/shared/mathMacros'
import * as units from '../../src/shared/check/units'

vi.mock('../../src/renderer/src/i18n', async () => {
  const { createTranslator } = await import('../../src/shared/i18n')
  return { t: createTranslator('en') }
})
vi.mock('../../src/renderer/src/settings', async () => {
  const { DEFAULT_SETTINGS } = await import('../../src/shared/settings')
  return { getSettings: () => DEFAULT_SETTINGS }
})

const { mathPreview } = await import('../../src/renderer/src/editor/mathPreview')
const { plotPreview } = await import('../../src/renderer/src/editor/plotPreview')
const { noteChecker } = await import('../../src/renderer/src/editor/stepCheck')
const language = markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })

function editor(doc: string, preview: Extension = [], selection?: EditorSelection): EditorState {
  const state = EditorState.create({ doc, selection, extensions: [language, EditorState.allowMultipleSelections.of(true), readingField, preview] })
  // The initial parse can yield on busy workers. Publish the full tree as an EditorView would.
  const tree = ensureSyntaxTree(state, state.doc.length, 5000)
  if (!tree) throw new Error('Preview fixture did not finish parsing')
  return tree === syntaxTree(state) ? state : state.update({}).state
}

function decorations(state: EditorState): DecorationSet {
  return state.facet(EditorView.decorations).find((set): set is DecorationSet => typeof set !== 'function' && set.size > 0)!
}

function ranges(state: EditorState) {
  const spans: unknown[] = []
  for (let it = decorations(state).iter(); it.value; it.next()) {
    spans.push([it.from, it.to, it.value.spec.class, it.value.spec.widget])
  }
  return spans
}

describe('selection-only updates', () => {
  const plots = 'Prose $a=2$\n\n~~~plot\ny = a x\n~~~\n\n~~~plot\ny = a x\n~~~\n'
  const math = 'Prose $a=2$%%nocheck%%\n\n%%nocheck%%\n$$\nb=3\n$$\n'
  for (const [label, doc, preview, token] of [['plot', plots, plotPreview, '~~~'], ['math', math, mathPreview, '$']] as const) {
    it('reuses ' + label + ' previews until the touched sources change', () => {
      const at = doc.indexOf(token)
      const start = editor(doc, preview)
      const move = (s: EditorState, anchor: number) => s.update({ selection: { anchor } }).state
      const prose = move(start, 2)
      expect(decorations(prose)).toBe(decorations(start))
      const edge = move(prose, at)
      expect(decorations(edge)).not.toBe(decorations(prose))
      expect(decorations(move(edge, at + 2))).toBe(decorations(edge))
      expect(ranges(edge.update({ effects: setReading.of(true) }).state)).toEqual(ranges(start))
      expect(decorations(edge.update({ effects: macrosChanged.of(null) }).state)).not.toBe(decorations(edge))
      let state = edge
      for (let i = 0; i < doc.length - 3; i++) {
        const selection = EditorSelection.create([EditorSelection.cursor(i), EditorSelection.range(i + 2, doc.length - 1)])
        state = state.update({ selection }).state
        expect(ranges(state)).toEqual(ranges(editor(doc, preview, selection)))
      }
    })
  }

  it('invalidates earlier plot values when a definition changes', () => {
    const state = editor(plots, plotPreview)
    const from = plots.indexOf('2')
    const changed = state.update({ changes: { from, to: from + 1, insert: '3' } }).state
    expect(ranges(changed)).not.toEqual(ranges(state))
    expect(ranges(changed)).toEqual(ranges(editor(plots.replace('2', '3'), plotPreview)))
  })
})

describe('shared note scans and unit findings', () => {
  it('shares only within the same parsed document', () => {
    const state = EditorState.create({ doc: '$a=2$' })
    expect(mathItems(state)).toEqual([])
    const parsed = state.update({ effects: StateEffect.appendConfig.of(language) }).state
    const items = mathItems(parsed)
    expect(items).toHaveLength(1)
    expect(mathItems(parsed.update({ selection: { anchor: 1 } }).state)).toBe(items)
    expect(mathItems(parsed.update({ changes: { from: 0, insert: ' ' } }).state)[0].from).toBe(items[0].from + 1)
  })

  it('moves each raw finding by its own offset and rechecks on semantic changes', () => {
    const spy = vi.spyOn(units, 'checkUnits')
    const check = noteChecker()
    const options = { steps: false, units: true, scope: 'section' } as const
    const doc = '$[x] = L$ and $[t] = T$\n\n$x+t$\n\n$t+x$'
    const changed = 'intro\n\n' + doc.replace('and', 'followed by').replace('$t+x$', 'now $t+x$')
    try {
      expect(check(editor(doc), options).unitFindings).toHaveLength(2)
      const moved = check(editor(changed), options)
      expect(spy).toHaveBeenCalledTimes(1)
      expect(moved.unitFindings).toEqual(units.checkUnits(moved.items))
      spy.mockClear()
      expect(check(editor(changed.replace('$x+t$', '$x+t$%%nocheck%%')), options).unitFindings).toHaveLength(1)
      check(editor(changed), { ...options, scope: 'file' })
      check(editor(changed), { ...options, steps: true })
      setMathMacros('\\newcommand{\\foo}{2}')
      check(editor(changed), { ...options, steps: true })
      expect(spy).toHaveBeenCalledTimes(4)
    } finally {
      setMathMacros('')
      spy.mockRestore()
    }
  })

  it('does not reuse a side after units change or a new section starts', () => {
    const doc = '# A\n$x+t$\n\n$[x]=L$ and $[t]=T$\n\n$x+t$\n\n$[t]=L$\n\n$x+t$\n\n# B\n$x+t$'
    const findings = units.checkUnits(mathItems(editor(doc)))
    expect(findings.map(({ from, to }) => doc.slice(from, to))).toEqual(['x+t'])
  })
})
