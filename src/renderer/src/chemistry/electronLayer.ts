import type { Ketcher } from 'ketcher-core'
import {
  arrowShape,
  bendThrough,
  defaultDistance,
  DEFAULT_BEND,
  electronsSvg,
  emptyElectrons,
  freeAngles,
  frameOf,
  lonePairCount,
  matchAtoms
} from '../../../shared/chemistry/electrons'
import type { Anchor, ElectronAtom, Electrons, Mark, MarkKind, MechanismArrow, PlacedAtom } from '../../../shared/chemistry/electrons'

/**
 * Electrons in the structure editor: a layer drawn into Ketcher's own SVG,
 * so that it zooms and scrolls with the structure, of lone pairs, single
 * electrons, circled and partial charges, and the curved arrows of a
 * mechanism. Each is tied to an atom, or a bond, and moves with it.
 *
 * With a tool of its own picked, a click on an atom adds or takes away a
 * mark, and a drag from a lone pair, a bond or an atom to an atom or a bond
 * draws an arrow; without one, a mark is dragged around its atom, an arrow
 * is picked by a click and bowed by its handle, and what is picked goes
 * with Delete. ⌘Z takes back the layer's last change while Ketcher has
 * made none since.
 */

export type ElectronTool = MarkKind | 'arrow-2' | 'arrow-1' | 'erase' | null

export interface ElectronSettings {
  tool: ElectronTool
  autoLonePairs: boolean
  style: 'dots' | 'bar'
}

// What the layer reads of Ketcher, which its types leave out.
interface KAtom {
  label: string
  charge: number | null
  radical: number
  implicitH?: number
  pp: { x: number; y: number }
}
interface KBond {
  begin: number
  end: number
  type: number
}
interface KStruct {
  atoms: Map<number, KAtom>
  bonds: Map<number, KBond>
  atomGetNeighbors(aid: number): { aid: number; bid: number }[] | undefined
}
interface KRender {
  paper: { canvas: SVGSVGElement }
  clientArea: HTMLElement
  options: { microModeScale: number }
  ctab: { atoms: Map<number, { showLabel?: boolean; hydrogenOnTheLeft?: boolean }> }
}
interface KEditor {
  struct(): KStruct
  render: KRender
  subscribe(name: string, handler: () => void): unknown
  unsubscribe(name: string, subscriber: unknown): void
  findItem(event: MouseEvent, maps: string[], skip?: unknown): { map: string; id: number } | null
}

interface AtomState {
  /** Whether its lone pairs are placed by hand; otherwise they are counted, and `marks` holds the rest. */
  manual: boolean
  marks: Mark[]
}

/** An anchor by Ketcher's atom ids. */
type LiveAnchor = { atom: number } | { bond: [number, number] } | { mark: [number, number] }

interface LiveArrow {
  from: LiveAnchor
  to: LiveAnchor
  electrons: 1 | 2
  bend: number
}

interface Snapshot {
  autoLonePairs: boolean
  style: 'dots' | 'bar'
  atoms: [number, AtomState][]
  arrows: LiveArrow[]
}

type Point = [number, number]

const PICK_COLOR = '#167782'
const BOND_ORDERS: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 1.5 }
const OPPOSITE: Partial<Record<MarkKind, MarkKind>> = {
  plus: 'minus',
  minus: 'plus',
  'partial-plus': 'partial-minus',
  'partial-minus': 'partial-plus'
}

function copyState(state: AtomState): AtomState {
  return { manual: state.manual, marks: state.marks.map((mark) => ({ ...mark })) }
}

function unpairedOf(radical: number): number {
  return radical === 2 ? 1 : radical === 1 || radical === 3 ? 2 : 0
}

type Drag =
  | { kind: 'mark'; atom: number; index: number; before: Snapshot; moved: boolean }
  | { kind: 'bend'; arrow: number; before: Snapshot }
  | { kind: 'arrow'; from: LiveAnchor; electrons: 1 | 2; to: Point }

export class ElectronLayer {
  private readonly editor: KEditor
  private readonly group: SVGGElement
  private settings: ElectronSettings
  private atoms = new Map<number, AtomState>()
  private arrows: LiveArrow[] = []
  private picked = new Set<string>()
  private drag: Drag | null = null
  private history: { snapshot: Snapshot; stamp: number }[] = []
  private redoing: { snapshot: Snapshot; stamp: number }[] = []
  /** How many changes Ketcher has made: the layer's own undo waits for none since its last. */
  private stamp = 0
  /** Whether this editor is the one in use, for the keys. */
  private active = false
  private frame = 0
  private readonly subscriber: unknown
  private readonly cleanups: (() => void)[] = []

  constructor(
    ketcher: Ketcher,
    private readonly root: HTMLElement,
    kept: Electrons | null,
    private readonly onChange: () => void,
    private readonly onSettings: (settings: ElectronSettings) => void
  ) {
    this.editor = ketcher.editor as unknown as KEditor
    this.group = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    this.group.setAttribute('class', 'stemma-electrons')
    this.settings = { tool: null, autoLonePairs: kept?.autoLonePairs ?? false, style: kept?.style ?? 'dots' }
    if (kept) this.load(kept)
    this.subscriber = this.editor.subscribe('change', () => {
      this.stamp++
      this.schedule()
    })
    const area = this.editor.render.clientArea
    this.listen(area, 'mousedown', (event) => this.mouseDown(event as MouseEvent), true)
    for (const name of ['click', 'dblclick']) this.listen(area, name, (event) => this.swallow(event), true)
    this.listen(document, 'mousemove', (event) => this.mouseMove(event as MouseEvent))
    this.listen(document, 'mouseup', (event) => this.mouseUp(event as MouseEvent))
    this.listen(document, 'keydown', (event) => this.keyDown(event as KeyboardEvent), true)
    this.listen(
      document,
      'mousedown',
      (event) => {
        this.active = this.root.contains(event.target as Node)
        // A tool of Ketcher's, picked from its toolbars, puts this one down.
        const target = event.target as Element
        if (this.settings.tool !== null && this.active && !area.contains(target) && !target.closest('.electron-toolbar-wrap')) this.setTool(null)
      },
      true
    )
    this.draw()
  }

  private listen(target: EventTarget, name: string, handler: (event: Event) => void, capture = false): void {
    target.addEventListener(name, handler, capture)
    this.cleanups.push(() => target.removeEventListener(name, handler, capture))
  }

  dispose(): void {
    this.editor.unsubscribe('change', this.subscriber)
    for (const cleanup of this.cleanups) cleanup()
    cancelAnimationFrame(this.frame)
    this.group.remove()
  }

  get current(): ElectronSettings {
    return this.settings
  }

  setTool(tool: ElectronTool): void {
    this.settings = { ...this.settings, tool }
    this.root.classList.toggle('electron-tool-on', tool !== null)
    this.drag = null
    this.onSettings(this.settings)
    this.draw()
  }

  setAutoLonePairs(on: boolean): void {
    this.record()
    this.settings = { ...this.settings, autoLonePairs: on }
    this.changed()
  }

  setStyle(style: 'dots' | 'bar'): void {
    this.record()
    this.settings = { ...this.settings, style }
    this.changed()
  }

  /** Whether anything would be kept. */
  get isEmpty(): boolean {
    return !this.settings.autoLonePairs && this.arrows.length === 0 && [...this.atoms.values()].every((state) => state.marks.length === 0)
  }

  // -------------------------------------------------------------------------
  // The structure
  // -------------------------------------------------------------------------

  private get struct(): KStruct {
    return this.editor.struct()
  }

  /** Where an atom is, in the file's way: y up. */
  private atAtom(id: number): Point | null {
    const atom = this.struct.atoms.get(id)
    return atom ? [atom.pp.x, -atom.pp.y] : null
  }

  private currentFrame(): Electrons['frame'] {
    const ids = [...this.struct.atoms.keys()]
    const index = new Map(ids.map((id, i) => [id, i]))
    const bonds: [number, number][] = []
    for (const bond of this.struct.bonds.values()) {
      const a = index.get(bond.begin)
      const b = index.get(bond.end)
      if (a !== undefined && b !== undefined) bonds.push([a, b])
    }
    return frameOf(
      ids.map((id) => this.atAtom(id) as Point),
      bonds
    )
  }

  private labelled(id: number): boolean {
    return this.editor.render.ctab.atoms.get(id)?.showLabel ?? true
  }

  /** The directions its bonds, its hydrogens' label and its charge take, in degrees. */
  private takenAngles(id: number): number[] {
    const atom = this.struct.atoms.get(id)
    if (!atom) return []
    const angles: number[] = []
    for (const neighbor of this.struct.atomGetNeighbors(id) ?? []) {
      const other = this.struct.atoms.get(neighbor.aid)
      if (other) angles.push((Math.atan2(-(other.pp.y - atom.pp.y), other.pp.x - atom.pp.x) * 180) / Math.PI)
    }
    const shown = this.editor.render.ctab.atoms.get(id)
    // Its hydrogens are written beside it, and take up that side.
    if (shown?.showLabel && (atom.implicitH ?? 0) > 0) {
      const side = shown.hydrogenOnTheLeft ? 180 : 0
      angles.push(side - 35, side + 35)
    }
    if (atom.charge) angles.push(40)
    return angles
  }

  /** The lone pairs it has, counted. */
  private countPairs(id: number, others: readonly Mark[]): number {
    const atom = this.struct.atoms.get(id)
    if (!atom) return 0
    let bondOrders = 0
    for (const neighbor of this.struct.atomGetNeighbors(id) ?? []) bondOrders += BOND_ORDERS[this.struct.bonds.get(neighbor.bid)?.type ?? 1] ?? 1
    // A circled charge stands for the charge, when it is not set on the atom too.
    const circled = others.some((mark) => mark.kind === 'plus') ? 1 : others.some((mark) => mark.kind === 'minus') ? -1 : 0
    return lonePairCount({
      label: atom.label,
      charge: atom.charge || circled,
      bondOrders,
      hydrogens: atom.implicitH ?? 0,
      unpaired: unpairedOf(atom.radical) + others.filter((mark) => mark.kind === 'electron').length
    })
  }

  /** Every mark the atom shows, counted lone pairs first. */
  private marksOf(id: number): Mark[] {
    const state = this.atoms.get(id)
    if (state?.manual) return state.marks
    const others = state?.marks ?? []
    if (!this.settings.autoLonePairs) return others
    const count = this.countPairs(id, others)
    const distance = defaultDistance('pair', this.labelled(id))
    const angles = freeAngles([...this.takenAngles(id), ...others.map((mark) => mark.angle)], count)
    return [...angles.map((angle): Mark => ({ kind: 'pair', angle, distance, auto: true })), ...others]
  }

  /** Its lone pairs now placed by hand, where they were shown. */
  private fix(id: number): AtomState {
    const state = this.atoms.get(id)
    if (state?.manual) return state
    const fixed: AtomState = { manual: true, marks: this.marksOf(id).map(({ kind, angle, distance }) => ({ kind, angle, distance })) }
    this.atoms.set(id, fixed)
    return fixed
  }

  private stateOf(id: number): AtomState {
    let state = this.atoms.get(id)
    if (!state) {
      state = { manual: false, marks: [] }
      this.atoms.set(id, state)
    }
    return state
  }

  // -------------------------------------------------------------------------
  // Kept in the file
  // -------------------------------------------------------------------------

  private load(kept: Electrons): void {
    const ids = [...this.struct.atoms.keys()]
    const atoms = ids.map((id) => ({ at: this.atAtom(id) as Point, label: this.struct.atoms.get(id)?.label ?? '' }))
    const matches = matchAtoms(kept, atoms, this.currentFrame()).map((index) => (index < 0 ? -1 : ids[index]))
    // An atom an arrow starts from a mark of keeps its marks where they are.
    const anchored = new Set<number>()
    for (const arrow of kept.arrows) for (const end of [arrow.from, arrow.to]) if ('mark' in end) anchored.add(end.mark[0])
    kept.atoms.forEach((atom, index) => {
      const id = matches[index]
      if (id < 0) return
      const manual = atom.manual === true || anchored.has(index)
      const marks = atom.marks.filter((mark) => manual || !mark.auto).map(({ kind, angle, distance }) => ({ kind, angle, distance }))
      if (manual || marks.length > 0) this.atoms.set(id, { manual, marks })
    })
    const live = (anchor: Anchor): LiveAnchor | null => {
      const id = (index: number): number => matches[index] ?? -1
      if ('atom' in anchor) return id(anchor.atom) < 0 ? null : { atom: id(anchor.atom) }
      if ('bond' in anchor) return id(anchor.bond[0]) < 0 || id(anchor.bond[1]) < 0 ? null : { bond: [id(anchor.bond[0]), id(anchor.bond[1])] }
      return id(anchor.mark[0]) < 0 ? null : { mark: [id(anchor.mark[0]), anchor.mark[1]] }
    }
    for (const arrow of kept.arrows) {
      const from = live(arrow.from)
      const to = live(arrow.to)
      if (from && to) this.arrows.push({ from, to, electrons: arrow.electrons, bend: arrow.bend })
    }
  }

  /** What to keep in the file, or null for nothing. */
  export(): Electrons | null {
    if (this.isEmpty) return null
    const electrons: Electrons = {
      ...emptyElectrons(),
      autoLonePairs: this.settings.autoLonePairs,
      style: this.settings.style,
      frame: this.currentFrame()
    }
    const index = new Map<number, number>()
    const entry = (id: number, marks = this.marksOf(id)): number => {
      const known = index.get(id)
      if (known !== undefined) return known
      const at = this.atAtom(id) as Point
      const atom: ElectronAtom = { at, label: this.struct.atoms.get(id)?.label, marks: marks.map((mark) => ({ ...mark })) }
      if (this.atoms.get(id)?.manual) atom.manual = true
      index.set(id, electrons.atoms.length)
      electrons.atoms.push(atom)
      return electrons.atoms.length - 1
    }
    for (const id of this.struct.atoms.keys()) {
      const marks = this.marksOf(id)
      if (marks.length > 0 || this.atoms.get(id)?.manual) entry(id, marks)
    }
    const exists = (anchor: LiveAnchor): boolean =>
      this.anchorIds(anchor).every((id) => this.struct.atoms.has(id)) && (!('bond' in anchor) || this.bonded(anchor.bond[0], anchor.bond[1]))
    const anchor = (live: LiveAnchor): Anchor =>
      'atom' in live
        ? { atom: entry(live.atom) }
        : 'bond' in live
          ? { bond: [entry(live.bond[0]), entry(live.bond[1])] }
          : { mark: [entry(live.mark[0]), live.mark[1]] }
    for (const arrow of this.arrows) {
      if (!exists(arrow.from) || !exists(arrow.to)) continue
      electrons.arrows.push({ from: anchor(arrow.from), to: anchor(arrow.to), electrons: arrow.electrons, bend: arrow.bend })
    }
    return electrons
  }

  /** Whether a bond joins two atoms: an arrow from a bond taken away is not drawn, until the bond is back. */
  private bonded(a: number, b: number): boolean {
    for (const bond of this.struct.bonds.values()) if ((bond.begin === a && bond.end === b) || (bond.begin === b && bond.end === a)) return true
    return false
  }

  private anchorIds(anchor: LiveAnchor): number[] {
    return 'atom' in anchor ? [anchor.atom] : 'bond' in anchor ? anchor.bond : [anchor.mark[0]]
  }

  // -------------------------------------------------------------------------
  // Drawing
  // -------------------------------------------------------------------------

  private schedule(): void {
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => this.draw())
  }

  /** The atoms as drawn, in bond lengths, and Ketcher's ids for them. */
  private placed(extra?: Point): { ids: number[]; atoms: PlacedAtom[]; bond: number } {
    const bond = this.currentFrame().bond
    const ids = [...this.struct.atoms.keys()]
    const atoms = ids.map((id): PlacedAtom => {
      const at = this.atAtom(id) as Point
      return { at: [at[0] / bond, at[1] / bond], marks: this.marksOf(id), labelled: this.labelled(id) }
    })
    if (extra) atoms.push({ at: [extra[0] / bond, extra[1] / bond], marks: [], labelled: false })
    return { ids, atoms, bond }
  }

  private draw(): void {
    const render = this.editor.render
    const svg = render.paper?.canvas
    if (!svg) return
    if (svg.lastChild !== this.group) svg.appendChild(this.group)
    const preview = this.drag?.kind === 'arrow' ? this.drag : null
    // Ketcher moves atoms even in an unmarked structure. Keep the layer
    // attached and clear the last mark without measuring every atom and bond.
    if (!preview && this.isEmpty) {
      if (this.group.firstChild) this.group.replaceChildren()
      return
    }
    const { ids, atoms, bond } = this.placed(preview?.to)
    const position = new Map(ids.map((id, i) => [id, i]))
    const anchor = (live: LiveAnchor): Anchor | null => {
      const at = (id: number): number => position.get(id) ?? -1
      if ('atom' in live) return at(live.atom) < 0 ? null : { atom: at(live.atom) }
      if ('bond' in live)
        return at(live.bond[0]) < 0 || at(live.bond[1]) < 0 || !this.bonded(live.bond[0], live.bond[1])
          ? null
          : { bond: [at(live.bond[0]), at(live.bond[1])] }
      return at(live.mark[0]) < 0 ? null : { mark: [at(live.mark[0]), live.mark[1]] }
    }
    const arrows: MechanismArrow[] = []
    const numbers: number[] = []
    this.arrows.forEach((arrow, n) => {
      const from = anchor(arrow.from)
      const to = anchor(arrow.to)
      if (from && to) {
        arrows.push({ from, to, electrons: arrow.electrons, bend: arrow.bend })
        numbers.push(n)
      }
    })
    if (preview) {
      const from = anchor(preview.from)
      if (from) arrows.push({ from, to: { atom: atoms.length - 1 }, electrons: preview.electrons, bend: DEFAULT_BEND })
    }
    const picked = new Set<string>()
    for (const key of this.picked) {
      const [first, second] = key.split(':')
      if (first === 'arrow') {
        const shown = numbers.indexOf(Number(second))
        if (shown >= 0) picked.add(`arrow:${shown}`)
      } else if (position.has(Number(first))) picked.add(`${position.get(Number(first))}:${second}`)
    }
    const scale = render.options.microModeScale * bond
    let markup = electronsSvg(atoms, arrows, {
      place: ([x, y]) => [x * scale, -y * scale],
      scale,
      color: '#000',
      style: this.settings.style,
      interactive: true,
      picked,
      pickColor: PICK_COLOR
    })
    // Back to Ketcher's ids and the layer's own numbering, for picking things up.
    markup = markup
      .replace(/data-mark="(\d+):(\d+)"/g, (_, atom: string, mark: string) => `data-mark="${ids[Number(atom)]}:${mark}"`)
      .replace(/data-(arrow|bend)="(\d+)"/g, (_, kind: string, n: string) => `data-${kind}="${numbers[Number(n)] ?? -1}"`)
    this.group.innerHTML = markup
  }

  // -------------------------------------------------------------------------
  // Changes
  // -------------------------------------------------------------------------

  private snapshot(): Snapshot {
    return {
      autoLonePairs: this.settings.autoLonePairs,
      style: this.settings.style,
      atoms: [...this.atoms].map(([id, state]) => [id, copyState(state)]),
      arrows: this.arrows.map((arrow) => structuredClone(arrow))
    }
  }

  private restore(snapshot: Snapshot): void {
    this.settings = { ...this.settings, autoLonePairs: snapshot.autoLonePairs, style: snapshot.style }
    this.atoms = new Map(snapshot.atoms.map(([id, state]) => [id, copyState(state)]))
    this.arrows = snapshot.arrows.map((arrow) => structuredClone(arrow))
    this.picked.clear()
    this.onSettings(this.settings)
    this.onChange()
    this.draw()
  }

  /** Remembers how things are, before a change, for ⌘Z. */
  private record(snapshot = this.snapshot()): void {
    this.history.push({ snapshot, stamp: this.stamp })
    if (this.history.length > 100) this.history.shift()
    this.redoing = []
  }

  private changed(): void {
    this.onSettings(this.settings)
    this.onChange()
    this.draw()
  }

  private addMark(id: number, kind: MarkKind): void {
    this.record()
    const state = kind === 'pair' ? this.fix(id) : this.stateOf(id)
    const opposite = OPPOSITE[kind]
    if (opposite) {
      const at = state.marks.findIndex((mark) => mark.kind === opposite)
      if (at >= 0) this.dropMark(id, this.marksOf(id).indexOf(state.marks[at]))
    }
    const taken = [...this.takenAngles(id), ...this.marksOf(id).map((mark) => mark.angle)]
    let [angle] = freeAngles(taken, 1)
    // A p orbital stands upright, out of the plane of the drawing as it is drawn; a second one lies across it.
    if (kind === 'orbital-p')
      angle = this.marksOf(id).some((mark) => mark.kind === 'orbital-p' && Math.abs(Math.sin((mark.angle * Math.PI) / 180)) > 0.7) ? 0 : 90
    state.marks.push({ kind, angle, distance: defaultDistance(kind, this.labelled(id)) })
    this.changed()
  }

  /** Takes a mark away, and the arrows from it; `index` among the marks the atom shows. */
  private dropMark(id: number, index: number): void {
    const shown = this.marksOf(id)
    const mark = shown[index]
    if (!mark) return
    const state = mark.kind === 'pair' ? this.fix(id) : this.stateOf(id)
    const at = state.manual ? index : state.marks.indexOf(mark)
    if (at < 0) return
    state.marks.splice(at, 1)
    // Arrows from it go with it; those from the marks after it follow them down.
    const shift = (anchor: LiveAnchor): LiveAnchor | null => {
      if (!('mark' in anchor) || anchor.mark[0] !== id) return anchor
      if (anchor.mark[1] === index) return null
      return anchor.mark[1] > index ? { mark: [id, anchor.mark[1] - 1] } : anchor
    }
    this.arrows = this.arrows.flatMap((arrow) => {
      const from = shift(arrow.from)
      const to = shift(arrow.to)
      return from && to ? [{ ...arrow, from, to }] : []
    })
    this.picked.clear()
  }

  private removePicked(): boolean {
    if (this.picked.size === 0) return false
    this.record()
    const arrows = new Set<number>()
    const marks: [number, number][] = []
    for (const key of this.picked) {
      const [first, second] = key.split(':')
      if (first === 'arrow') arrows.add(Number(second))
      else marks.push([Number(first), Number(second)])
    }
    this.arrows = this.arrows.filter((_, n) => !arrows.has(n))
    // From the last, so that the numbers of the others stay right.
    marks.sort((a, b) => b[1] - a[1])
    for (const [id, index] of marks) this.dropMark(id, index)
    this.picked.clear()
    this.changed()
    return true
  }

  // -------------------------------------------------------------------------
  // The mouse
  // -------------------------------------------------------------------------

  /** A point of the page in the structure, y up. */
  private pointOf(event: MouseEvent): Point {
    const svg = this.editor.render.paper.canvas
    const matrix = svg.getScreenCTM()
    const scale = this.editor.render.options.microModeScale
    if (!matrix) return [0, 0]
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    return [point.x / scale, -point.y / scale]
  }

  /** What of Ketcher's is under the mouse: an atom or a bond. */
  private itemAt(event: MouseEvent): { atom: number } | { bond: number } | null {
    const item = this.editor.findItem(event, ['atoms', 'bonds'])
    if (item?.map === 'atoms') return { atom: item.id }
    if (item?.map === 'bonds') return { bond: item.id }
    return null
  }

  private ours(event: Event): Element | null {
    const target = event.target as Element | null
    return target && this.group.contains(target) ? target : null
  }

  /** Keeps from Ketcher what the layer is handling. */
  private swallow(event: Event): void {
    if (this.settings.tool !== null || this.ours(event) || this.drag) {
      event.stopPropagation()
      event.preventDefault()
    }
  }

  private mouseDown(event: MouseEvent): void {
    if (event.button !== 0) return
    const target = this.ours(event)
    const tool = this.settings.tool
    if (!target && tool === null) {
      if (this.picked.size > 0) {
        this.picked.clear()
        this.draw()
      }
      return
    }
    event.stopPropagation()
    event.preventDefault()
    const markKey = target?.closest('[data-mark]')?.getAttribute('data-mark')
    const arrowKey = target?.closest('[data-arrow]')?.getAttribute('data-arrow')
    const bendKey = target?.closest('[data-bend]')?.getAttribute('data-bend')
    const mark = markKey ? (markKey.split(':').map(Number) as [number, number]) : null
    const shownMark = mark ? this.marksOf(mark[0])[mark[1]] : undefined

    if (bendKey !== null && bendKey !== undefined && tool === null) {
      this.drag = { kind: 'bend', arrow: Number(bendKey), before: this.snapshot() }
      return
    }
    if (tool === 'erase') {
      if (mark) {
        this.record()
        this.dropMark(mark[0], mark[1])
        this.changed()
      } else if (arrowKey) {
        this.record()
        this.arrows.splice(Number(arrowKey), 1)
        this.picked.clear()
        this.changed()
      } else {
        const item = this.itemAt(event)
        if (item && 'atom' in item && this.atoms.has(item.atom)) {
          // Its marks go, and its lone pairs are counted again.
          this.record()
          this.atoms.delete(item.atom)
          this.arrows = this.arrows.filter((arrow) => ![arrow.from, arrow.to].some((end) => 'mark' in end && end.mark[0] === item.atom))
          this.changed()
        }
      }
      return
    }
    if (tool === 'arrow-1' || tool === 'arrow-2') {
      const electrons = tool === 'arrow-1' ? 1 : 2
      let from: LiveAnchor | null = null
      if (mark && (shownMark?.kind === 'pair' || shownMark?.kind === 'electron')) from = { mark }
      else {
        const item = this.itemAt(event)
        if (item && 'bond' in item) {
          const bond = this.struct.bonds.get(item.bond)
          if (bond) from = { bond: [bond.begin, bond.end] }
        } else if (item && 'atom' in item) {
          from = this.nearestElectrons(item.atom, this.pointOf(event)) ?? { atom: item.atom }
        }
      }
      if (from) this.drag = { kind: 'arrow', from, electrons, to: this.pointOf(event) }
      return
    }
    if (tool !== null) {
      // A mark tool: on its own kind of mark, takes it away; on an atom, adds one.
      if (mark && shownMark?.kind === tool) {
        this.record()
        this.dropMark(mark[0], mark[1])
        this.changed()
        return
      }
      const item = mark ? { atom: mark[0] } : this.itemAt(event)
      if (!item || !('atom' in item)) return
      const has = this.marksOf(item.atom).findIndex((one) => one.kind === tool)
      // An atom has as many pairs, electrons, p and hybrid orbitals as are added; one of each charge and one s.
      if (has >= 0 && tool !== 'pair' && tool !== 'electron' && tool !== 'orbital-p' && tool !== 'orbital-sp3') {
        this.record()
        this.dropMark(item.atom, has)
        this.changed()
      } else this.addMark(item.atom, tool)
      return
    }
    // No tool: a mark is picked and dragged, an arrow picked.
    if (mark) {
      this.picked = new Set([markKey as string])
      this.drag = { kind: 'mark', atom: mark[0], index: mark[1], before: this.snapshot(), moved: false }
      this.draw()
    } else if (arrowKey) {
      this.picked = new Set([`arrow:${arrowKey}`])
      this.draw()
    }
  }

  /** The lone pair or electron of an atom nearest to a point, for an arrow to start from. */
  private nearestElectrons(id: number, point: Point): LiveAnchor | null {
    const marks = this.marksOf(id)
    const at = this.atAtom(id)
    if (!at) return null
    const bond = this.currentFrame().bond
    let best = -1
    let distance = Infinity
    marks.forEach((mark, index) => {
      if (mark.kind !== 'pair' && mark.kind !== 'electron') return
      const radians = (mark.angle * Math.PI) / 180
      const d = Math.hypot(at[0] + Math.cos(radians) * mark.distance * bond - point[0], at[1] + Math.sin(radians) * mark.distance * bond - point[1])
      if (d < distance) {
        distance = d
        best = index
      }
    })
    return best < 0 ? null : { mark: [id, best] }
  }

  private mouseMove(event: MouseEvent): void {
    const drag = this.drag
    if (!drag) {
      // Ketcher moving atoms: the marks go with them.
      if (event.buttons && this.root.contains(event.target as Node)) this.schedule()
      return
    }
    const point = this.pointOf(event)
    const bond = this.currentFrame().bond
    if (drag.kind === 'arrow') {
      drag.to = point
    } else if (drag.kind === 'mark') {
      const at = this.atAtom(drag.atom)
      const mark = this.marksOf(drag.atom)[drag.index]
      if (!at || !mark) return
      if (!drag.moved && mark.auto) this.fix(drag.atom)
      drag.moved = true
      const target = this.marksOf(drag.atom)[drag.index]
      const dx = point[0] - at[0]
      const dy = point[1] - at[1]
      target.angle = Math.round((Math.atan2(dy, dx) * 180) / Math.PI)
      target.distance = Math.min(1.5, Math.max(0.12, Math.hypot(dx, dy) / bond))
    } else {
      const arrow = this.arrows[drag.arrow]
      const shape = arrow && this.shapeOf(arrow)
      if (shape) arrow.bend = bendThrough(shape.from, shape.to, [point[0] / bond, point[1] / bond])
    }
    this.schedule()
  }

  /** An arrow's curve, in bond lengths. */
  private shapeOf(arrow: LiveArrow): ReturnType<typeof arrowShape> {
    const { atoms, ids } = this.placed()
    const position = new Map(ids.map((id, i) => [id, i]))
    const anchor = (live: LiveAnchor): Anchor =>
      'atom' in live
        ? { atom: position.get(live.atom) ?? -1 }
        : 'bond' in live
          ? { bond: [position.get(live.bond[0]) ?? -1, position.get(live.bond[1]) ?? -1] }
          : { mark: [position.get(live.mark[0]) ?? -1, live.mark[1]] }
    return arrowShape(atoms, { ...arrow, from: anchor(arrow.from), to: anchor(arrow.to) })
  }

  /** A new arrow bows away from the middle of the structure, as one is drawn by hand. */
  private outwardBend(arrow: LiveArrow): number {
    const frame = this.currentFrame()
    const middle: Point = [frame.center[0] / frame.bond, frame.center[1] / frame.bond]
    const away = (bend: number): number => {
      const shape = this.shapeOf({ ...arrow, bend })
      return shape ? Math.hypot(shape.middle[0] - middle[0], shape.middle[1] - middle[1]) : 0
    }
    // A short one, as from a bond to one of its own atoms, bows enough to be seen.
    const span = this.shapeOf(arrow)
    const length = span ? Math.hypot(span.to[0] - span.from[0], span.to[1] - span.from[1]) : 1
    const bend = Math.min(2, Math.max(DEFAULT_BEND, 0.6 / Math.max(length, 0.1)))
    return away(-bend) > away(bend) + 1e-6 ? -bend : bend
  }

  private mouseUp(event: MouseEvent): void {
    const drag = this.drag
    if (!drag) return
    this.drag = null
    if (drag.kind === 'arrow') {
      const item = this.itemAt(event)
      let to: LiveAnchor | null = null
      if (item && 'atom' in item) to = { atom: item.atom }
      else if (item && 'bond' in item) {
        const bond = this.struct.bonds.get(item.bond)
        if (bond) to = { bond: [bond.begin, bond.end] }
      }
      const fromIds = this.anchorIds(drag.from)
      if (
        to &&
        !('atom' in to && 'atom' in drag.from && to.atom === drag.from.atom) &&
        !('atom' in to && 'mark' in drag.from && fromIds[0] === to.atom)
      ) {
        this.record()
        // An arrow from a lone pair holds it where it is.
        if ('mark' in drag.from) {
          const shown = this.marksOf(drag.from.mark[0])[drag.from.mark[1]]
          if (shown && !this.atoms.get(drag.from.mark[0])?.manual) this.fix(drag.from.mark[0])
        }
        const arrow: LiveArrow = { from: drag.from, to, electrons: drag.electrons, bend: DEFAULT_BEND }
        arrow.bend = this.outwardBend(arrow)
        this.arrows.push(arrow)
        this.picked = new Set([`arrow:${this.arrows.length - 1}`])
        this.changed()
        return
      }
      this.draw()
      return
    }
    if (drag.kind === 'mark' && !drag.moved) return
    this.record(drag.before)
    this.changed()
  }

  private keyDown(event: KeyboardEvent): void {
    if (!this.active) return
    // Not while typing, as into a dialog of Ketcher's; its own hidden clipboard field is not typed in.
    const target = event.target as HTMLElement | null
    const typing =
      target &&
      (target.isContentEditable || target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'checkbox'))
    if (typing && !target.hasAttribute('data-cliparea')) return
    if (event.key === 'Escape' && (this.settings.tool !== null || this.picked.size > 0)) {
      this.picked.clear()
      this.setTool(null)
      event.stopPropagation()
      return
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && this.removePicked()) {
      event.stopPropagation()
      event.preventDefault()
      return
    }
    const command = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()
    if (command && key === 'z' && !event.shiftKey) {
      const last = this.history[this.history.length - 1]
      if (last && last.stamp === this.stamp) {
        this.history.pop()
        this.redoing.push({ snapshot: this.snapshot(), stamp: this.stamp })
        this.restore(last.snapshot)
        event.stopPropagation()
        event.preventDefault()
      }
    } else if (command && ((key === 'z' && event.shiftKey) || key === 'y')) {
      const next = this.redoing[this.redoing.length - 1]
      if (next && next.stamp === this.stamp) {
        this.redoing.pop()
        this.history.push({ snapshot: this.snapshot(), stamp: this.stamp })
        this.restore(next.snapshot)
        event.stopPropagation()
        event.preventDefault()
      }
    }
  }
}
