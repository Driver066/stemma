import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { applyNotation, findSymbols } from '../../src/shared/formulas/latex'
import { parsePack } from '../../src/shared/formulas/pack'

/** Checks the packs that come with the app, in the `formulas` folder. */

const folder = path.join(__dirname, '../../formulas')
const files = readdirSync(folder).filter((name) => name.endsWith('.yaml'))
const packs = files.map((name) => parsePack(readFileSync(path.join(folder, name), 'utf8'), name))

function render(latex: string): void {
  katex.renderToString(latex, { throwOnError: true, strict: 'ignore', displayMode: true })
}

describe('formula packs', () => {
  it('are there', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it('have ids that differ from each other and match their file names', () => {
    expect(new Set(packs.map((pack) => pack.id)).size).toBe(packs.length)
    for (const [index, pack] of packs.entries()) expect(`${pack.id}.yaml`).toBe(files[index])
  })

  it('write text in both languages as en and zh only', () => {
    // `{ en: plane, at the mirror point, zh: … }` reads as three keys: a comma in a flow map needs quotes.
    const strays: string[] = []
    const walk = (value: unknown, file: string): void => {
      if (Array.isArray(value)) value.forEach((each) => walk(each, file))
      else if (value && typeof value === 'object') {
        const keys = Object.keys(value)
        if (keys.includes('en') && keys.some((key) => key !== 'en' && key !== 'zh')) strays.push(`${file}: ${JSON.stringify(value)}`)
        Object.values(value).forEach((each) => walk(each, file))
      }
    }
    for (const name of files) walk(parse(readFileSync(path.join(folder, name), 'utf8')), name)
    expect(strays).toEqual([])
  })

  for (const pack of packs) {
    describe(pack.id, () => {
      it('has names in both languages', () => {
        for (const formula of pack.formulas) {
          expect(formula.name.en, formula.id).not.toMatch(/\p{Script=Han}/u)
          expect(formula.name.zh, formula.id).toMatch(/\p{Script=Han}/u)
        }
      })

      it('has formulas that typeset, written either way', () => {
        for (const formula of pack.formulas) {
          for (const form of formula.forms) {
            expect(() => render(form.latex), `${formula.id}: ${form.latex}`).not.toThrow()
            expect(() => render(applyNotation(form.latex, 'bold')), formula.id).not.toThrow()
          }
          for (const symbol of formula.symbols) {
            expect(() => render(symbol.latex), `${formula.id}: ${symbol.latex}`).not.toThrow()
          }
        }
      })

      it('has statements whose math typesets, and Chinese ones in Chinese', () => {
        for (const formula of pack.formulas) {
          if (!formula.statement) continue
          for (const text of [formula.statement.en, formula.statement.zh]) {
            for (const match of text.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g)) {
              const latex = match[1] ?? match[2]
              expect(() => render(latex), `${formula.id}: ${latex}`).not.toThrow()
            }
            // Dollars come in pairs.
            expect(text.replace(/\$\$/g, '').split('$').length % 2, `${formula.id}: unpaired $`).toBe(1)
          }
          expect(formula.statement.zh, formula.id).toMatch(/\p{Script=Han}/u)
        }
      })

      it('has symbols that are written in its formulas', () => {
        for (const formula of pack.formulas) {
          const symbols = formula.symbols.map((symbol) => symbol.latex)
          const found = new Set(
            formula.forms.flatMap((form) => findSymbols(form.latex, symbols).map((o) => o.symbol))
          )
          for (const [index, symbol] of symbols.entries()) {
            expect(found.has(index), `${formula.id}: ${symbol} is not in any form`).toBe(true)
          }
        }
      })

      it('writes units with letters, digits, *, / and ^ only', () => {
        for (const formula of pack.formulas) {
          for (const symbol of formula.symbols) {
            if (symbol.unit === undefined) continue
            expect(symbol.unit, `${formula.id}: ${symbol.latex}`).toMatch(/^[A-Za-z0-9*/^().-]+$/)
          }
        }
      })
    })
  }
})
