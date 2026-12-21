import { measureTransform } from './transform'
import { measureCollision } from './collision'
import { measureIncline } from './incline'
import { measureRc } from './rc'
import { measureSpring } from './spring'
import { measureSlits } from './slits'
import { measurePhasor } from './phasor'
import { measurePiston } from './piston'
import { measureProjectile } from './projectile'
import { measureRolling } from './rolling'
import { measureField } from './field'
import { measureInduction } from './induction'
import { measureStanding } from './standing'
import { measureSeries } from './series'
import { measureSecant } from './secant'
import { measurePhotoelectric } from './photoelectric'
import type { Translate } from '../i18n'
import { solve, symbols } from './circuit'
import { period } from './pendulum'
import type { Setup } from './session'
import { equivalent, pH } from './titration'

export function numberText(value: number | null): string {
  return value === null ? '—' : Number(value.toPrecision(5)).toString()
}

export function measurements(s: Setup, t: Translate) {
  switch (s.kind) {
    case 'transform': return measureTransform(s, t)
    case 'collision': return measureCollision(s, t)
    case 'incline': return measureIncline(s, t)
    case 'rc': return measureRc(s, t)
    case 'spring': return measureSpring(s, t)
    case 'slits': return measureSlits(s, t)
    case 'phasor': return measurePhasor(s)
    case 'piston': return measurePiston(s, t)
    case 'projectile': return measureProjectile(s, t)
    case 'rolling': return measureRolling(s, t)
    case 'field': return measureField(s, t)
    case 'induction': return measureInduction(s, t)
    case 'standing': return measureStanding(s, t)
    case 'series': return measureSeries(s, t)
    case 'secant': return measureSecant(s, t)
    case 'photoelectric': return measurePhotoelectric(s, t)
    case 'pendulum': {
      const seconds = (a: number, l: number) => period(a, l, s.gravity)?.toFixed(4) ?? '—'
      return {
        headers: ['g (m/s²)', 'θ₀ A (°)', 'L A (m)', 'T A (s)', 'θ₀ B (°)', 'L B (m)', 'T B (s)'],
        values: [String(s.gravity), String(s.angleA), String(s.lengthA), seconds(s.angleA, s.lengthA),
          String(s.angleB), String(s.lengthB), seconds(s.angleB, s.lengthB)]
      }
    }
    case 'circuit': {
      const p = s.parts.find(p => p.id === s.probe) ?? s.parts[0]
      const { readings, issue } = solve(s)
      const m = p && readings.get(p.id)
      return {
        headers: [t('lab.part'), t('lab.value'), 'U (V)', 'I (mA)', 'P (mW)'],
        values: [issue ? t(`lab.${issue}`) : p ? symbols[p.type] + p.id : '—',
          !p ? '—' : p.type === 'battery' ? p.value + ' V' : p.type === 'switch' ? t(p.value ? 'lab.closed' : 'lab.open') :
            p.value ? p.value + ' Ω' : '—', numberText(m?.voltage ?? null),
          numberText(m ? m.current * 1000 : null), numberText(m ? m.power * 1000 : null)]
      }
    }
    case 'titration': {
      const acid = [s.acid, String(s.molarity)], base = [s.baseType, String(s.base)]
      const [sample, titrant] = s.acidInBurette ? [base, acid] : [acid, base]
      return {
        headers: [t('lab.sample'), t('lab.sample') + ' (M)', 'V (mL)', t('lab.titrant'), t('lab.titrant') + ' (M)',
          t('lab.indicator'), t('lab.added') + ' (mL)', 'pH', 'Vₑ (mL)', 'ΔV (mL)'],
        values: [...sample, String(s.volume), ...titrant, t(`lab.${s.indicator}`),
          s.added.toFixed(2), pH(s).toFixed(3), numberText(equivalent(s)), volumeError(s.added, equivalent(s))]
      }
    }
  }
}

/** Suppress binary round-off at exactly stoichiometric volumes. */
export function volumeError(added: number, eq: number): string {
  return numberText(Math.abs(added - eq) < 1e-10 ? 0 : added - eq)
}

export function labMarkdown(records: Setup[], t: Translate): string {
  if (!records.length) return ''
  const table = records.map(row => measurements(row, t))
  const header = table[0].headers
  const rows = [header, header.map(() => '---'), ...table.map(m => m.values)]
  return `**${t(`lab.${records[0].kind}`)} · ${t('lab.simulation')}**\n\n` +
    rows.map(cols => '| ' + cols.join(' | ') + ' |').join('\n')
}
