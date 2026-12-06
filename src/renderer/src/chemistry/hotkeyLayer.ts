import type { Ketcher } from 'ketcher-core'
import {
  Atom,
  bondChangingAction,
  CoordinateTransformation,
  fromAtomsAttrs,
  fromBondsAttrs,
  fromTemplateOnAtom,
  fromTemplateOnBondAction,
  FunctionalGroupsProvider,
  KetSerializer,
  Vec2
} from 'ketcher-core'
import { atomKey, bondKey, ketOf } from '../../../shared/chemistry/chemDrawKeys'
import type { KetMolecule } from '../../../shared/chemistry/chemDrawKeys'

/**
 * ChemDraw's hotkeys in Ketcher: a key pressed with the pointer over an atom
 * or a bond does what it does in ChemDraw (see chemDrawKeys), as one step of
 * Ketcher's own undo. Over nothing, keys are left to Ketcher.
 */

// What the layer reads of Ketcher, which its types leave out.
interface KAtom {
  label: string
  charge: number | null
  pp: Vec2
  neighbors: number[]
}
interface KBond {
  begin: number
  end: number
  type: number
  stereo: number
}
interface KStruct {
  atoms: Map<number, KAtom>
  bonds: Map<number, KBond>
  sgroups: Map<number, { type: string; atoms: number[] }>
  atomGetNeighbors(aid: number): { aid: number; bid: number }[] | undefined
}
interface KRestruct {
  molecule: KStruct
  atoms: Map<number, { hover?: boolean }>
  bonds: Map<number, { hover?: boolean }>
}
interface KEditor {
  struct(): KStruct
  render: { ctab: KRestruct; clientArea: HTMLElement }
  update(action: unknown): void
  hover(ci: { map: string; id: number } | null, tool?: unknown, event?: unknown): void
  selection(): { atoms?: number[]; bonds?: number[] } | null
}

type Hovered = { map: 'atoms' | 'bonds'; id: number }

/** A template as Ketcher's template actions take it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Template = { molecule: any; aid: number; bid: number; xy0: Vec2; angle0: number; sign: number }

/** Which side of the line through `a` and `b` a point is on. */
function side(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
}

const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }

export class HotkeyLayer {
  private readonly editor: KEditor
  private readonly serializer = new KetSerializer()
  private readonly cleanups: (() => void)[] = []
  /** Where the pointer last was, in Ketcher's own units. */
  private pointer: Vec2 | null = null

  constructor(
    ketcher: Ketcher,
    private readonly root: HTMLElement
  ) {
    this.editor = ketcher.editor as unknown as KEditor
    this.listen(document, 'keydown', (event) => this.keyDown(event as KeyboardEvent), true)
    this.listen(this.editor.render.clientArea, 'mousemove', (event) => {
      try {
        this.pointer = CoordinateTransformation.pageToModel(event as MouseEvent, this.editor.render as never) as Vec2
      } catch {
        this.pointer = null
      }
    })
  }

  private listen(target: EventTarget, name: string, handler: (event: Event) => void, capture = false): void {
    target.addEventListener(name, handler, capture)
    this.cleanups.push(() => target.removeEventListener(name, handler, capture))
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup()
  }

  private hovered(): Hovered | null {
    const ctab = this.editor.render.ctab
    for (const [id, item] of ctab.atoms) if (item.hover) return { map: 'atoms', id }
    for (const [id, item] of ctab.bonds) if (item.hover) return { map: 'bonds', id }
    return null
  }

  private keyDown(event: KeyboardEvent): void {
    // Only keys that would go to this editor: those typed in it.
    if (!this.root.contains(event.target as Node) || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return
    // Not while typing, as into a dialog of Ketcher's; its own hidden clipboard field is not typed in.
    const target = event.target as HTMLElement | null
    const typing =
      target &&
      (target.isContentEditable || target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'checkbox'))
    if (typing && !target.hasAttribute('data-cliparea')) return
    const hovered = this.hovered()
    if (!hovered || this.inGroup(hovered)) return
    const done = hovered.map === 'atoms' ? this.onAtom(hovered.id, event) : this.onBond(hovered.id, event.key)
    if (done) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }

  /** Whether it is inside an abbreviation, which Ketcher's own tools edit. */
  private inGroup(hovered: Hovered): boolean {
    const struct = this.editor.struct()
    const atoms =
      hovered.map === 'atoms'
        ? [hovered.id]
        : (() => {
            const bond = struct.bonds.get(hovered.id)
            return bond ? [bond.begin, bond.end] : []
          })()
    for (const sgroup of struct.sgroups.values()) if (sgroup.type === 'SUP' && atoms.some((id) => sgroup.atoms.includes(id))) return true
    return false
  }

  private onAtom(id: number, event: KeyboardEvent): boolean {
    const restruct = this.editor.render.ctab
    const struct = this.editor.struct()
    const atom = struct.atoms.get(id)
    if (!atom) return false
    const neighbours = struct.atomGetNeighbors(id) ?? []
    const arrow = ARROWS[event.key]
    if (arrow) {
      if (event.shiftKey) return false
      // On along the bond that goes most the arrow's way.
      let best: number | null = null
      let bestScore = 0.4
      for (const { aid } of neighbours) {
        const other = struct.atoms.get(aid)
        if (!other) continue
        const dx = other.pp.x - atom.pp.x
        const dy = other.pp.y - atom.pp.y
        const score = (dx * arrow[0] + dy * arrow[1]) / (Math.hypot(dx, dy) || 1)
        if (score > bestScore) [best, bestScore] = [aid, score]
      }
      if (best !== null) this.editor.hover({ map: 'atoms', id: best })
      return true
    }
    if (event.key === '+' || event.key === '-' || event.key === '=' || event.key === '_') {
      const change = event.key === '+' || event.key === '=' ? 1 : -1
      this.editor.update(fromAtomsAttrs(restruct as never, id, { charge: (atom.charge ?? 0) + change }, false))
      this.editor.hover({ map: 'atoms', id })
      return true
    }
    const key = atomKey(event.key, neighbours.length)
    if (!key) return false
    // An abbreviation Ketcher has of its own is drawn as Ketcher's own tool would.
    let template = (key.library && this.library(key.library)) || this.template(key.molecule, 0)
    if (key.keep) template = this.keeping(template, atom)
    let angle = this.aim(id, key.aim)
    // A chain grown on from an end zigzags: what goes on is put on the other side from the bond before.
    const before = this.before(id)
    if (before && key.next !== undefined && key.aim === 'between' && angle !== null) {
      const next = this.placed(template, key.next, atom.pp, angle)
      if (side(next, before.from, atom.pp) === side(before.other, before.from, atom.pp)) {
        template = this.template(key.molecule, 0, true)
        if (key.keep) template = this.keeping(template, atom)
        angle = this.aim(id, key.aim)
      }
    }
    const [action, items] = fromTemplateOnAtom(restruct as never, template as never, id, angle, false) as [unknown, { atoms: number[] }]
    this.editor.update(action)
    // The hotspot: on to the atom drawn last, or staying where it was.
    const next = key.next !== undefined ? items.atoms[key.next] : id
    this.editor.hover({ map: 'atoms', id: next ?? id })
    return true
  }

  /** The template with the atom it goes on kept as it is. */
  private keeping(template: Template, atom: KAtom): Template {
    const own = new Atom(Atom.getAttrHash(atom as never) as never)
    own.pp = template.molecule.atoms.get(template.aid).pp
    template.molecule.atoms.set(template.aid, own)
    return template
  }

  /** The bond an end atom has and the atom before that, when there is one: what a chain grown from it zigzags away from. */
  private before(id: number): { from: Vec2; other: Vec2 } | null {
    const struct = this.editor.struct()
    const neighbours = struct.atomGetNeighbors(id) ?? []
    if (neighbours.length !== 1) return null
    const from = struct.atoms.get(neighbours[0].aid)
    const other = (struct.atomGetNeighbors(neighbours[0].aid) ?? []).find((n) => n.aid !== id)
    const otherAtom = other && struct.atoms.get(other.aid)
    return from && otherAtom ? { from: from.pp, other: otherAtom.pp } : null
  }

  /** Where a template's atom lands, with its first atom at `at` and turned to `angle`. */
  private placed(template: Template, index: number, at: Vec2, angle: number): Vec2 {
    const first = template.molecule.atoms.get(template.aid).pp
    const atom = template.molecule.atoms.get(index).pp
    const turn = angle - template.angle0
    const dx = atom.x - first.x
    const dy = atom.y - first.y
    return new Vec2(at.x + dx * Math.cos(turn) - dy * Math.sin(turn), at.y + dx * Math.sin(turn) + dy * Math.cos(turn))
  }

  /**
   * Which way what is grown goes: from an end, a single new bond zigzags on from the chain, or goes straight on from a
   * triple bond, and a group goes straight out; elsewhere a new bond goes where Ketcher would put it, and a group straight
   * out between the atom's bonds.
   */
  private aim(id: number, aim: 'bond' | 'between'): number | null {
    const struct = this.editor.struct()
    const atom = struct.atoms.get(id)
    const neighbours = struct.atomGetNeighbors(id) ?? []
    if (!atom || neighbours.length !== 1) return aim === 'between' ? this.between(id) : null
    const from = struct.atoms.get(neighbours[0].aid)
    if (!from) return null
    const straight = Math.atan2(atom.pp.y - from.pp.y, atom.pp.x - from.pp.x)
    const linear = struct.bonds.get(neighbours[0].bid)?.type === 3
    if (aim === 'between' || linear) return straight
    const before = this.before(id)
    const turns = [straight + Math.PI / 3, straight - Math.PI / 3]
    if (!before) return turns[0]
    const away = turns.find((turn) => {
      const end = new Vec2(atom.pp.x + Math.cos(turn), atom.pp.y + Math.sin(turn))
      return side(end, before.from, atom.pp) !== side(before.other, before.from, atom.pp)
    })
    return away ?? turns[0]
  }

  /** One of Ketcher's own abbreviations, as its template tool takes it. */
  private library(name: string): Template | null {
    const found = FunctionalGroupsProvider.getInstance()
      .getFunctionalGroupsList()
      .find((struct: { name: string }) => struct.name === name)
    if (!found) return null
    const struct = found.clone() as any
    const sgroup = struct.sgroups.values().next().value
    const aid = sgroup?.getAttachmentAtomId?.() ?? struct.atoms.keys().next().value
    return this.templateOf(struct, aid)
  }

  private onBond(id: number, key: string): boolean {
    const restruct = this.editor.render.ctab
    const bond = this.editor.struct().bonds.get(id)
    const what = bondKey(key)
    if (!bond || !what) return false
    if (what.kind === 'order') {
      this.editor.update(fromBondsAttrs(restruct as never, id, { type: what.type, stereo: 0 } as never))
    } else if (what.kind === 'stereo') {
      // Pressed again, it turns the wedge round, as in ChemDraw.
      this.editor.update(bondChangingAction(restruct as never, id, bond as never, { type: 1, stereo: what.stereo } as never))
    } else {
      const template = this.template(what.molecule, -1)
      const flip = this.flip(id, template)
      // The bond's own atoms stay as they are: Ketcher would make them the ring's.
      const struct = this.editor.struct()
      const ends = flip ? [bond.end, bond.begin] : [bond.begin, bond.end]
      const ring = template.molecule.bonds.get(0)
      ;[ring.begin, ring.end].forEach((index: number, i: number) => {
        const own = struct.atoms.get(ends[i])
        if (own) this.keeping({ ...template, aid: index }, own)
      })
      const [action] = fromTemplateOnBondAction(restruct as never, template as never, id, null, flip, false) as unknown as [unknown]
      this.editor.update(action)
    }
    this.editor.hover({ map: 'bonds', id })
    return true
  }

  /** A molecule as Ketcher's template tools take it: by its first atom, or its first bond; turned over if `mirror`. */
  private template(molecule: KetMolecule, aid: number, mirror = false): Template {
    const struct = this.serializer.deserialize(ketOf(molecule)) as any
    if (mirror) struct.atoms.forEach((atom: { pp: Vec2 }) => (atom.pp = new Vec2(atom.pp.x, -atom.pp.y)))
    return this.templateOf(struct, Math.max(aid, 0))
  }

  private templateOf(struct: any, aid: number): Template {
    const xy0 = new Vec2(0, 0)
    struct.atoms.forEach((atom: { pp: Vec2 }) => xy0.add_(atom.pp))
    const middle = xy0.scaled(1 / (struct.atoms.size || 1))
    const first = struct.atoms.get(aid).pp as Vec2
    return { molecule: struct, aid, bid: 0, xy0: middle, angle0: Math.atan2(middle.y - first.y, middle.x - first.x), sign: 0 }
  }

  /** Straight out from an atom, between its bonds: the way from their middle, or Ketcher's own way for a new bond. */
  private between(id: number): number | null {
    const struct = this.editor.struct()
    const atom = struct.atoms.get(id)
    if (!atom) return null
    let x = 0
    let y = 0
    for (const { aid } of struct.atomGetNeighbors(id) ?? []) {
      const other = struct.atoms.get(aid)
      if (!other) continue
      const length = Math.hypot(other.pp.x - atom.pp.x, other.pp.y - atom.pp.y) || 1
      x += (other.pp.x - atom.pp.x) / length
      y += (other.pp.y - atom.pp.y) / length
    }
    return Math.hypot(x, y) < 0.1 ? null : Math.atan2(-y, -x)
  }

  /** Whether to turn a ring over to put it on the side of a bond with fewer atoms, or else where the pointer is. */
  private flip(id: number, template: Template): boolean {
    const struct = this.editor.struct()
    const bond = struct.bonds.get(id)!
    const begin = struct.atoms.get(bond.begin)!.pp
    const end = struct.atoms.get(bond.end)!.pp
    let crowd = 0
    for (const end0 of [bond.begin, bond.end]) {
      for (const { aid } of struct.atomGetNeighbors(end0) ?? []) {
        if (aid === bond.begin || aid === bond.end) continue
        crowd += side(struct.atoms.get(aid)!.pp, begin, end)
      }
    }
    const wanted = crowd !== 0 ? -Math.sign(crowd) : this.pointer ? side(this.pointer, begin, end) || 1 : 1
    // Which side the template's ring is on of its own first bond.
    const t = template.molecule
    const tb = t.bonds.get(0)
    const ta = t.atoms.get(tb.begin).pp
    const te = t.atoms.get(tb.end).pp
    let x = 0
    let y = 0
    t.atoms.forEach((atom: { pp: Vec2 }) => {
      x += atom.pp.x
      y += atom.pp.y
    })
    const ring = side({ x: x / t.atoms.size, y: y / t.atoms.size }, ta, te)
    return ring !== wanted
  }
}
