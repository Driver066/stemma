import katex from '../katex'
import type { Translate } from '../../../shared/i18n'
import { readIce } from '../../../shared/chemistry/ice'
import type { IceProblem, IceSpecies, IceTable } from '../../../shared/chemistry/ice'
import { readReagents } from '../../../shared/chemistry/reagents'
import type { ReagentRow } from '../../../shared/chemistry/reagents'
import { calibrationScene, readCalibration } from '../../../shared/chemistry/calibration'
import type { CalibrationFit } from '../../../shared/chemistry/calibration'
import { formatSignificant, formatUncertain } from '../../../shared/formulas/significance'
import { sceneSvg } from '../../../shared/plot/svg'
import { readTlc, TLC_COLORS, tlcSvg } from '../../../shared/chemistry/tlc'
import type { TlcPlate } from '../../../shared/chemistry/tlc'

/**
 * The worked-out chemistry blocks of a note, as HTML, for the editor and
 * for print alike: a ```ice table solved for equilibrium, a ```reagents
 * table filled in, a ```calibration curve fitted and drawn, a ```tlc plate
 * drawn with the Rf of its spots.
 */

export type ChemBlockKind = 'ice' | 'reagents' | 'calibration' | 'tlc'

export function chemBlockKind(info: string): ChemBlockKind | null {
  const word = info.trim().split(/[\s{]/)[0].toLowerCase()
  return word === 'ice' || word === 'reagents' || word === 'calibration' || word === 'tlc' ? word : null
}

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

function tex(latex: string): string {
  return katex.renderToString(latex, {
    throwOnError: false,
    strict: 'ignore',
    trust: false,
    output: 'html'
  })
}

/** A number to so many figures, as HTML. */
function number(value: number, figures: number): string {
  return tex(formatSignificant(value, figures))
}

/** A number to so many figures in the text's own font, as `1.5 × 10³`, for tables of words and numbers. */
function plainNumber(value: number, figures: number): string {
  const latex = formatSignificant(value, figures).replace(/-/g, '−')
  const power = /^(.*) \\times 10\^\{(.+)\}$/.exec(latex)
  return power ? `${power[1]} × 10<sup>${power[2]}</sup>` : latex
}

function problem(text: string): string {
  return `<div class="chem-block-problem">${escape(text)}</div>`
}

/** The interface language's text, for the call being made. */
let t: Translate = (key) => key

/** A block as HTML, its words in the language `translate` gives. */
export function chemBlockHtml(kind: ChemBlockKind, source: string, translate: Translate): string {
  t = translate
  const html =
    kind === 'ice' ? iceHtml(source) : kind === 'reagents' ? reagentsHtml(source) : kind === 'calibration' ? calibrationHtml(source) : tlcHtml(source)
  return `<div class="chem-block chem-${kind}">${html}</div>`
}

// ---------------------------------------------------------------------------
// ICE
// ---------------------------------------------------------------------------

function iceProblem(found: IceProblem): string {
  switch (found.kind) {
    case 'no-reaction':
      return t('ice.noReaction')
    case 'no-initial':
      return t('ice.noInitial')
    case 'initial-count':
      return t('ice.initialCount', {
        expected: String(found.expected),
        found: String(found.found)
      })
    case 'no-constant':
      return t('ice.noConstant')
    case 'bad-value':
      return t('ice.badValue', { text: found.text })
    case 'no-solution':
      return t('ice.noSolution')
  }
}

/** A count as written before x: `x`, `2x`, `\tfrac{1}{2}x`. */
function times(count: number): string {
  const size = Math.abs(count)
  if (size === 1) return 'x'
  if (Number.isInteger(size)) return `${size}x`
  for (const bottom of [2, 3, 4, 6]) {
    const top = size * bottom
    if (Math.abs(top - Math.round(top)) < 1e-9) return `\\tfrac{${Math.round(top)}}{${bottom}}x`
  }
  return `${size}x`
}

/** A power as written over a factor: `2`, `1/2`. */
function power(count: number): string {
  const size = Math.abs(count)
  if (Number.isInteger(size)) return String(size)
  for (const bottom of [2, 3, 4, 6]) {
    const top = size * bottom
    if (Math.abs(top - Math.round(top)) < 1e-9) return `${Math.round(top)}/${bottom}`
  }
  return String(size)
}

function initialLatex(one: IceSpecies, figures: number): string {
  const value = one.initial as number
  return value === 0 ? '0' : formatSignificant(value, figures)
}

/** What a species is at equilibrium, in x: `0.10 - x`, `2x`. */
function equilibriumLatex(one: IceSpecies, count: number, figures: number): string {
  const sign = count < 0 ? '-' : '+'
  if (one.initial === 0) return `${count < 0 ? '-' : ''}${times(count)}`
  return `${initialLatex(one, figures)} ${sign} ${times(count)}`
}

/** A species without its state, for the constant: `HA` of `HA(aq)`. */
function bareFormula(formula: string): string {
  return formula.replace(/_?\{?\((?:aq|s|l|g|cr)\)\}?$/, '')
}

function iceTable(table: IceTable): string {
  // The change is shown in the direction the reaction goes, so that x is never negative.
  const flip = table.x < 0 ? -1 : 1
  const x = table.x * flip
  const { figures } = table
  const pressure = /^Kp/i.test(table.constantName)
  const head = table.species.map((one) => `<th>${tex(`\\ce{${one.formula}}`)}</th>`).join('')
  const row = (label: string, cell: (one: IceSpecies, index: number) => string): string =>
    `<tr><th>${label}</th>${table.species.map((one, index) => `<td>${one.initial === null ? '—' : cell(one, index)}</td>`).join('')}</tr>`
  const rows = [
    row('I', (one) => tex(initialLatex(one, figures))),
    row('C', (one) => tex(`${one.count * flip < 0 ? '-' : '+'}${times(one.count)}`)),
    row(
      'E',
      (one, index) =>
        `${tex(equilibriumLatex(one, one.count * flip, figures))}<div class="chem-ice-value">${number(table.equilibrium[index] as number, figures)}</div>`
    )
  ]

  // The constant, as the amounts give it and in x.
  const kept = table.species.filter((one) => one.initial !== null)
  const amount = (one: IceSpecies): string => (pressure ? `P_{\\ce{${bareFormula(one.formula)}}}` : `[\\ce{${bareFormula(one.formula)}}]`)
  const raised = (base: string, count: number): string => (Math.abs(count) === 1 ? base : `${base}^{${power(count)}}`)
  const side = (parts: IceSpecies[], make: (one: IceSpecies) => string): string => parts.map(make).join('') || '1'
  const top = kept.filter((one) => one.count > 0)
  const bottom = kept.filter((one) => one.count < 0)
  // In x, the same amount written once with its powers added: x·x is x².
  const sideInX = (parts: IceSpecies[]): string => {
    const factors = new Map<string, { simple: boolean; power: number }>()
    for (const one of parts) {
      const written = equilibriumLatex(one, one.count * flip, figures)
      const factor = factors.get(written) ?? { simple: one.initial === 0 && Math.abs(one.count) === 1, power: 0 }
      factor.power += Math.abs(one.count)
      factors.set(written, factor)
    }
    const text = [...factors].map(([written, { simple, power }]) => raised(simple ? written : `\\left(${written}\\right)`, power)).join('')
    return text || '1'
  }
  const fraction = (make: (one: IceSpecies) => string): string =>
    bottom.length === 0 ? side(top, make) : `\\frac{${side(top, make)}}{${side(bottom, make)}}`
  const fractionInX = bottom.length === 0 ? sideInX(top) : `\\frac{${sideInX(top)}}{${sideInX(bottom)}}`
  const name = table.constantName.replace(/^K(.+)$/, 'K_{\\mathrm{$1}}')
  const constant = `\\displaystyle ${name} = ${fraction((one) => raised(amount(one), one.count))} = ${fractionInX} = ${formatSignificant(table.constant, figures)}`
  const results = [`x = ${formatSignificant(x, figures)}`]
  if (table.pH !== null && table.pOH !== null) {
    results.push(`\\mathrm{pH} = ${table.pH.toFixed(figures)}`, `\\mathrm{pOH} = ${table.pOH.toFixed(figures)}`)
  }
  const parts = [
    `<table class="chem-table chem-ice-table"><thead><tr><th></th>${head}</tr></thead><tbody>${rows.join('')}</tbody></table>`,
    `<div class="chem-result">${tex(constant)}</div>`,
    `<div class="chem-result">${tex(results.join(',\\quad '))}</div>`
  ]
  if (table.fraction !== null && table.fraction > 0) {
    const percent = (table.fraction * 100).toPrecision(2)
    parts.push(`<div class="chem-block-note">${escape(t(table.fraction < 0.05 ? 'ice.small' : 'ice.large', { percent }))}</div>`)
  }
  return parts.join('')
}

function iceHtml(source: string): string {
  if (source.trim() === '') return problem(t('ice.hint'))
  const result = readIce(source)
  return result.kind === 'problem' ? problem(iceProblem(result.problem)) : iceTable(result.table)
}

// ---------------------------------------------------------------------------
// Reagents
// ---------------------------------------------------------------------------

const FIGURES = 3

function massText(mg: number): string {
  if (mg >= 1000) return `${plainNumber(mg / 1000, FIGURES)} g`
  if (mg >= 1) return `${plainNumber(mg, FIGURES)} mg`
  return `${plainNumber(mg * 1000, FIGURES)} µg`
}

function volumeText(ml: number): string {
  if (ml >= 1000) return `${plainNumber(ml / 1000, FIGURES)} L`
  if (ml >= 0.1) return `${plainNumber(ml, FIGURES)} mL`
  return `${plainNumber(ml * 1000, FIGURES)} µL`
}

function reagentsHtml(source: string): string {
  const table = readReagents(source)
  if (table.rows.length === 0) return problem(t('reagents.hint'))
  const { rows } = table
  const any = (has: (row: ReagentRow) => boolean): boolean => rows.some(has)
  const columns: {
    head: string
    cell: (row: ReagentRow) => string
    given?: (row: ReagentRow) => boolean
  }[] = [{ head: t('reagents.name'), cell: (row) => escape(row.name) }]
  if (any((row) => row.formula !== null))
    columns.push({
      head: t('reagents.formula'),
      cell: (row) => (row.formula ? tex(`\\ce{${row.formula}}`) : '')
    })
  columns.push(
    {
      head: t('reagents.mw'),
      cell: (row) => (row.molarMass ? row.molarMass.toFixed(2) : ''),
      given: (row) => row.given.has('molarMass') || row.formula !== null
    },
    {
      head: t('reagents.equiv'),
      cell: (row) => (row.equiv !== null ? (row.given.has('equiv') ? String(row.equiv) : row.equiv.toPrecision(2)) : ''),
      given: (row) => row.given.has('equiv')
    },
    {
      head: 'mmol',
      cell: (row) => (row.mmol !== null ? plainNumber(row.mmol, FIGURES) : ''),
      given: (row) => row.given.has('mmol')
    },
    {
      head: t('reagents.mass'),
      cell: (row) => (row.mass !== null ? massText(row.mass) : ''),
      given: (row) => row.given.has('mass')
    }
  )
  if (any((row) => row.volume !== null)) {
    columns.push({
      head: t('reagents.volume'),
      cell: (row) => (row.volume !== null ? volumeText(row.volume) : ''),
      given: (row) => row.given.has('volume')
    })
  }
  const describe = (row: ReagentRow): string => {
    const notes = [...row.notes]
    if (row.density !== null) notes.push(`${row.density} g/mL`)
    if (row.molarity !== null) notes.push(`${row.molarity} M`)
    if (row.purity !== null) notes.push(`${+(row.purity * 100).toFixed(2)} %`)
    return escape(notes.join(', '))
  }
  if (any((row) => describe(row) !== ''))
    columns.push({
      head: t('reagents.notes'),
      cell: describe,
      given: () => true
    })

  const head = columns.map((column) => `<th>${column.head}</th>`).join('')
  const body = rows
    .map((row, index) => {
      const classes = [row.product ? 'chem-product' : '', index === table.reference ? 'chem-reference' : ''].filter(Boolean).join(' ')
      const cells = columns
        .map((column) => {
          const text = column.cell(row)
          const worked = text !== '' && column.given !== undefined && !column.given(row)
          return `<td${worked ? ' class="chem-worked"' : ''}>${text}</td>`
        })
        .join('')
      return `<tr${classes ? ` class="${classes}"` : ''}>${cells}</tr>`
    })
    .join('')
  const parts = [`<table class="chem-table chem-reagents-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`]
  if (table.reference < 0) parts.push(`<div class="chem-block-note">${escape(t('reagents.noReference'))}</div>`)
  for (const row of rows) {
    if (!row.theoretical) continue
    const { mmol, mass } = row.theoretical
    const amount = mass !== null ? `${massText(mass)} (${plainNumber(mmol, FIGURES)} mmol)` : `${plainNumber(mmol, FIGURES)} mmol`
    // The name is escaped; the amount is HTML of its own.
    let line = t('reagents.theoretical', { name: escape(row.name), amount })
    if (row.yield !== null && row.yield !== undefined) line += ` · ${escape(t('reagents.yield'))} ${(row.yield * 100).toFixed(1)} %`
    parts.push(`<div class="chem-result">${line}</div>`)
  }
  return parts.join('')
}

// ---------------------------------------------------------------------------
// Calibration
// ---------------------------------------------------------------------------

function calibrationFit(fit: CalibrationFit): string {
  const slope = formatUncertain(fit.slope, fit.sSlope).text
  const intercept = formatUncertain(fit.intercept, fit.sIntercept).text
  const line = `y = \\left(${slope}\\right) x + \\left(${intercept}\\right)`
  const quality = `R^2 = ${fit.rSquared.toFixed(fit.rSquared > 0.999 ? 5 : 4)},\\quad s_y = ${formatSignificant(fit.sy, 2)},\\quad n = ${fit.points.length}`
  const labels = [fit.xLabel && `x: ${escape(fit.xLabel)}`, fit.yLabel && `y: ${escape(fit.yLabel)}`].filter(Boolean).join(' · ')
  const parts = [
    `<div class="chem-result">${tex(line)}</div>`,
    `<div class="chem-result">${tex(quality)}</div>`,
    `<figure class="plot chem-calibration-plot">${sceneSvg(calibrationScene(fit))}${labels ? `<figcaption>${labels}</figcaption>` : ''}</figure>`
  ]
  if (fit.unknowns.length > 0) {
    const head = `<th>${escape(t('calibration.unknown'))}</th><th>${tex('\\bar{y}')}</th><th>${escape(fit.xLabel || 'x')}</th>`
    const body = fit.unknowns
      .map((unknown, index) => {
        const name = unknown.name || (fit.unknowns.length > 1 ? String(index + 1) : '')
        const mean = `${plainNumber(unknown.y, 4)}${unknown.ys.length > 1 ? ` <span class="chem-muted">(k = ${unknown.ys.length})</span>` : ''}`
        const value = Number.isFinite(unknown.sx) ? tex(formatUncertain(unknown.x, unknown.sx).text) : number(unknown.x, 4)
        return `<tr><td>${escape(name)}</td><td>${mean}</td><td>${value}</td></tr>`
      })
      .join('')
    parts.push(`<table class="chem-table chem-unknowns-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`)
    parts.push(`<div class="chem-block-note">${escape(t('calibration.uncertainty'))}</div>`)
  }
  return parts.join('')
}

function calibrationHtml(source: string): string {
  if (source.trim() === '') return problem(t('calibration.hint'))
  const result = readCalibration(source)
  if (result.kind === 'fit') return calibrationFit(result.fit)
  if (result.problem === 'too-few') return problem(t('calibration.tooFew'))
  if (result.problem === 'same-x') return problem(t('calibration.sameX'))
  return problem(t('calibration.badLine', { text: result.text ?? '' }))
}

// ---------------------------------------------------------------------------
// TLC
// ---------------------------------------------------------------------------

function tlcPlate(plate: TlcPlate): string {
  const svg = tlcSvg(plate, { origin: t('tlc.origin'), front: t('tlc.front') })
  const caption = [
    plate.solvent && `${escape(t('tlc.solvent'))}: ${escape(plate.solvent)}`,
    plate.stain && `${escape(t('tlc.stain'))}: ${escape(plate.stain)}`
  ]
    .filter(Boolean)
    .join(' · ')
  const rows = plate.lanes
    .map((lane) => {
      const spots = [...lane.spots]
        .sort((a, b) => b.rf - a.rf)
        .map((spot) => {
          const swatch = `<span class="chem-tlc-swatch" style="background:${TLC_COLORS[spot.group % TLC_COLORS.length]}"></span>`
          const notes = [spot.faint && t('tlc.faint'), spot.streak && t('tlc.streak')].filter(Boolean).join(', ')
          return `${swatch}${spot.rf.toFixed(2)}${notes ? ` <span class="chem-muted">(${escape(notes)})</span>` : ''}`
        })
        .join('&emsp;')
      return `<tr><td>${escape(lane.name)}</td><td>${spots || '<span class="chem-muted">—</span>'}</td></tr>`
    })
    .join('')
  return [
    `<figure class="chem-tlc-plate">${svg}${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`,
    `<table class="chem-table chem-tlc-table"><thead><tr><th>${escape(t('tlc.lane'))}</th><th>R<sub>f</sub></th></tr></thead><tbody>${rows}</tbody></table>`,
    plate.front === null ? `<div class="chem-block-note">${escape(t('tlc.noFront'))}</div>` : ''
  ].join('')
}

function tlcHtml(source: string): string {
  if (source.trim() === '') return problem(t('tlc.hint'))
  const result = readTlc(source)
  if (result.kind === 'plate') return `<div class="chem-tlc-row">${tlcPlate(result.plate)}</div>`
  if (result.problem === 'no-lanes') return problem(t('tlc.hint'))
  if (result.problem === 'past-front') return problem(t('tlc.pastFront', { text: result.text ?? '' }))
  if (result.problem === 'bad-front') return problem(t('tlc.badFront', { text: result.text ?? '' }))
  return problem(t('tlc.badLine', { text: result.text ?? '' }))
}
