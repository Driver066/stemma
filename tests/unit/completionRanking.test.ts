import { CompletionContext } from '@codemirror/autocomplete'
import type { Completion, CompletionResult, CompletionSource } from '@codemirror/autocomplete'
import { EditorState } from '@codemirror/state'
import { beforeEach, describe, expect, it } from 'vitest'
import { forgetPicks, matchWord, rankedSource, recalledPick, rememberPick } from '../../src/renderer/src/editor/completionRanking'

// Picks are kept in localStorage, which the tests stand in for.
const store = new Map<string, string>()
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key)
  }
})

const matches = (typed: string, label: string): boolean => matchWord(typed, label) !== null
const score = (typed: string, label: string): number => matchWord(typed, label)?.score ?? -Infinity

describe('matching a name', () => {
  it('finds a name by the starts of its words', () => {
    expect(matches('ke', 'kinetic_energy')).toBe(true)
    expect(matches('kinEn', 'kinetic_energy')).toBe(true)
    expect(matches('aoc', 'area_of_circle')).toBe(true)
    expect(matches('gF', 'getFoo')).toBe(true)
    expect(matches('ee', 'kinetic_energy')).toBe(false)
  })

  it('finds a name by its letters in order only from three letters on, in the case of its first', () => {
    expect(matches('lsp', 'linspace')).toBe(true)
    expect(matches('\\veps', '\\varepsilon')).toBe(true)
    expect(matches('ls', 'linspace')).toBe(false)
    expect(matches('pri', 'PermissionError')).toBe(false)
    expect(matches('pri', 'print')).toBe(true)
  })

  it('puts a prefix first, then the starts of words, then letters with gaps', () => {
    expect(score('kin', 'kinetic_energy')).toBeGreaterThan(score('ke', 'kinetic_energy'))
    expect(score('Kin', 'Kinetic')).toBeGreaterThan(score('kin', 'Kinetic'))
    expect(score('ke', 'kinetic_energy')).toBeGreaterThan(score('lsp', 'linspace'))
  })

  it('stays quick for a long name of many words that does not match', () => {
    const started = performance.now()
    expect(matchWord('a'.repeat(14) + 'b', Array(28).fill('a').join('_'))).toBeNull()
    expect(performance.now() - started).toBeLessThan(100)
  })

  it('gives the parts matched, after the backslash of a command', () => {
    expect(matchWord('ke', 'kinetic_energy')?.ranges).toEqual([0, 1, 8, 9])
    expect(matchWord('\\fr', '\\frac')?.ranges).toEqual([1, 3])
  })

  it('finds math commands and symbols by letters in order', () => {
    expect(matchWord('\\lra', '\\leftrightarrow')).not.toBeNull()
    expect(matchWord('\\vareps', '\\varepsilon')).not.toBeNull()
    expect(matchWord('v_{m', 'v_{max}')).not.toBeNull()
    expect(matchWord('v_0', 'v_{0}')).not.toBeNull()
  })
})

/** A source that counts how often it is asked, offering `labels` for the name before the cursor. */
function counting(labels: (string | Completion)[]): { source: CompletionSource; asked: () => number } {
  let asked = 0
  const options = labels.map((label) => (typeof label === 'string' ? { label } : label))
  const source: CompletionSource = (context) => {
    asked++
    const word = context.matchBefore(/\w*$/)
    return { from: word?.from ?? context.pos, options }
  }
  return { source, asked: () => asked }
}

async function ask(source: CompletionSource, doc: string, pos = doc.length): Promise<CompletionResult> {
  const state = EditorState.create({ doc })
  return (await source(new CompletionContext(state, pos, false))) as CompletionResult
}

/** The result for `doc` after the first one was found for `doc` cut at `at`, as typing on does. */
function typedOn(result: CompletionResult, doc: string): CompletionResult | null {
  const state = EditorState.create({ doc })
  return result.update!(result, result.from, doc.length, new CompletionContext(state, doc.length, false))
}

const labels = (result: CompletionResult | null): string[] => result?.options.map((option) => option.label) ?? []

describe('ranked suggestions', () => {
  beforeEach(() => forgetPicks())

  it('are filtered as typing goes on, without asking the source again', async () => {
    const { source, asked } = counting(['kinetic_energy', 'kind', 'print', 'keys'])
    const first = await ask(rankedSource(source, 'python'), 'k')
    expect(labels(first)).toEqual(['keys', 'kind', 'kinetic_energy'])
    const next = typedOn(first, 'ke')
    expect(labels(next)).toEqual(['keys', 'kinetic_energy'])
    expect(asked()).toBe(1)
    // Past the name, the source is asked again.
    expect(typedOn(first, 'k(')).toBeNull()
  })

  it('put the suggestion picked last after the same letters first', async () => {
    const { source } = counting(['kinetic_energy', 'kind', 'keys'])
    rememberPick('python', 'k', 'kinetic_energy')
    expect(labels(await ask(rankedSource(source, 'python'), 'k'))[0]).toBe('kinetic_energy')
    // Another kind of text keeps its own picks.
    expect(labels(await ask(rankedSource(source, 'cpp'), 'k'))[0]).toBe('keys')
    // A longer word is remembered by the longest part that something was picked after.
    expect(recalledPick('python', 'ki')).toBe('kinetic_energy')
  })

  it('put names written nearby before others that match as well', async () => {
    const { source } = counting(['value_b', 'value_a'])
    const result = await ask(rankedSource(source, 'python'), 'value_b = 1\nval')
    expect(labels(result)).toEqual(['value_b', 'value_a'])
  })

  it('keep a boost within its kind of match', async () => {
    const { source } = counting([{ label: 'sinh' }, { label: 'sin', boost: 2 }, { label: 'sigma', boost: 2 }])
    expect(labels(await ask(rankedSource(source, 'latex'), 'si'))).toEqual(['sigma', 'sin', 'sinh'])
  })

  it("ask again for a server's incomplete list when letters it was asked for are deleted", async () => {
    let asked = 0
    const incomplete: CompletionSource = (context) => {
      asked++
      const word = context.matchBefore(/\w*$/)
      return { from: word?.from ?? context.pos, options: [{ label: 'print' }, { label: 'property' }] }
    }
    const first = await ask(rankedSource(incomplete, 'python'), 'pri')
    expect(labels(first)).toEqual(['print'])
    // More letters filter the list it gave.
    expect(labels(typedOn(first, 'prin'))).toEqual(['print'])
    // Fewer than it was asked for may match names it left out.
    expect(typedOn(first, 'pr')).toBeNull()
    expect(asked).toBe(1)
  })

  it('ask again at the next letter when there was nothing', async () => {
    const { source } = counting([])
    const first = await ask(rankedSource(source, 'python'), 'q')
    expect(typedOn(first, 'qu')).toBeNull()
  })
})
