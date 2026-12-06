/**
 * What ChemDraw draws beside a structure that Ketcher and Indigo leave out
 * when they read its files: its lone pairs, electrons and charges, which it
 * keeps as symbols of their own, not on the atoms; partial charges, as
 * captions; and its curved arrows, which Indigo makes straight. Read here
 * from .cdxml text and from .cdx bytes, with the atoms and bonds they are
 * drawn beside, and written into .cdxml text again; turned into marks and
 * arrows, and back, in `electrons.ts`.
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
  /** The id of the atom ChemDraw ties it to, if any. */
  node?: number
}

/** A caption, such as δ+. */
export interface ChemDrawText {
  text: string
  /** Its middle. */
  at: Point
}

export interface ChemDrawArc {
  /** Where it starts and where its head is. */
  tail: Point
  head: Point
  center: Point
  /** How far round it goes, in degrees, whichever way. */
  angle: number
  electrons: 1 | 2
  /** The box round it, left, top, right, bottom: on the side it bows to. */
  box?: [number, number, number, number]
  /** The point halfway round it, when its axes say which way it goes. */
  middle?: Point
}

/**
 * An orbital of ChemDraw's: its kind, as ChemDraw names it, from the nucleus to the end of its lobe, or to the edge of
 * an s orbital. ChemDraw's box holds the two the other way round: the end first, then the middle, about which it turns
 * the orbital and round which it draws an s.
 */
export interface ChemDrawOrbital {
  type: string
  from: Point
  to: Point
}

/** The orbitals Stemma draws, by ChemDraw's names: the plain ones and those shaded or filled. A plain s has no name. */
export const ORBITAL_TYPES = /^(?:(s|p|hybridPlus|hybridMinus)(Shaded|Filled)?)?$/

export interface ChemDrawDrawing {
  /** The atoms of the structure, not those inside an abbreviation. */
  nodes: ChemDrawNode[]
  /** Bonds between them, by index in `nodes`. */
  bonds: [number, number][]
  symbols: ChemDrawSymbol[]
  texts: ChemDrawText[]
  arcs: ChemDrawArc[]
  orbitals: ChemDrawOrbital[]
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

/** The symbols that stand for marks Stemma draws, which it writes in place of any a file had. */
const MARK_SYMBOLS = new Set([0, 1, 2, 3, 4, 5, 8, 9, 13])

/** A partial charge's caption. */
export const PARTIAL = /^δ\s*([+\-−])$/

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

function decode(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim()
}

const TAG = /<(\/?)([A-Za-z][\w:-]*)([^>]*?)(\/?)>/g

/** The structure of a .cdxml file, with the symbols, captions and curved arrows ChemDraw drew beside it. */
export function readCdxml(text: string): ChemDrawDrawing {
  const drawing: ChemDrawDrawing = { nodes: [], bonds: [], symbols: [], texts: [], arcs: [], orbitals: [] }
  const bondLength = Number(attributes(/<CDXML\b([^>]*)>/.exec(text)?.[1] ?? '').BondLength)
  if (bondLength > 0) drawing.bondLength = bondLength
  const stack: string[] = []
  const byId = new Map<number, number>()
  const bonds: [number, number][] = []
  let symbol: ChemDrawSymbol | null = null
  for (const tag of text.matchAll(TAG)) {
    const [whole, closing, name, rest, empty] = tag
    if (closing) {
      const at = stack.lastIndexOf(name)
      if (at >= 0) stack.length = at
      if (name === 'graphic') symbol = null
      continue
    }
    const values = attributes(rest)
    const inNode = stack.includes('n')
    if (name === 'n' && !inNode) {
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
    } else if (name === 'b' && !inNode) {
      bonds.push([Number(values.B), Number(values.E)])
    } else if (name === 'graphic' && values.GraphicType === 'Symbol') {
      // ChemDraw draws a symbol across its box: a lone pair's two dots at its two corners. So the box's middle is where it is.
      const box = numbers(values.BoundingBox)
      const type = symbolType(values.SymbolType)
      if (box.length >= 2 && type >= 0) {
        const at: Point = box.length >= 4 ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : [box[0], box[1]]
        const found: ChemDrawSymbol = { type, at }
        drawing.symbols.push(found)
        if (!empty) symbol = found
      }
    } else if (name === 'graphic' && values.GraphicType === 'Orbital' && ORBITAL_TYPES.test(values.OrbitalType ?? '')) {
      const box = numbers(values.BoundingBox)
      if (box.length >= 4) drawing.orbitals.push({ type: values.OrbitalType || 's', from: [box[2], box[3]], to: [box[0], box[1]] })
    } else if (name === 'represent' && symbol && values.object !== undefined) {
      // ChemDraw's tie of a symbol to its atom.
      symbol.node = Number(values.object)
    } else if (name === 't' && !inNode && !empty) {
      const close = text.indexOf('</t>', tag.index)
      const caption = close < 0 ? '' : decode(text.slice(tag.index + whole.length, close))
      const box = numbers(values.BoundingBox)
      const [x, y] = numbers(values.p)
      const at: Point | null =
        box.length === 4 ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : x !== undefined && y !== undefined ? [x + 5, y - 3.5] : null
      if (caption && at) drawing.texts.push({ text: caption, at })
    } else if (name === 'arrow' && values.AngularSize !== undefined) {
      const arc = arcOf(values)
      if (arc) drawing.arcs.push(arc)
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

/** Where an element ends, its children and closing tag with it. */
function spanEnd(text: string, start: number, opening: string, empty: boolean, name: string): number {
  if (empty) return start + opening.length
  const close = text.indexOf(`</${name}>`, start)
  return close < 0 ? start + opening.length : close + name.length + 3
}

function arcOf(values: Record<string, string>): ChemDrawArc | null {
  let head = numbers(values.Head3D)
  let tail = numbers(values.Tail3D)
  const center = numbers(values.Center3D)
  const sweep = Number(values.AngularSize)
  if (head.length < 2 || tail.length < 2 || center.length < 2 || !(Math.abs(sweep) > 0)) return null
  const atHead = values.ArrowheadHead && values.ArrowheadHead !== 'None' ? values.ArrowheadHead : undefined
  const atTail = values.ArrowheadTail && values.ArrowheadTail !== 'None' ? values.ArrowheadTail : undefined
  // With its one head at the tail end, it goes the other way.
  if (!atHead && atTail) [head, tail] = [tail, head]
  const kind = atHead ?? atTail ?? (values.ArrowheadHead === undefined ? 'Full' : undefined)
  if (!kind) return null
  const box = numbers(values.BoundingBox)
  const arc: ChemDrawArc = {
    head: [head[0], head[1]],
    tail: [tail[0], tail[1]],
    center: [center[0], center[1]],
    angle: Math.abs(sweep),
    electrons: /^Half/i.test(kind) ? 1 : 2
  }
  if (box.length === 4) arc.box = [box[0], box[1], box[2], box[3]]
  // ChemDraw draws the arc to Head3D from where it is AngularSize degrees back round Center3D, anticlockwise on the page when
  // positive: halfway is half as far back. As ChemDraw shows it, whatever Tail3D says. The arc lies on the ellipse through
  // the two axis ends, so the angle is the ellipse's own: point = center + cos t · major + sin t · minor.
  const end = numbers(values.Head3D)
  arc.middle = ellipseMiddle(center, end, numbers(values.MajorAxisEnd3D), numbers(values.MinorAxisEnd3D), sweep)
  return arc
}

/** Halfway along an arc of the ellipse round center that ends at end and turns sweep degrees, anticlockwise on the page when
 * positive. Without usable axes it is a circle. */
function ellipseMiddle(center: number[], end: number[], major: number[], minor: number[], sweep: number): Point {
  const d: Point = [end[0] - center[0], end[1] - center[1]]
  let a: Point = major.length >= 2 ? [major[0] - center[0], major[1] - center[1]] : [0, 0]
  let b: Point = minor.length >= 2 ? [minor[0] - center[0], minor[1] - center[1]] : [0, 0]
  let cross = a[0] * b[1] - a[1] * b[0]
  if (Math.abs(cross) < 1e-9) {
    // A circle through the end, with t counted anticlockwise on the page (y down).
    const radius = Math.hypot(d[0], d[1])
    a = [radius, 0]
    b = [0, -radius]
    cross = -radius * radius
  }
  // The end's own angle on the ellipse: solve d = cos t · a + sin t · b.
  const cos = (d[0] * b[1] - d[1] * b[0]) / cross
  const sin = (a[0] * d[1] - a[1] * d[0]) / cross
  // With y down, t goes anticlockwise on the page when a × b < 0; otherwise the other way round.
  const turn = (((sweep / 2) * Math.PI) / 180) * (cross < 0 ? 1 : -1)
  const t = Math.atan2(sin, cos) - turn
  return [center[0] + Math.cos(t) * a[0] + Math.sin(t) * b[0], center[1] + Math.cos(t) * a[1] + Math.sin(t) * b[1]]
}

/** The attributes that place things on a .cdxml page: points, boxes and arrows' 3D points, whose z stays. */
const PLACES = /\b(p|BoundingBox|CurvePoints|Head3D|Tail3D|Center3D|MajorAxisEnd3D|MinorAxisEnd3D)="([^"]*)"/g

/** How far in from the page's corner a drawing goes, in points: half an inch. */
const MARGIN = 36

/**
 * The text of a .cdxml file with its drawing moved to the page's top left
 * corner, a margin in: Indigo writes it about the origin, half off the page
 * ChemDraw shows.
 */
export function onPage(text: string): string {
  let left = Infinity
  let top = Infinity
  const each = (name: string, value: string, use: (x: number, y: number) => void): void => {
    const values = numbers(value)
    const stride = name.endsWith('3D') ? 3 : 2
    for (let i = 0; i + 1 < values.length; i += stride) use(values[i], values[i + 1])
  }
  for (const tag of text.matchAll(TAG)) {
    if (tag[1] || tag[2] === 'page' || tag[2] === 'CDXML') continue
    for (const [, name, value] of tag[3].matchAll(PLACES))
      each(name, value, (x, y) => {
        left = Math.min(left, x)
        top = Math.min(top, y)
      })
  }
  if (!Number.isFinite(left) || !Number.isFinite(top)) return text
  const dx = MARGIN - left
  const dy = MARGIN - top
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return text
  const round = (value: number): string => String(Math.round(value * 100) / 100)
  return text.replace(TAG, (whole: string, closing: string, name: string) =>
    closing || name === 'CDXML'
      ? whole
      : whole.replace(PLACES, (_: string, attribute: string, value: string) => {
          const values = numbers(value)
          const stride = attribute.endsWith('3D') ? 3 : 2
          const moved = values.map((v, i) => (i % stride === 0 ? v + dx : i % stride === 1 ? v + dy : v))
          return `${attribute}="${moved.map(round).join(' ')}"`
        })
  )
}

/** What Stemma writes into a .cdxml file for ChemDraw to show. */
export interface ChemDrawMarks {
  /** Symbols, each with a point on the way out from its atom, which ChemDraw turns it by, and the atom's id. */
  symbols: { type: number; from: Point; to: Point; node?: number }[]
  texts: ChemDrawText[]
  /** Orbitals, from the nucleus to the end of the lobe or the edge, and ChemDraw's name for each. */
  orbitals: ChemDrawOrbital[]
  /** Arcs round `center`, from `tail` to `head`, `sweep` degrees: positive anticlockwise on the page, as ChemDraw counts. */
  arcs: { tail: Point; head: Point; center: Point; radius: number; sweep: number; electrons: 1 | 2; barb: 'left' | 'right' }[]
}

/** Takes out what Stemma writes for ChemDraw: its symbols, partial charges and curved arrows. */
export function withoutMarks(text: string): string {
  const spans: [number, number][] = []
  const stack: string[] = []
  for (const tag of text.matchAll(TAG)) {
    const [whole, closing, name, rest, empty] = tag
    if (closing) {
      const at = stack.lastIndexOf(name)
      if (at >= 0) stack.length = at
      continue
    }
    const values = attributes(rest)
    const inNode = stack.includes('n')
    const ours =
      (name === 'graphic' && values.GraphicType === 'Symbol' && MARK_SYMBOLS.has(symbolType(values.SymbolType))) ||
      (name === 'graphic' && values.GraphicType === 'Orbital' && ORBITAL_TYPES.test(values.OrbitalType ?? '')) ||
      (name === 'arrow' && values.AngularSize !== undefined) ||
      // The older arc ChemDraw keeps beside each curved arrow, for older versions of itself, which would stay with the arrow gone.
      (name === 'graphic' && values.GraphicType === 'Arc' && values.SupersededBy !== undefined) ||
      (name === 't' && !inNode && !empty && PARTIAL.test(decode(text.slice(tag.index + whole.length, text.indexOf('</t>', tag.index)))))
    if (ours) {
      // With the line it is on, when it is alone on it.
      let start = tag.index
      while (start > 0 && (text[start - 1] === ' ' || text[start - 1] === '\t')) start--
      if (start > 0 && text[start - 1] === '\n') start--
      spans.push([start, spanEnd(text, tag.index, whole, !!empty, name)])
    }
    if (!empty) stack.push(name)
  }
  let result = text
  for (const [start, end] of spans.sort((a, b) => b[0] - a[0])) if (end > start) result = result.slice(0, start) + result.slice(end)
  return result
}

/** The text of a .cdxml file with these marks drawn in it as ChemDraw's own, in place of any it had. */
export function withMarks(text: string, marks: ChemDrawMarks): string {
  const bare = withoutMarks(text)
  if (marks.symbols.length + marks.texts.length + marks.arcs.length + marks.orbitals.length === 0) return bare
  const end = bare.lastIndexOf('</page>')
  if (end < 0) return bare
  let id = Math.max(0, ...[...bare.matchAll(/\bid="(\d+)"/g)].map((match) => Number(match[1])))
  const next = (): number => ++id
  const name = (type: number): string => Object.keys(SYMBOL_TYPES).find((key) => SYMBOL_TYPES[key] === type) ?? 'LonePair'
  const round = (value: number): string => String(Math.round(value * 100) / 100)
  const point = (p: Point): string => `${round(p[0])} ${round(p[1])}`
  const font = /<font\b[^>]*\bid="(\d+)"/.exec(bare)?.[1]
  const lines: string[] = []
  for (const { type, from, to, node } of marks.symbols) {
    const opening = `<graphic id="${next()}" BoundingBox="${point(from)} ${point(to)}" GraphicType="Symbol" SymbolType="${name(type)}"`
    // A lone pair or an electron tied to its atom moves with it in ChemDraw.
    lines.push(node !== undefined && type <= 1 ? `${opening}><represent object="${node}" attribute="Radical"/></graphic>` : `${opening}/>`)
  }
  for (const { type, from, to } of marks.orbitals) {
    lines.push(`<graphic id="${next()}" BoundingBox="${point(to)} ${point(from)}" GraphicType="Orbital" OrbitalType="${type}"/>`)
  }
  for (const { text: caption, at } of marks.texts) {
    // Ten points high, about as wide: p is where its baseline starts.
    const box = [at[0] - 5, at[1] - 5, at[0] + 5, at[1] + 3.5].map(round).join(' ')
    lines.push(
      `<t id="${next()}" p="${round(at[0] - 5)} ${round(at[1] + 3.5)}" BoundingBox="${box}" InterpretChemically="no"><s${font ? ` font="${font}"` : ''} size="10" face="0">${caption}</s></t>`
    )
  }
  for (const arc of marks.arcs) {
    const box = [arc.center[0] - arc.radius, arc.center[1] - arc.radius, arc.center[0] + arc.radius, arc.center[1] + arc.radius].map(round).join(' ')
    const head = arc.electrons === 1 ? (arc.barb === 'left' ? 'HalfLeft' : 'HalfRight') : 'Full'
    lines.push(
      `<arrow id="${next()}" BoundingBox="${box}" FillType="None" ArrowheadHead="${head}" ArrowheadType="Solid" HeadSize="1000" ArrowheadCenterSize="875" ArrowheadWidth="250"` +
        ` AngularSize="${round(arc.sweep)}" Head3D="${point(arc.head)} 0" Tail3D="${point(arc.tail)} 0" Center3D="${point(arc.center)} 0"` +
        ` MajorAxisEnd3D="${point([arc.center[0] + arc.radius, arc.center[1]])} 0" MinorAxisEnd3D="${point([arc.center[0], arc.center[1] - arc.radius])} 0"/>`
    )
  }
  // Indented as the page's other children are.
  const indent = /\n([ \t]*)<\/page>/.exec(bare.slice(Math.max(0, end - 200)))?.[1] ?? ''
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
  const drawing: ChemDrawDrawing = { nodes: [], bonds: [], symbols: [], texts: [], arcs: [], orbitals: [] }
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
