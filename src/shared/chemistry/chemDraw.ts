/**
 * What ChemDraw draws beside a structure that Ketcher and Indigo leave out
 * when they read its files: its lone pairs, electrons and charges, which it
 * keeps as symbols of their own, not on the atoms, and its curved arrows,
 * which Indigo makes straight. Read here from .cdxml text and from .cdx
 * bytes, with the atoms and bonds they are drawn beside; turned into marks
 * and arrows in `electrons.ts`.
 *
 * Positions are ChemDraw's own: in points, with y down.
 */

export type Point = [number, number]

export interface ChemDrawNode {
  id: number
  at: Point
  /** Its atomic number, 6 when not given. */
  element: number
  charge: number
  /** Whether it is an atom of one element, which a mark may go beside. */
  plain: boolean
}

export interface ChemDrawSymbol {
  /** ChemDraw's SymbolType: 0 a lone pair, 1 an electron, 4 ⊕, 5 ⊖, … */
  type: number
  /** Its middle. */
  at: Point
}

export interface ChemDrawArc {
  tail: Point
  head: Point
  center: Point
  /** How far round it goes, in degrees, whichever way. */
  angle: number
  electrons: 1 | 2
  /** The box round it, left, top, right, bottom: on the side it bows to. */
  box?: [number, number, number, number]
  /** Where it is in the text, to take it out of what Ketcher reads. */
  span?: [number, number]
}

export interface ChemDrawDrawing {
  /** The atoms of the structure, not those inside an abbreviation. */
  nodes: ChemDrawNode[]
  /** Bonds between them, by index in `nodes`. */
  bonds: [number, number][]
  symbols: ChemDrawSymbol[]
  arcs: ChemDrawArc[]
  /** The bond length the file says it draws with, if it says. */
  bondLength?: number
}

/** SymbolType by its name in CDXML. */
export const SYMBOL_TYPES: Record<string, number> = {
  LonePair: 0,
  Electron: 1,
  RadicalCation: 2,
  RadicalAnion: 3,
  CirclePlus: 4,
  CircleMinus: 5,
  Dagger: 6,
  DoubleDagger: 7,
  Plus: 8,
  Minus: 9,
  Racemic: 10,
  Absolute: 11,
  Relative: 12,
  LonePairBar: 13
}

function attributes(text: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const match of text.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) found[match[1]] = match[2]
  return found
}

function numbers(value: string | undefined): number[] {
  return (value ?? '')
    .trim()
    .split(/\s+/)
    .map(Number)
    .filter((n) => Number.isFinite(n))
}

function symbolType(value: string | undefined): number {
  if (value === undefined) return 0
  if (/^\d+$/.test(value)) return Number(value)
  return SYMBOL_TYPES[value] ?? -1
}

function plainNode(type: string | undefined): boolean {
  return type === undefined || type === 'Element' || type === 'Unspecified' || type === '0' || type === '1'
}

/** The structure of a .cdxml file, with the symbols and curved arrows ChemDraw drew beside it. */
export function readCdxml(text: string): ChemDrawDrawing {
  const drawing: ChemDrawDrawing = { nodes: [], bonds: [], symbols: [], arcs: [] }
  const bondLength = Number(attributes(/<CDXML\b([^>]*)>/.exec(text)?.[1] ?? '').BondLength)
  if (bondLength > 0) drawing.bondLength = bondLength
  const stack: string[] = []
  const byId = new Map<number, number>()
  const bonds: [number, number][] = []
  for (const tag of text.matchAll(/<(\/?)([A-Za-z][\w:-]*)([^>]*?)(\/?)>/g)) {
    const [whole, closing, name, rest, empty] = tag
    if (closing) {
      const at = stack.lastIndexOf(name)
      if (at >= 0) stack.length = at
      continue
    }
    const values = attributes(rest)
    if (name === 'n' && !stack.includes('n')) {
      const [x, y] = numbers(values.p)
      const id = Number(values.id)
      if (x !== undefined && y !== undefined) {
        byId.set(id, drawing.nodes.length)
        drawing.nodes.push({
          id,
          at: [x, y],
          element: values.Element ? Number(values.Element) : 6,
          charge: values.Charge ? Number(values.Charge) : 0,
          plain: plainNode(values.NodeType)
        })
      }
    } else if (name === 'b' && !stack.includes('n')) {
      bonds.push([Number(values.B), Number(values.E)])
    } else if (name === 'graphic' && values.GraphicType === 'Symbol') {
      const [x, y] = numbers(values.BoundingBox)
      const type = symbolType(values.SymbolType)
      if (x !== undefined && y !== undefined && type >= 0) drawing.symbols.push({ type, at: [x, y] })
    } else if (name === 'arrow' && values.AngularSize !== undefined) {
      const arc = arcOf(values)
      if (arc) drawing.arcs.push({ ...arc, span: [tag.index, tag.index + whole.length] })
    }
    if (!empty) stack.push(name)
  }
  for (const [b, e] of bonds) {
    const from = byId.get(b)
    const to = byId.get(e)
    if (from !== undefined && to !== undefined) drawing.bonds.push([from, to])
  }
  return drawing
}

function arcOf(values: Record<string, string>): ChemDrawArc | null {
  const head = numbers(values.Head3D)
  const tail = numbers(values.Tail3D)
  const center = numbers(values.Center3D)
  const angle = Math.abs(Number(values.AngularSize))
  if (head.length < 2 || tail.length < 2 || center.length < 2 || !(angle > 0)) return null
  // A curved arrow has a head at its head end; one with only a tail is drawn the other way.
  const headKind = values.ArrowheadHead ?? (values.ArrowheadTail ? undefined : 'Full')
  if (headKind === undefined || headKind === 'None') return null
  const box = numbers(values.BoundingBox)
  return {
    ...(box.length === 4 ? { box: [box[0], box[1], box[2], box[3]] as [number, number, number, number] } : {}),
    head: [head[0], head[1]],
    tail: [tail[0], tail[1]],
    center: [center[0], center[1]],
    angle,
    electrons: /^Half/i.test(headKind) ? 1 : 2
  }
}

/** The text of a .cdxml file without these curved arrows, which Indigo would draw straight. */
export function withoutArcs(text: string, arcs: readonly ChemDrawArc[]): string {
  const spans = arcs
    .map((arc) => arc.span)
    .filter((span): span is [number, number] => span !== undefined)
    .sort((a, b) => b[0] - a[0])
  let result = text
  for (const [start, end] of spans) result = result.slice(0, start) + result.slice(end)
  return result
}

/** The text of a .cdxml file with these symbols drawn in it, in place of any of the same kinds it had. */
export function withSymbols(text: string, symbols: readonly { type: number; at: Point; toward: Point }[]): string {
  const ours = new Set([0, 1, 2, 3, 4, 5, 8, 9, 13])
  const bare = text.replace(/\s*<graphic\b[^>]*GraphicType="Symbol"[^>]*\/>/g, (element) => {
    const type = symbolType(attributes(element).SymbolType)
    return ours.has(type) ? '' : element
  })
  if (symbols.length === 0) return bare
  const end = bare.lastIndexOf('</page>')
  if (end < 0) return bare
  let id = Math.max(0, ...[...bare.matchAll(/\bid="(\d+)"/g)].map((match) => Number(match[1])))
  const name = (type: number): string => Object.keys(SYMBOL_TYPES).find((key) => SYMBOL_TYPES[key] === type) ?? 'LonePair'
  const round = (value: number): string => String(Math.round(value * 100) / 100)
  const lines = symbols.map(({ type, at, toward }) => {
    id += 1
    const box = [at[0], at[1], toward[0], toward[1]].map(round).join(' ')
    return `<graphic id="${id}" BoundingBox="${box}" GraphicType="Symbol" SymbolType="${name(type)}"/>`
  })
  // Indented as the page's other children are.
  const indent = /\n([ \t]*)<\/page>/.exec(bare.slice(end - 200))?.[1] ?? ''
  return `${bare.slice(0, end).replace(/\s*$/, '')}\n${indent}    ${lines.join(`\n${indent}    `)}\n${indent}${bare.slice(end)}`
}

// ---------------------------------------------------------------------------
// .cdx
// ---------------------------------------------------------------------------

const CDX_HEADER = 'VjCD0100'
/** Where the document starts: after the header, its byte-order mark and reserved bytes. */
const CDX_START = 22
const OBJECT_DOCUMENT = 0x8000

const OBJECT_NODE = 0x8004
const OBJECT_BOND = 0x8005
const OBJECT_GRAPHIC = 0x8007
const PROP_POSITION = 0x0200
const PROP_BOUNDING_BOX = 0x0204
const PROP_NODE_TYPE = 0x0400
const PROP_ELEMENT = 0x0402
const PROP_CHARGE = 0x0421
const PROP_BOND_BEGIN = 0x0604
const PROP_BOND_END = 0x0605
const PROP_GRAPHIC_TYPE = 0x0a00
const PROP_SYMBOL_TYPE = 0x0a07
const GRAPHIC_SYMBOL = 7
/** CDX coordinates are in 1/65536 of a point. */
const CDX_UNIT = 65536

function signed(view: DataView, at: number, size: number): number {
  return size === 1 ? view.getInt8(at) : size === 2 ? view.getInt16(at, true) : view.getInt32(at, true)
}

/** The structure of a .cdx file, with the symbols ChemDraw drew beside it; null when it is not one. */
export function readCdx(bytes: Uint8Array): ChemDrawDrawing | null {
  if (bytes.length < CDX_START || String.fromCharCode(...bytes.subarray(0, 8)) !== CDX_HEADER) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const drawing: ChemDrawDrawing = { nodes: [], bonds: [], symbols: [], arcs: [] }
  type Open = { tag: number; id: number; values: Map<number, [number, number]> }
  const stack: Open[] = []
  const byId = new Map<number, number>()
  const bonds: [number, number][] = []
  let at = CDX_START
  // Some writers leave the document's own tag and id as zeros: its properties follow them.
  if (bytes.length >= CDX_START + 6 && view.getUint16(CDX_START, true) !== OBJECT_DOCUMENT) {
    stack.push({ tag: OBJECT_DOCUMENT, id: 0, values: new Map() })
    at = CDX_START + 6
  }
  try {
    while (at + 2 <= bytes.length) {
      const tag = view.getUint16(at, true)
      at += 2
      if (tag === 0) {
        const done = stack.pop()
        if (!done) break
        close(done, stack)
        if (stack.length === 0) break
        continue
      }
      if (tag & 0x8000) {
        stack.push({ tag, id: view.getUint32(at, true), values: new Map() })
        at += 4
        continue
      }
      let size = view.getUint16(at, true)
      at += 2
      if (size === 0xffff) {
        size = view.getUint32(at, true)
        at += 4
      }
      stack[stack.length - 1]?.values.set(tag, [at, size])
      at += size
    }
  } catch {
    // What could be read is kept.
  }
  for (const [b, e] of bonds) {
    const from = byId.get(b)
    const to = byId.get(e)
    if (from !== undefined && to !== undefined) drawing.bonds.push([from, to])
  }
  return drawing

  function close(object: Open, parents: Open[]): void {
    const value = (tag: number): number | undefined => {
      const found = object.values.get(tag)
      return found && found[1] > 0 ? signed(view, found[0], Math.min(found[1], 4)) : undefined
    }
    const insideNode = parents.some((parent) => parent.tag === OBJECT_NODE)
    if (object.tag === OBJECT_NODE && !insideNode) {
      const position = object.values.get(PROP_POSITION)
      if (!position || position[1] < 8) return
      // y, then x.
      const y = view.getInt32(position[0], true) / CDX_UNIT
      const x = view.getInt32(position[0] + 4, true) / CDX_UNIT
      byId.set(object.id, drawing.nodes.length)
      const type = value(PROP_NODE_TYPE)
      drawing.nodes.push({
        id: object.id,
        at: [x, y],
        element: value(PROP_ELEMENT) ?? 6,
        charge: value(PROP_CHARGE) ?? 0,
        plain: type === undefined || type <= 1
      })
    } else if (object.tag === OBJECT_BOND && !insideNode) {
      const begin = value(PROP_BOND_BEGIN)
      const end = value(PROP_BOND_END)
      if (begin !== undefined && end !== undefined) bonds.push([begin, end])
    } else if (object.tag === OBJECT_GRAPHIC && value(PROP_GRAPHIC_TYPE) === GRAPHIC_SYMBOL) {
      const box = object.values.get(PROP_BOUNDING_BOX)
      if (!box || box[1] < 16) return
      // Top, left, bottom, right: the first point is the symbol's middle.
      const y = view.getInt32(box[0], true) / CDX_UNIT
      const x = view.getInt32(box[0] + 4, true) / CDX_UNIT
      drawing.symbols.push({ type: value(PROP_SYMBOL_TYPE) ?? 0, at: [x, y] })
    }
  }
}
