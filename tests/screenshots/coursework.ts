import type { Locale } from '../../src/shared/i18n'
import { projectile, projectileFlight } from '../../src/shared/lab/projectile'
import { writeLab } from '../../src/shared/lab/session'
import type { Setup } from '../../src/shared/lab/session'
import { titration } from '../../src/shared/lab/titration'

function experiment(prompt: string, setup: Setup, records: Setup[]): string {
  return [prompt, '', '```lab ' + setup.kind, writeLab({ setup, records }), '```', ''].join('\n')
}

/** Use the same trial as the first exercise in sandbox 33, including in the Python check. */
export function coursework(locale: Locale) {
  const zh = locale === 'zh-CN'
  const report = zh ? '抛体运动实验报告.md' : 'Projectile motion.md'
  const lab = zh ? '互余角实验.md' : 'Launch angles.md'
  const chemistry = zh ? '一滴之差.md' : 'One drop apart.md'
  const shots = [30, 60].map(angle => {
    const shot = { ...projectile, height: 0, angle, target: 5.65, compare: false }
    return { ...shot, time: projectileFlight(shot).duration }
  })
  const readings = [24.95, 25, 25.05].map(added => ({ ...titration, acid: 'CH3COOH' as const, added }))
  const notes: Array<[string, string]> = [
    [report, [
      zh ? '等高起落，忽略空气阻力。两次初速均为 $8\\,\\mathrm{m/s}$。'
        : 'Both balls leave level ground at $8\\,\\mathrm{m/s}$. Ignore air resistance.',
      '',
      zh ? '## 射程与飞行时间' : '## Range and flight time',
      '',
      '$$ R=\\frac{v_0^2 \\sin(2\\theta)}{g} \\qquad T=\\frac{2v_0\\sin\\theta}{g} $$',
      '',
      zh ? '| 发射角 | 射程（m） | 飞行时间（s） |' : '| Angle | Range (m) | Flight time (s) |',
      '| :---: | ---: | ---: |',
      ...shots.map(shot => {
        const { range, duration } = projectileFlight(shot)
        return '| ' + shot.angle + '° | ' + range.toFixed(3) + ' | ' + duration.toFixed(3) + ' |'
      }),
      '',
      zh ? '> [!tip] 同一落点，两段飞行时间' : '> [!tip] Same range, different times',
      zh ? '> 两个角互余，射程相同。**60°** 发射时竖直方向的初速度更大，所以在空中停留得更久。'
        : '> The angles add up to 90°, so the ranges match. At **60°** the ball starts with more upward speed and stays in the air longer.',
      '',
      zh ? '模拟数据来自 [[互余角实验]]。' : 'Simulated data from [[Launch angles]].',
      ''
    ].join('\n')],
    [lab, experiment(
      zh ? '初速不变，把仰角从 $30^\\circ$ 调到 $60^\\circ$。小球还能落入筐中吗？'
        : 'Keep the speed fixed. If you raise the angle from $30^\\circ$ to $60^\\circ$, will the ball still land in the basket?',
      { ...shots[1], time: 0.93 }, shots
    )],
    ['range.py', [
      'from math import radians, sin',
      '',
      '',
      'def flight(angle, speed=8, g=9.81):',
      '    theta = radians(angle)',
      '    time = 2 * speed * sin(theta) / g',
      '    distance = speed ** 2 * sin(2 * theta) / g',
      '    return distance, time',
      '',
      '',
      'for angle in (30, 60):',
      '    r, t = flight(angle)',
      '    print(f"{angle}°     {r:.3f} m     {t:.3f} s")',
      ''
    ].join('\n')],
    [chemistry, experiment(
      zh ? '用氢氧化钠滴定醋酸。观察酚酞刚刚变色时的读数，与等当点比较。'
        : 'Titrate acetic acid with NaOH. How close is the first pink drop to equivalence?',
      readings[2], readings
    )]
  ]
  return { report, lab, chemistry, notes }
}
