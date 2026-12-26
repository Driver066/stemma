/** Keep menus, snippets and the Markdown fence parser in agreement. */
export const labTitles = {
  transform: ['Functions and Transformations', '函数与变换', 'math'],
  projectile: ['Projectile Motion Lab', '抛体与落点预测实验'],
  pendulum: ['Pendulum Lab', '单摆实验'],
  spring: ['Spring Oscillator Lab', '弹簧振子实验'],
  incline: ['Inclined Plane Lab', '斜面摩擦实验'],
  rolling: ['Rolling and Slipping Lab', '滚动竞速与打滑实验'],
  collision: ['Air Track Collision Lab', '气垫导轨碰撞实验'],
  phasor: ['Unit Circle & Phasors Lab', '单位圆与旋转相量实验', 'math'],
  field: ['Electric Field Lab', '点电荷与电场探针实验'],
  circuit: ['DC Circuit Lab', '直流电路实验'],
  rc: ['RC Charging and Discharging Lab', 'RC 充放电实验'],
  induction: ['Electromagnetic Induction Lab', '电磁感应与制动实验'],
  standing: ['Standing Waves Lab', '驻波与边界条件实验'],
  slits: ['Interference and Diffraction Lab', '干涉与衍射实验'],
  photoelectric: ['Photoelectric Effect Lab', '光电效应实验'],
  piston: ['Gas Piston Lab', '气体活塞与 p-V 图实验'],
  series: ['Sequences and Series Lab', '数列与级数实验', 'math'],
  secant: ['Secants and Limits Lab', '割线与极限实验', 'math'],
  titration: ['Acid–Base Titration Lab', '酸碱滴定实验']
} as const

export type Kind = keyof typeof labTitles
// Math benches form a single group before the physics and chemistry benches.
const names = Object.keys(labTitles) as Kind[]
export const labKinds = [
  ...names.filter(k => labTitles[k][2] === 'math'),
  ...names.filter(k => labTitles[k][2] !== 'math')
]

export function labFence(info: string): Kind | null {
  const name = /^lab\s+(\w+)$/i.exec(info.trim())?.[1].toLowerCase()
  return labKinds.find(k => k === name) ?? null
}
