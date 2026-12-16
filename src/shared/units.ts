/**
 * Units for the calculator: what `65 mph to m/s` and `350 °F to °C` take.
 * Each unit is a factor to SI and a dimension, the powers of the seven SI
 * base units; a temperature on a scale with another zero, as °F and °C, also
 * has an offset, used only when a reading is converted to a reading.
 */

/** Powers of m, kg, s, A, K, mol and cd. */
export type Dimension = readonly number[]

export const BASE_UNITS = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd'] as const

export const NONE: Dimension = [0, 0, 0, 0, 0, 0, 0]

export interface Unit {
  /** As it is shown: `°F`, `km/h`, `fl oz`. */
  name: string
  /** What one of it is in SI. */
  factor: number
  dimension: Dimension
  /** As LaTeX, without the number: `\mathrm{mph}`, `{}^{\circ}\mathrm{F}`. */
  latex: string
  /** For a temperature scale: a reading x is (x + offset) × factor kelvin. */
  offset?: number
  /** A difference of temperature, written with Δ: no offset ever. */
  difference?: boolean
  /** An angle: rad, deg, rev, which degree mode takes in degrees. */
  angle?: boolean
  /** Turns a time, as Hz and rpm count: one turn, 2π rad, each. */
  cycles?: boolean
  /** The power a unit written as m2 or rad2 raises its base to: 2; 1 when left out. */
  power?: number
}

const dim = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dimension => [m, kg, s, A, K, mol, cd]

const LENGTH = dim(1)
const MASS = dim(0, 1)
const TIME = dim(0, 0, 1)
const CURRENT = dim(0, 0, 0, 1)
const TEMPERATURE = dim(0, 0, 0, 0, 1)
const AMOUNT = dim(0, 0, 0, 0, 0, 1)
const LUMINOUS = dim(0, 0, 0, 0, 0, 0, 1)
const AREA = dim(2)
const VOLUME = dim(3)
const SPEED = dim(1, 0, -1)
const ACCELERATION = dim(1, 0, -2)
const FORCE = dim(1, 1, -2)
const PRESSURE = dim(-1, 1, -2)
const ENERGY = dim(2, 1, -2)
const POWER = dim(2, 1, -3)
const CHARGE = dim(0, 0, 1, 1)
const VOLTAGE = dim(2, 1, -3, -1)
const RESISTANCE = dim(2, 1, -3, -2)
const CAPACITANCE = dim(-2, -1, 4, 2)
const INDUCTANCE = dim(2, 1, -2, -2)
const FLUX_DENSITY = dim(0, 1, -2, -1)
const FLUX = dim(2, 1, -2, -1)
const CONDUCTANCE = dim(-2, -1, 3, 2)
const FREQUENCY = dim(0, 0, -1)
const DENSITY = dim(-3, 1)

const LB = 0.45359237
const FT = 0.3048
const INCH = 0.0254
const GAL = 3.785411784e-3
const STANDARD_GRAVITY = 9.80665
const LBF = LB * STANDARD_GRAVITY
const CALORIE = 4.184
const BTU = 1055.05585262
const EV = 1.602176634e-19

interface Entry {
  names: string[]
  factor: number
  dimension: Dimension
  /** Shown as, if not the first name. */
  shown?: string
  latex?: string
  /** Takes SI prefixes: km, mg, μs. */
  prefixed?: boolean
  offset?: number
  difference?: boolean
  angle?: boolean
  cycles?: boolean
}

const ENTRIES: Entry[] = [
  // Length
  { names: ['m', 'meter', 'meters', 'metre', 'metres'], factor: 1, dimension: LENGTH, prefixed: true },
  { names: ['in', 'inch', 'inches'], factor: INCH, dimension: LENGTH },
  { names: ['ft', 'foot', 'feet'], factor: FT, dimension: LENGTH },
  { names: ['yd', 'yard', 'yards'], factor: 0.9144, dimension: LENGTH },
  { names: ['mi', 'mile', 'miles'], factor: 1609.344, dimension: LENGTH },
  { names: ['nmi'], factor: 1852, dimension: LENGTH },
  { names: ['mil', 'thou'], factor: 2.54e-5, dimension: LENGTH },
  { names: ['Å', 'angstrom'], factor: 1e-10, dimension: LENGTH, latex: '\\mathring{\\mathrm{A}}' },
  { names: ['au', 'AU'], factor: 149597870700, dimension: LENGTH, shown: 'au' },
  { names: ['ly'], factor: 9460730472580800, dimension: LENGTH },
  { names: ['pc'], factor: 3.0856775814913673e16, dimension: LENGTH, prefixed: true },
  // Mass
  { names: ['g', 'gram', 'grams'], factor: 1e-3, dimension: MASS, prefixed: true },
  { names: ['tonne', 'tonnes'], factor: 1000, dimension: MASS },
  { names: ['lb', 'lbs', 'pound', 'pounds', 'lbm'], factor: LB, dimension: MASS, shown: 'lb' },
  { names: ['oz', 'ounce', 'ounces'], factor: LB / 16, dimension: MASS },
  { names: ['ton', 'tons'], factor: 2000 * LB, dimension: MASS },
  { names: ['st', 'stone'], factor: 14 * LB, dimension: MASS },
  { names: ['slug', 'slugs'], factor: LBF / FT, dimension: MASS },
  { names: ['Da', 'amu'], factor: 1.66053906892e-27, dimension: MASS },
  { names: ['gr', 'grain', 'grains'], factor: LB / 7000, dimension: MASS },
  // Time
  { names: ['s', 'second', 'seconds'], factor: 1, dimension: TIME, prefixed: true },
  { names: ['min', 'minute', 'minutes'], factor: 60, dimension: TIME },
  { names: ['h', 'hr', 'hour', 'hours'], factor: 3600, dimension: TIME, shown: 'h' },
  { names: ['day', 'days'], factor: 86400, dimension: TIME },
  { names: ['wk', 'week', 'weeks'], factor: 604800, dimension: TIME },
  // A Julian year, as astronomy takes it.
  { names: ['yr', 'year', 'years'], factor: 31557600, dimension: TIME, shown: 'yr' },
  // Temperature: kelvin and the scales, and their differences.
  { names: ['K', 'kelvin'], factor: 1, dimension: TEMPERATURE, prefixed: true, offset: 0 },
  { names: ['degC', 'celsius'], factor: 1, dimension: TEMPERATURE, offset: 273.15, shown: '°C', latex: '{}^{\\circ}\\mathrm{C}' },
  { names: ['degF', 'fahrenheit'], factor: 5 / 9, dimension: TEMPERATURE, offset: 459.67, shown: '°F', latex: '{}^{\\circ}\\mathrm{F}' },
  { names: ['degR', 'rankine'], factor: 5 / 9, dimension: TEMPERATURE, offset: 0, shown: '°R', latex: '{}^{\\circ}\\mathrm{R}' },
  { names: ['ΔK'], factor: 1, dimension: TEMPERATURE, difference: true, latex: '\\Delta\\mathrm{K}' },
  { names: ['ΔdegC', 'deltaC'], factor: 1, dimension: TEMPERATURE, difference: true, shown: 'Δ°C', latex: '\\Delta{}^{\\circ}\\mathrm{C}' },
  { names: ['ΔdegF', 'deltaF'], factor: 5 / 9, dimension: TEMPERATURE, difference: true, shown: 'Δ°F', latex: '\\Delta{}^{\\circ}\\mathrm{F}' },
  { names: ['ΔdegR'], factor: 5 / 9, dimension: TEMPERATURE, difference: true, shown: 'Δ°R', latex: '\\Delta{}^{\\circ}\\mathrm{R}' },
  // The other base units
  { names: ['A', 'amp', 'amps', 'ampere'], factor: 1, dimension: CURRENT, prefixed: true },
  { names: ['mol', 'mole', 'moles'], factor: 1, dimension: AMOUNT, prefixed: true },
  { names: ['cd', 'candela'], factor: 1, dimension: LUMINOUS },
  // Angles, which have no dimension
  { names: ['rad', 'radian', 'radians'], factor: 1, dimension: NONE, prefixed: true, angle: true },
  { names: ['deg', 'degree', 'degrees'], factor: Math.PI / 180, dimension: NONE, shown: '°', latex: '{}^{\\circ}', angle: true },
  { names: ['rev', 'turn', 'turns'], factor: 2 * Math.PI, dimension: NONE, angle: true },
  // Area
  { names: ['ha', 'hectare', 'hectares'], factor: 1e4, dimension: AREA },
  { names: ['acre', 'acres', 'ac'], factor: 4046.8564224, dimension: AREA, shown: 'acre' },
  // Volume
  { names: ['L', 'l', 'liter', 'liters', 'litre', 'litres'], factor: 1e-3, dimension: VOLUME, prefixed: true, shown: 'L' },
  { names: ['cc'], factor: 1e-6, dimension: VOLUME },
  { names: ['gal', 'gallon', 'gallons'], factor: GAL, dimension: VOLUME },
  { names: ['qt', 'quart', 'quarts'], factor: GAL / 4, dimension: VOLUME },
  { names: ['pt', 'pint', 'pints'], factor: GAL / 8, dimension: VOLUME },
  { names: ['cup', 'cups'], factor: GAL / 16, dimension: VOLUME },
  { names: ['floz', 'fl_oz', 'fluid_ounce'], factor: GAL / 128, dimension: VOLUME, shown: 'fl oz', latex: '\\mathrm{fl\\,oz}' },
  { names: ['tbsp', 'tablespoon', 'tablespoons'], factor: GAL / 256, dimension: VOLUME },
  { names: ['tsp', 'teaspoon', 'teaspoons'], factor: GAL / 768, dimension: VOLUME },
  // Speed
  { names: ['mph'], factor: 1609.344 / 3600, dimension: SPEED },
  { names: ['kph'], factor: 1000 / 3600, dimension: SPEED, shown: 'km/h', latex: '\\mathrm{km/h}' },
  { names: ['kn', 'knot', 'knots', 'kt'], factor: 1852 / 3600, dimension: SPEED, shown: 'kn' },
  { names: ['fps'], factor: FT, dimension: SPEED, shown: 'ft/s', latex: '\\mathrm{ft/s}' },
  // Force
  { names: ['N', 'newton', 'newtons'], factor: 1, dimension: FORCE, prefixed: true },
  { names: ['lbf'], factor: LBF, dimension: FORCE },
  { names: ['kgf', 'kp'], factor: STANDARD_GRAVITY, dimension: FORCE, shown: 'kgf' },
  { names: ['dyn', 'dyne'], factor: 1e-5, dimension: FORCE },
  { names: ['kip'], factor: 1000 * LBF, dimension: FORCE },
  // Pressure
  { names: ['Pa', 'pascal', 'pascals'], factor: 1, dimension: PRESSURE, prefixed: true },
  { names: ['bar'], factor: 1e5, dimension: PRESSURE, prefixed: true },
  { names: ['atm'], factor: 101325, dimension: PRESSURE },
  { names: ['psi'], factor: LBF / (INCH * INCH), dimension: PRESSURE },
  { names: ['torr', 'Torr'], factor: 101325 / 760, dimension: PRESSURE, shown: 'Torr' },
  { names: ['mmHg'], factor: 133.322387415, dimension: PRESSURE },
  { names: ['inHg'], factor: 3386.389, dimension: PRESSURE },
  // Energy
  { names: ['J', 'joule', 'joules'], factor: 1, dimension: ENERGY, prefixed: true },
  { names: ['cal', 'calorie', 'calories'], factor: CALORIE, dimension: ENERGY, prefixed: true, shown: 'cal' },
  // The food Calorie, a kilocalorie.
  { names: ['Cal'], factor: 1000 * CALORIE, dimension: ENERGY },
  { names: ['eV'], factor: EV, dimension: ENERGY, prefixed: true },
  { names: ['BTU', 'Btu', 'btu'], factor: BTU, dimension: ENERGY, shown: 'BTU' },
  { names: ['Wh'], factor: 3600, dimension: ENERGY, prefixed: true },
  { names: ['erg'], factor: 1e-7, dimension: ENERGY },
  { names: ['therm'], factor: 1e5 * BTU, dimension: ENERGY },
  // Power
  { names: ['W', 'watt', 'watts'], factor: 1, dimension: POWER, prefixed: true },
  // Mechanical horsepower.
  { names: ['hp', 'horsepower'], factor: 550 * LBF * FT, dimension: POWER, shown: 'hp' },
  // Electricity and magnetism
  { names: ['C', 'coulomb', 'coulombs'], factor: 1, dimension: CHARGE, prefixed: true },
  { names: ['Ah'], factor: 3600, dimension: CHARGE, prefixed: true },
  { names: ['V', 'volt', 'volts'], factor: 1, dimension: VOLTAGE, prefixed: true },
  { names: ['Ω', 'ohm', 'ohms', 'Ohm'], factor: 1, dimension: RESISTANCE, prefixed: true, shown: 'Ω', latex: '\\Omega' },
  { names: ['F', 'farad', 'farads'], factor: 1, dimension: CAPACITANCE, prefixed: true },
  { names: ['H', 'henry'], factor: 1, dimension: INDUCTANCE, prefixed: true },
  { names: ['T', 'tesla'], factor: 1, dimension: FLUX_DENSITY, prefixed: true },
  { names: ['gauss'], factor: 1e-4, dimension: FLUX_DENSITY },
  { names: ['Wb', 'weber'], factor: 1, dimension: FLUX, prefixed: true },
  { names: ['S', 'siemens'], factor: 1, dimension: CONDUCTANCE, prefixed: true },
  { names: ['Hz', 'hertz'], factor: 1, dimension: FREQUENCY, prefixed: true, cycles: true },
  { names: ['rpm'], factor: 1 / 60, dimension: FREQUENCY, cycles: true }
]

const PREFIXES: Record<string, number> = {
  Q: 1e30, R: 1e27, Y: 1e24, Z: 1e21, E: 1e18, P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 10,
  d: 1e-1, c: 1e-2, m: 1e-3, μ: 1e-6, µ: 1e-6, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15, a: 1e-18, z: 1e-21, y: 1e-24
}

function unitOf(entry: Entry): Unit {
  const name = entry.shown ?? entry.names[0]
  return {
    name,
    factor: entry.factor,
    dimension: entry.dimension,
    latex: entry.latex ?? `\\mathrm{${name}}`,
    offset: entry.offset,
    difference: entry.difference,
    angle: entry.angle,
    cycles: entry.cycles
  }
}

const BY_NAME = new Map<string, { unit: Unit; entry: Entry }>()
for (const entry of ENTRIES) {
  const unit = unitOf(entry)
  for (const name of entry.names) BY_NAME.set(name, { unit, entry })
}

/** The LaTeX of a prefix before a unit: \mu for μ, as \mathrm has no Greek. */
function prefixLatex(prefix: string): string {
  return prefix === 'μ' || prefix === 'µ' || prefix === 'u' ? '\\mu' : `\\mathrm{${prefix}}`
}

/** A unit with a prefix, as km or μF, made from the unit. */
function prefixedUnit(prefix: string, base: Unit, entry: Entry): Unit {
  const shownPrefix = prefix === 'u' || prefix === 'µ' ? 'μ' : prefix
  const name = shownPrefix + base.name
  // \mathrm{km}, but \mu\mathrm{m} and \mathrm{k}\Omega.
  const latex = base.latex.startsWith('\\mathrm{') && !/^[μµu]$/.test(prefix) ? `\\mathrm{${prefix}${base.latex.slice(8)}` : `${prefixLatex(prefix)}${base.latex}`
  return { name, factor: PREFIXES[prefix] * entry.factor, dimension: base.dimension, latex, offset: base.offset === undefined ? undefined : 0, angle: base.angle, cycles: base.cycles }
}

/**
 * The unit a name stands for: one of the table, as `ft`; one with a prefix,
 * as `km` or `μs`; or one with a power written after it, as `m2` or `cm3`.
 * Undefined for any other name.
 */
export function unitNamed(name: string): Unit | undefined {
  const exact = BY_NAME.get(name)
  if (exact) return exact.unit
  for (const prefix of Object.keys(PREFIXES)) {
    if (!name.startsWith(prefix) || name.length === prefix.length) continue
    const found = BY_NAME.get(name.slice(prefix.length))
    // Prefixes on the symbols of the units that take them, not on long names: no kilometers.
    const base = name.slice(prefix.length)
    if (found?.entry.prefixed && (base === found.entry.names[0] || base === 'l' || base === 'ohm')) return prefixedUnit(prefix, found.unit, found.entry)
  }
  const powered = /^(\D+?)(\d)$/.exec(name)
  if (powered) {
    const base = unitNamed(powered[1])
    const power = Number(powered[2])
    if (base && power > 1 && base.offset === undefined) {
      return {
        name: `${base.name}${SUPERSCRIPT[power]}`,
        factor: base.factor ** power,
        dimension: base.dimension.map((p) => p * power),
        latex: `${base.latex}^{${power}}`,
        angle: base.angle,
        cycles: base.cycles,
        power: power * (base.power ?? 1)
      }
    }
  }
  return undefined
}

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '.': '·', '/': 'ᐟ'
}

export function superscript(power: number): string {
  const text = Number.isInteger(power) ? String(power) : String(Math.round(power * 1000) / 1000)
  return [...text].map((char) => SUPERSCRIPT[char] ?? char).join('')
}

// ---------------------------------------------------------------------------
// Dimensions
// ---------------------------------------------------------------------------

export function sameDimension(a: Dimension, b: Dimension): boolean {
  return a.every((power, index) => Math.abs(power - b[index]) < 1e-9)
}

export function isNone(dimension: Dimension): boolean {
  return sameDimension(dimension, NONE)
}

export function multiply(a: Dimension, b: Dimension, sign = 1): Dimension {
  return a.map((power, index) => power + sign * b[index])
}

export function scale(a: Dimension, by: number): Dimension {
  return a.map((power) => power * by)
}

/** Named units of SI, for a result in SI: 3 N rather than 3 kg·m/s². */
const NAMED_SI: { name: string; latex: string; dimension: Dimension }[] = [
  { name: 'N', latex: '\\mathrm{N}', dimension: FORCE },
  { name: 'J', latex: '\\mathrm{J}', dimension: ENERGY },
  { name: 'W', latex: '\\mathrm{W}', dimension: POWER },
  { name: 'Pa', latex: '\\mathrm{Pa}', dimension: PRESSURE },
  { name: 'C', latex: '\\mathrm{C}', dimension: CHARGE },
  { name: 'V', latex: '\\mathrm{V}', dimension: VOLTAGE },
  { name: 'Ω', latex: '\\Omega', dimension: RESISTANCE },
  { name: 'F', latex: '\\mathrm{F}', dimension: CAPACITANCE },
  { name: 'H', latex: '\\mathrm{H}', dimension: INDUCTANCE },
  { name: 'T', latex: '\\mathrm{T}', dimension: FLUX_DENSITY },
  { name: 'Wb', latex: '\\mathrm{Wb}', dimension: FLUX },
  { name: 'S', latex: '\\mathrm{S}', dimension: CONDUCTANCE },
  { name: 'Hz', latex: '\\mathrm{Hz}', dimension: FREQUENCY }
]

/** A dimension in SI units: m/s², kg·m², N, or '' for none. */
export function siUnit(dimension: Dimension): { name: string; latex: string } {
  if (isNone(dimension)) return { name: '', latex: '' }
  const named = NAMED_SI.find((unit) => sameDimension(unit.dimension, dimension))
  if (named) return { name: named.name, latex: named.latex }
  const up: string[] = []
  const down: string[] = []
  const upLatex: string[] = []
  const downLatex: string[] = []
  dimension.forEach((power, index) => {
    if (Math.abs(power) < 1e-9) return
    const base = BASE_UNITS[index]
    const magnitude = Math.abs(power)
    const text = magnitude === 1 ? base : `${base}${superscript(magnitude)}`
    const latex = magnitude === 1 ? base : `${base}^{${Number.isInteger(magnitude) ? magnitude : Math.round(magnitude * 1000) / 1000}}`
    if (power > 0) {
      up.push(text)
      upLatex.push(latex)
    } else {
      down.push(text)
      downLatex.push(latex)
    }
  })
  const name = (up.length ? up.join('·') : '1') + (down.length ? `/${down.length > 1 ? `(${down.join('·')})` : down[0]}` : '')
  const top = upLatex.length ? upLatex.join('\\,') : '1'
  const latex = `\\mathrm{${top}${downLatex.length ? `/${downLatex.length > 1 ? `(${downLatex.join('\\,')})` : downLatex[0]}` : ''}}`
  return { name, latex }
}

/** What a dimension is called, for the messages: length, speed. Null for one without a name. */
export type DimensionName =
  | 'length' | 'mass' | 'time' | 'current' | 'temperature' | 'amount' | 'luminous' | 'area' | 'volume' | 'speed'
  | 'acceleration' | 'force' | 'pressure' | 'energy' | 'power' | 'charge' | 'voltage' | 'resistance' | 'capacitance'
  | 'inductance' | 'fluxDensity' | 'flux' | 'conductance' | 'frequency' | 'density' | 'none'

const DIMENSION_NAMES: [DimensionName, Dimension][] = [
  ['none', NONE], ['length', LENGTH], ['mass', MASS], ['time', TIME], ['current', CURRENT], ['temperature', TEMPERATURE],
  ['amount', AMOUNT], ['luminous', LUMINOUS], ['area', AREA], ['volume', VOLUME], ['speed', SPEED],
  ['acceleration', ACCELERATION], ['force', FORCE], ['pressure', PRESSURE], ['energy', ENERGY], ['power', POWER],
  ['charge', CHARGE], ['voltage', VOLTAGE], ['resistance', RESISTANCE], ['capacitance', CAPACITANCE],
  ['inductance', INDUCTANCE], ['fluxDensity', FLUX_DENSITY], ['flux', FLUX], ['conductance', CONDUCTANCE],
  ['frequency', FREQUENCY], ['density', DENSITY]
]

export function dimensionName(dimension: Dimension): DimensionName | null {
  return DIMENSION_NAMES.find(([, found]) => sameDimension(found, dimension))?.[0] ?? null
}

/**
 * Units a result is also shown in, beside the one asked for, for the
 * dimensions students meet most: US customary and metric alike. Names as
 * `unitNamed` reads them.
 */
const ALTERNATIVES: [Dimension, string[]][] = [
  [LENGTH, ['m', 'km', 'cm', 'mm', 'in', 'ft', 'yd', 'mi']],
  [MASS, ['kg', 'g', 'lb', 'oz']],
  [TIME, ['s', 'min', 'h', 'day']],
  [TEMPERATURE, ['K', 'degC', 'degF']],
  [AREA, ['m2', 'cm2', 'km2', 'ft2', 'in2', 'acre', 'ha']],
  [VOLUME, ['L', 'mL', 'm3', 'gal', 'qt', 'cup', 'floz']],
  [SPEED, ['m/s', 'km/h', 'mph', 'ft/s', 'kn']],
  [ACCELERATION, ['m/s^2', 'ft/s^2']],
  [FORCE, ['N', 'kN', 'lbf', 'kgf']],
  [PRESSURE, ['Pa', 'kPa', 'atm', 'bar', 'psi', 'mmHg']],
  [ENERGY, ['J', 'kJ', 'cal', 'kcal', 'eV', 'BTU', 'kWh']],
  [POWER, ['W', 'kW', 'hp']],
  [DENSITY, ['kg/m^3', 'g/cm^3', 'lb/ft^3']],
  [FREQUENCY, ['Hz', 'kHz', 'rpm', 'rad/s']],
  [NONE, ['rad', 'deg']]
]

export function alternativesFor(dimension: Dimension, reading = true): string[] {
  // A difference of temperature is not a reading: 10 Δ°F is 5.6 Δ°C, not 5.6 °C.
  if (!reading && sameDimension(dimension, TEMPERATURE)) return ['K', 'ΔdegC', 'ΔdegF']
  return ALTERNATIVES.find(([found]) => sameDimension(found, dimension))?.[1] ?? []
}
