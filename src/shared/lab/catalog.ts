/** Keep menus, snippets and the Markdown fence parser in agreement. */
export const labTitles = {
  pendulum: ['Pendulum Lab', '单摆实验'],
  spring: ['Spring Oscillator Lab', '弹簧振子实验'],
  incline: ['Inclined Plane Lab', '斜面摩擦实验'],
  collision: ['Air Track Collision Lab', '气垫导轨碰撞实验'],
  circuit: ['DC Circuit Lab', '直流电路实验'],
  rc: ['RC Charging and Discharging Lab', 'RC 充放电实验'],
  slits: ['Interference and Diffraction Lab', '干涉与衍射实验'],
  piston: ['Gas Piston Lab', '气体活塞与 p-V 图实验'],
  titration: ['Acid–Base Titration Lab', '酸碱滴定实验']
} as const

export type Kind = keyof typeof labTitles
export const labKinds = Object.keys(labTitles) as Kind[]
