import { describe, expect, it } from 'vitest'
import { calculate, CalcError, equationLatex, reportResult } from '../../src/shared/calculator'
import type { AngleUnit, Context } from '../../src/shared/calculator'
import { unitNamed } from '../../src/shared/units'

function context(angle: AngleUnit = 'deg', variables: Record<string, number> = {}): Context {
  return { angle, ans: null, variables: new Map(Object.entries(variables).map(([name, value]) => [name, { value, exact: Number.isInteger(value) }])) }
}

const outcome = (input: string, given = context()) => calculate(input, given)
const value = (input: string, given = context()): number => outcome(input, given).value

function failure(input: string): string {
  try {
    calculate(input, context())
  } catch (error) {
    if (error instanceof CalcError) return `${error.code} ${error.detail}`
    throw error
  }
  return 'none'
}

describe('copying significant figures', () => {
  it('preserves zeroes, units and the precision of the original result', () => {
    const speed = outcome('65 mph to m/s')
    expect(reportResult(speed, 3)).toBe('29.1 m/s')
    expect(reportResult(speed, 4)).toBe('29.06 m/s')
    expect(reportResult(speed, 6)).toBe('29.0576 m/s')
    expect(speed.value).toBeCloseTo(29.0576, 10)
    expect(reportResult(outcome('180 cm to ft in'), 4)).toBe('5.906 ft')
    expect(reportResult(outcome('asin(1)'), 3)).toBe('90.0°')
    expect(reportResult(outcome('10 deltaF to deltaC'), 3)).toBe('5.56 Δ°C')
  })

  it('rounds unit conversions at decimal halfway points without changing the stored value', () => {
    const converted = outcome('1.005 m to cm')
    const unrounded = converted.value
    expect(reportResult(converted, 3)).toBe('101 cm')
    expect(converted.value).toBe(unrounded)
    expect(reportResult(outcome('-1.005 m to cm'), 3)).toBe('-101 cm')
    expect(reportResult(outcome('1.005 km to m'), 3)).toBe('1.01e3 m')
    expect(reportResult(outcome('10.065 m to cm'), 4)).toBe('1007 cm')
    expect(reportResult(outcome('1000.185 m to cm'), 6)).toBe('100019 cm')
    expect(reportResult(outcome('1.004999999999 m to cm'), 3)).toBe('1.00e2 cm')
    expect(reportResult({ value: 100.49999999999999 }, 3)).toBe('1.00e2')
  })

  it('keeps exact zero and very small nonzero temperatures distinct', () => {
    expect(reportResult(outcome('32 °F to °C'), 3)).toBe('0.00 °C')
    expect(reportResult(outcome('0 °C to °F'), 4)).toBe('32.00 °F')
    expect(value('32.00000000000001 °F to °C')).toBeGreaterThan(0)
    expect(value('31.99999999999999 °F to °C')).toBeLessThan(0)
    expect(reportResult(outcome('1e-20 °C to °C'), 3)).toBe('1.00e-20 °C')
    expect(reportResult(outcome('1e-20 m to cm'), 3)).toBe('1.00e-18 cm')
  })

  it('keeps significant trailing zeroes unambiguous at decimal and exponent boundaries', () => {
    expect(reportResult({ value: 1.005 }, 3)).toBe('1.01')
    expect(reportResult({ value: 0 }, 3)).toBe('0.00')
    expect(reportResult({ value: -0.0012 }, 4)).toBe('-0.001200')
    expect(reportResult({ value: 999.9 }, 3)).toBe('1.00e3')
    expect(reportResult({ value: 2e-9 }, 3)).toBe('2.00e-9')
  })
})

describe('units in the calculator', () => {
  it('reads mixed numbers with customary units and in arithmetic', () => {
    expect(value('3 1/2 ft to in')).toBeCloseTo(42, 10)
    expect(value('1 1/2 cups to tbsp')).toBeCloseTo(24, 10)
    expect(value('(27 1/2 in - 9 3/4 in)/2 to in')).toBeCloseTo(8.875, 10)
    expect(value('-5 ft 1 1/2 in to in')).toBeCloseTo(-61.5, 10)
    expect(value('1½ h to min')).toBeCloseTo(90, 10)
  })

  it('divides measured quantities while preserving fractional coefficients and explicit products', () => {
    expect(value('12 mi / 2 h to mph')).toBeCloseTo(6, 10)
    expect(value('12 mi / -2 h to mph')).toBeCloseTo(-6, 10)
    expect(value('12 mi / 1 1/2 h to mph')).toBeCloseTo(8, 10)
    expect(value('1 kg / 2 m^2 to kg/m2')).toBeCloseTo(0.5, 10)
    expect(value('12 mi / 2 * h')).toBe(value('(12 mi / 2) h'))
    expect(value('1/2 m/s to cm/s')).toBe(50)
    expect(value('1/2 m')).toBe(0.5)
    expect(equationLatex(outcome('12 mi / 2 h to mph'))).toBe('\\frac{12\\,\\mathrm{mi}}{2\\,\\mathrm{h}} = 6\\,\\mathrm{mph}')
  })

  it('converts US customary units', () => {
    expect(value('65 mph to m/s')).toBeCloseTo(29.0576, 10)
    expect(value('100 km/h to mph')).toBeCloseTo(62.13711922, 7)
    expect(value('1 atm to psi')).toBeCloseTo(14.69594878, 7)
    expect(value('2 cups to mL')).toBeCloseTo(473.176473, 6)
    expect(value('1 gal to L')).toBeCloseTo(3.785411784, 9)
    expect(value('1 lbf to N')).toBeCloseTo(4.448221615, 8)
    expect(value('1 BTU to J')).toBeCloseTo(1055.05585262, 6)
    expect(value('1 acre to ft^2')).toBeCloseTo(43560, 6)
    expect(value('1 hp to W')).toBeCloseTo(745.6998716, 6)
    expect(value('9.8 m/s^2 to ft/s^2')).toBeCloseTo(32.15223097, 7)
  })

  it('converts temperatures as readings, and differences with Δ', () => {
    expect(value('350 °F to °C')).toBeCloseTo(176.6666667, 6)
    expect(value('-40 °C to °F')).toBeCloseTo(-40, 9)
    expect(value('25 ℃ to ℉')).toBeCloseTo(77, 9)
    expect(value('72 °F to K')).toBeCloseTo(295.3722222, 6)
    expect(outcome('350 °F to °C').quantity?.reading).toBe(true)
    // A difference has no offset.
    expect(value('10 Δ°F to K')).toBeCloseTo(50 / 9, 9)
    expect(outcome('10 Δ°F to K').quantity?.reading).toBeUndefined()
    // The other units of a difference are differences too.
    expect(outcome('10 Δ°F to Δ°C').quantity?.alternatives.map((part) => part.unit)).toEqual(['K'])
    expect(outcome('5 K to Δ°F').quantity?.alternatives.map((part) => part.unit)).toEqual(['Δ°C'])
    // In a compound unit, a degree is a difference.
    expect(value('1 BTU/(lb·°F) to J/(kg*K)')).toBeCloseTo(4186.8, 6)
  })

  it('accepts temperature differences typed without a degree sign or delta', () => {
    expect(outcome('350 degF to degC')).toEqual(outcome('350 °F to °C'))
    expect(outcome('10 deltaF to deltaC')).toEqual(outcome('10 Δ°F to Δ°C'))
    expect(value('10 deltaF to deltaC')).toBeCloseTo(50 / 9, 9)
    expect(value('-5 deltaC to deltaF')).toBeCloseTo(-9, 9)
    expect(value('18 deltaF')).toBeCloseTo(10, 9)
    expect(value('10 Δ°C to deltaF')).toBeCloseTo(18, 9)
  })

  it('reads F and C as the scales when a temperature is converted', () => {
    const found = outcome('350 F to C')
    expect(found.value).toBeCloseTo(176.6666667, 6)
    expect(found.quantity?.assumedScale).toBe(true)
    expect(value('300 K to F')).toBeCloseTo(80.33, 9)
  })

  it('adds a quantity written in several units, and gives one in several', () => {
    expect(value('5 ft 11 in to cm')).toBeCloseTo(180.34, 9)
    expect(value('1 h 30 min to min')).toBeCloseTo(90, 9)
    const parts = outcome('180 cm to ft in').quantity?.parts
    expect(parts?.map((part) => part.unit)).toEqual(['ft', 'in'])
    expect(parts?.[0].value).toBe(5)
    expect(parts?.[1].value).toBeCloseTo(10.86614173, 7)
    // 71.99999 in is 6 ft 0 in, not 5 ft 12 in.
    expect(outcome('72 in to ft in').quantity?.parts?.map((part) => Math.round(part.value))).toEqual([6, 0])
  })

  it('takes `in` as the word before the unit only where a unit follows', () => {
    expect(value('12 in in cm')).toBeCloseTo(30.48, 9)
    expect(value('3 in to cm')).toBeCloseTo(7.62, 9)
  })

  it('gives a quantity with units and no `to` in SI, with other units beside it', () => {
    const found = outcome('65 mph')
    expect(found.value).toBeCloseTo(29.0576, 10)
    expect(found.quantity?.unit).toBe('m/s')
    expect(found.quantity?.alternatives.map((part) => part.unit)).toEqual(['km/h', 'ft/s', 'kn'])
    expect(outcome('350 °F').quantity?.unit).toBe('K')
    expect(outcome('2 kN·m to SI').quantity?.unit).toBe('J')
  })

  it('takes prefixes on the units that have them', () => {
    expect(value('1 μF to nF')).toBeCloseTo(1000, 9)
    expect(value('1 µm to nm')).toBeCloseTo(1000, 9)
    expect(value('1 kWh to MJ')).toBeCloseTo(3.6, 12)
    expect(unitNamed('kilometers')).toBeUndefined()
    expect(unitNamed('ft2')?.factor).toBeCloseTo(0.09290304, 12)
  })

  it('converts constants with their units, and angles', () => {
    expect(value('c to mph')).toBeCloseTo(670616629.4, 0)
    expect(value('g_n to ft/s^2')).toBeCloseTo(32.17404856, 7)
    expect(value('R to cal/(mol*K)')).toBeCloseTo(1.987204259, 8)
    expect(value('30° to rad')).toBeCloseTo(Math.PI / 6, 12)
    expect(value('asin(0.5) to rad')).toBeCloseTo(Math.PI / 6, 12)
    expect(value('asin(0.5) to rad', context('rad'))).toBeCloseTo(Math.PI / 6, 12)
    expect(value('1 rad to deg')).toBeCloseTo(57.29577951, 7)
  })

  it('says when units do not go together', () => {
    expect(failure('5 m to s')).toBe('dimension length|time')
    expect(failure('1 lb to N')).toBe('dimension mass|force')
    expect(failure('2 m + 3 s to m')).toBe('units-add length|time')
    expect(failure('mean(N(1 m + 1 s, 1))')).toMatch(/^units-add/)
    expect(failure('sin(3 m) to m')).toBe('units-function sin')
  })

  it('gives a conversion to a variable, as a number in the unit asked for', () => {
    const found = outcome('v = 65 mph to m/s')
    expect(found.assigns).toBe('v')
    expect(found.value).toBeCloseTo(29.0576, 10)
    expect(failure('pi = 3 m to ft')).toBe('reserved pi')
  })

  it('takes names of units over variables only in a line with units', () => {
    const withM = context('deg', { m: 3 })
    expect(value('2m', withM)).toBe(6)
    expect(value('5 m to ft', withM)).toBeCloseTo(16.40419948, 7)
    // h and g are still Planck's constant and standard gravity in a plain calculation.
    expect(value('1 g')).toBeCloseTo(9.80665, 9)
    expect(value('90 min to h')).toBeCloseTo(1.5, 12)
  })

  it('writes a conversion for a note', () => {
    expect(equationLatex(outcome('65 mph to m/s'))).toBe('65\\,\\mathrm{mph} = 29.0576\\,\\mathrm{m}/\\mathrm{s}')
    expect(equationLatex(outcome('350 °F to °C'))).toBe('350\\,{}^{\\circ}\\mathrm{F} \\approx 176.6666667\\,{}^{\\circ}\\mathrm{C}')
    expect(equationLatex(outcome('9.8 m/s^2 to ft/s^2'))).toBe('9.8\\,\\mathrm{m}/\\mathrm{s}^{2} \\approx 32.15223097\\,\\mathrm{ft}/\\mathrm{s}^{2}')
    expect(equationLatex(outcome('180 deg to rad'))).toBe('180\\,{}^{\\circ} = \\pi\\,\\mathrm{rad}')
    expect(equationLatex(outcome('180 cm to ft in'))).toBe('180\\,\\mathrm{cm} \\approx 5\\,\\mathrm{ft} + 10.86614173\\,\\mathrm{in}')
    expect(equationLatex(outcome('-65 in to ft in'))).toBe('-65\\,\\mathrm{in} = -5\\,\\mathrm{ft} - 5\\,\\mathrm{in}')
    expect(outcome('9.8 m/s^2 to ft/s^2').shown).toBe('9.8 m/s² → ft/s²')
  })

  it('adds inches rather than converting at them', () => {
    expect(value('5 in + 2 cm')).toBeCloseTo(0.147, 12)
    expect(value('5 in + 2 in to cm')).toBeCloseTo(17.78, 10)
    expect(value('12 in in cm')).toBeCloseTo(30.48, 10)
  })

  it('keeps the sign of a quantity in several units', () => {
    const parts = outcome('-10 cm to ft in').quantity?.parts
    expect(parts?.map((part) => part.unit)).toEqual(['in'])
    expect(parts?.[0].value).toBeCloseTo(-3.937007874, 8)
    expect(outcome('-100 cm to ft in').quantity?.parts?.map((part) => Math.round(part.value * 100) / 100)).toEqual([-3, 3.37])
  })

  it('takes angles with units as the trigonometric functions expect, in either mode', () => {
    for (const angle of ['deg', 'rad'] as const) {
      expect(value('sin(30 deg)', context(angle))).toBeCloseTo(0.5, 12)
      expect(value('sin(1 rad)', context(angle))).toBeCloseTo(Math.sin(1), 12)
      expect(value('90 deg to rad', context(angle))).toBeCloseTo(Math.PI / 2, 12)
      expect(value('1 rad to deg', context(angle))).toBeCloseTo(57.29577951, 7)
    }
  })

  it('turns radians into turns between rad/s, rpm and Hz', () => {
    expect(value('5 rad/s to rpm')).toBeCloseTo(47.74648293, 7)
    expect(value('60 rpm to rad/s')).toBeCloseTo(2 * Math.PI, 12)
    expect(value('60 rpm to Hz')).toBeCloseTo(1, 12)
    expect(value('1 rev/s to Hz')).toBeCloseTo(1, 12)
    for (const angle of ['deg', 'rad'] as const) {
      expect(value('sin(1 Hz*s)', context(angle))).toBeCloseTo(0, 12)
      expect(value('cos(0.25 Hz*s)', context(angle))).toBeCloseTo(0, 12)
      expect(value('sin(1 rpm*15 s)', context(angle))).toBeCloseTo(1, 12)
    }
    expect(outcome('5 rad/s').quantity?.unit).toBe('rad/s')
    expect(outcome('2 Hz').quantity?.alternatives.find((part) => part.unit === 'rad/s')?.value).toBeCloseTo(4 * Math.PI, 12)
  })

  it('restores powers of angles in degree mode', () => {
    expect(value('1 rad^2 to rad^2')).toBeCloseTo(1, 12)
    expect(value('1 m/rad to m/rad')).toBeCloseTo(1, 12)
    expect(value('2 deg * 3 deg to rad^2')).toBeCloseTo(6 * (Math.PI / 180) ** 2, 15)
  })

  it('keeps angles in radians through functions that keep their unit', () => {
    expect(value('abs(1 rad) to rad')).toBeCloseTo(1, 12)
    expect(value('sqrt(1 rad^2) to rad')).toBeCloseTo(1, 12)
    expect(value('mean(30 deg, 60 deg) to deg')).toBeCloseTo(45, 10)
    expect(value('sin(abs(30 deg))')).toBeCloseTo(0.5, 12)
    expect(value('30° to rad')).toBeCloseTo(Math.PI / 6, 12)
    // A plain number in sin is still in degrees in degree mode, in a line with units.
    expect(value('sin(30) * 2 m to m')).toBeCloseTo(1, 12)
  })

  it('turns rpm into rad/s through functions that keep their unit', () => {
    expect(value('abs(60 rpm) to rad/s')).toBeCloseTo(2 * Math.PI, 12)
    expect(value('mean(60 rpm, 120 rpm) to rad/s')).toBeCloseTo(3 * Math.PI, 12)
  })

  it('follows angles and turns through worked-out powers, and refuses mixed turns in statistics', () => {
    expect(value('sin((30 deg)^(1+0))')).toBeCloseTo(0.5, 12)
    expect(value('1 Hz^(1+0) to rad/s')).toBeCloseTo(2 * Math.PI, 12)
    expect(failure('mean(60 rpm, 1 rad/s) to rpm')).toBe('turns-add ')
    expect(failure('mean(1 rad/s, 60 rpm) to rpm')).toBe('turns-add ')
  })

  it('converts only to units alone', () => {
    expect(failure('1 m to m+cm')).toBe('unknown m+cm')
    expect(failure('1 m to m-cm')).toBe('unknown m-cm')
    expect(value('2 Hz to 1/min')).toBeCloseTo(120, 10)
  })

  it('will not add Hz to rad/s, which differ by 2π', () => {
    expect(failure('1 Hz + 1 rad/s to Hz')).toBe('turns-add ')
    expect(failure('1 rad/s + 1 Hz to Hz')).toBe('turns-add ')
    expect(value('1 Hz + 60 rpm to Hz')).toBeCloseTo(2, 12)
  })

  it('reads units written as µm or Å with no `to`', () => {
    expect(value('1 µm')).toBeCloseTo(1e-6, 18)
    expect(value('1 Å')).toBeCloseTo(1e-10, 22)
  })

  it('turns rad/s into Hz and rpm by 2π when split into parts as well', () => {
    const parts = (input: string) => outcome(input).quantity?.parts?.map((part) => [part.unit, Number(part.value.toFixed(4))])
    expect(parts('1 rad/s to Hz rpm')).toEqual([['Hz', 0], ['rpm', 9.5493]])
    expect(parts('1 rev/s to Hz rpm')).toEqual([['Hz', 1], ['rpm', 0]])
    expect(value('1 rev/s to Hz rpm')).toBeCloseTo(1, 12)
  })

  it('keeps the turns of rad2, of a percent and of every argument of a statistic', () => {
    expect(value('1 rad2/s2 to Hz2')).toBeCloseTo(value('1 rad^2/s^2 to Hz^2'), 12)
    expect(value('1 rad2/s2 to Hz2')).toBeCloseTo(1 / (4 * Math.PI ** 2), 12)
    expect(value('(1 Hz)% to rad/s')).toBeCloseTo(0.02 * Math.PI, 12)
    expect(value('sin(mean(0, 30 deg))')).toBeCloseTo(Math.sin(Math.PI / 12), 12)
    expect(value('sin(mean(30 deg, 0))')).toBeCloseTo(Math.sin(Math.PI / 12), 12)
  })

  it('takes asin as an angle, root(x, n) as a part of its units, and min( as the function', () => {
    expect(value('asin(0.5)/s to rpm')).toBeCloseTo(5, 10)
    expect(value('root(4 Hz^2, 2) to rad/s')).toBeCloseTo(4 * Math.PI, 10)
    expect(value('min(3 m, 4 m) to m')).toBe(3)
    expect(value('min(3) to SI')).toBe(3)
    expect(value('90 min to h')).toBe(1.5)
  })

  it('writes no degree sign on an angle given in a unit', () => {
    const latex = (input: string) => equationLatex(outcome(input))
    expect(latex('sin(1 rad)')).not.toContain('\\circ')
    expect(latex('sin(0.25 Hz*s)')).not.toContain('\\circ')
    expect(latex('sin(30 deg)')).not.toMatch(/\^\\circ\\right\)\^\\circ|deg\}\\right\)\^\\circ/)
  })

  it('takes powers and root degrees from saved variables for turns too', () => {
    const given = context('deg', { n: 2 })
    expect(value('(1 Hz)^n to rad^2/s^2', given)).toBeCloseTo(4 * Math.PI ** 2, 10)
    expect(value('root(4 Hz^2, n) to rad/s', given)).toBeCloseTo(4 * Math.PI, 10)
  })

  it('takes sign(30 deg) as a number, not an angle', () => {
    expect(value('sin(sign(30 deg))')).toBeCloseTo(Math.sin(Math.PI / 180), 12)
  })

  it('writes ≈ for a conversion whose Ans is written rounded', () => {
    const given = { ...context(), ans: { value: Math.SQRT2, exact: false } }
    expect(equationLatex(calculate('floor(Ans * 1e10) m to m', given))).toContain('\\approx')
  })

  it('converts to 1 over a unit after in, as after to', () => {
    expect(value('2 Hz in 1/min')).toBeCloseTo(120, 10)
  })

  it('works out deeply nested calls quickly', () => {
    const started = Date.now()
    expect(value(`${'abs('.repeat(40)}1 m${')'.repeat(40)} to cm`)).toBe(100)
    let nested = '1'
    for (let i = 0; i < 30; i++) nested = `sin((30 deg)^(${nested}))`
    expect(Number.isFinite(value(nested))).toBe(true)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('puts a leading minus on the whole of a quantity in several units', () => {
    expect(value('-5 ft 11 in to cm')).toBeCloseTo(-180.34, 10)
    expect(value('3 m - 5 ft 11 in to cm')).toBeCloseTo(300 - 180.34, 10)
    const shown = outcome('-100 cm to ft in').quantity!.parts!.map((part) => `${part.value} ${part.unit}`).join(' ')
    expect(value(`${shown} to cm`)).toBeCloseTo(-100, 8)
  })

  it('counts the turns of a constant in Hz', () => {
    expect(value('K_J * 1 V to rad/s') / value('K_J * 1 V to Hz')).toBeCloseTo(2 * Math.PI, 10)
  })

  it('takes a remainder by an angle as an angle', () => {
    expect(value('sin(1 mod (30 deg))')).toBeCloseTo(value('sin((1 rad) mod (30 deg))'), 12)
  })

  it('takes no degree sign on a quantity with units', () => {
    expect(failure('(3 m)° to deg')).toBe('units-function °')
    expect(failure('sin((3 m)°)')).toBe('units-function °')
  })

  it('works out a power with units in it as the quantity is', () => {
    expect(value('(1 Hz)^(sin(90 deg)) to rad/s')).toBeCloseTo(2 * Math.PI, 10)
    expect(value('sin((30 deg)^(sin(90 deg)))')).toBeCloseTo(0.5, 10)
  })

  it('goes on from Ans in a line with units, as without them', () => {
    const given = { ...context(), ans: { value: 2, exact: true } }
    expect(value('×3 m to cm', given)).toBeCloseTo(600, 10)
    expect(value('+3 to SI', given)).toBe(5)
  })

  it('checks the turns inside a function that takes or gives angles', () => {
    expect(failure('sin((1 Hz + 1 rad/s)*s)')).toBe('turns-add ')
    expect(failure('2^((1 Hz + 1 rad/s)*s) to SI')).toBe('turns-add ')
  })

  it('keeps the turns of a remainder', () => {
    expect(value('(1 Hz) mod (0.3 Hz) to rad/s')).toBeCloseTo(0.2 * Math.PI, 10)
    expect(failure('(1 Hz) mod (1 rad/s) to Hz')).toBe('turns-add ')
  })

  it('reads min as minutes in a quantity with no `to`, and as the function before a bracket', () => {
    expect(value('90 min')).toBe(5400)
    expect(value('90 min * 2')).toBe(10800)
    expect(value('min(3, 4)')).toBe(3)
    expect(value('2 min(3, 4)')).toBe(6)
  })

  it('keeps the whole of a quantity in several units as its value', () => {
    const found = outcome('180 cm to ft in')
    expect(found.value).toBeCloseTo(5.905511811, 8)
    expect(found.quantity?.parts?.map((part) => part.unit)).toEqual(['ft', 'in'])
  })

  it('leaves lines without units as they were', () => {
    expect(value('2 + 3')).toBe(5)
    expect(failure('foo')).toBe('unknown foo')
    expect(failure('3 xyz to m')).toBe('unknown xyz')
  })
})
