import { SGroup } from 'ketcher-core'

/**
 * Ketcher draws a contracted abbreviation, such as Boc, at the middle of its
 * atoms, with the bond to it stretched out that far. ChemDraw, and Indigo's
 * pictures of the same file, write it where its atom that holds on is, as a
 * label in that atom's place: so does the editor now.
 */
let patched = false

export function patchKetcher(): void {
  if (patched) return
  patched = true
  type Position = { atomId: number; position: unknown }
  type Struct = { atoms: Map<number, { pp: unknown }> }
  const prototype = SGroup.prototype as unknown as {
    getContractedPosition(this: SGroup, struct: Struct): Position
  }
  const original = prototype.getContractedPosition
  prototype.getContractedPosition = function (this: SGroup, struct: Struct): Position {
    const points = this.getAttachmentPoints?.() ?? []
    const atom = points.length === 1 ? struct.atoms.get(points[0].atomId) : undefined
    if (this.type === SGroup.TYPES.SUP && atom) return { atomId: points[0].atomId, position: atom.pp }
    return original.call(this, struct)
  }
}
