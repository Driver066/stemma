/**
 * A ```smiles block in a note: a structure on each line, written in SMILES,
 * with a name after it if wanted, as in a .smi file: `CCO ethanol`. A
 * reaction is written with `>>`: `CC=O.[H][H]>>CCO`. Lines that start with
 * `#` are notes to oneself, and empty lines are left out.
 */

export interface SmilesLine {
  smiles: string
  /** The name written after the SMILES, or ''. */
  name: string
  /** Whether it is a reaction, which has no single shape in 3D. */
  reaction: boolean
}

export function isSmilesFence(info: string): boolean {
  return info.trim().split(/[\s{]/)[0].toLowerCase() === 'smiles'
}

export function readSmilesBlock(source: string): SmilesLine[] {
  const lines: SmilesLine[] = []
  for (const raw of source.split('\n')) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    const space = line.search(/\s/)
    const smiles = space < 0 ? line : line.slice(0, space)
    const name = space < 0 ? '' : line.slice(space).trim()
    lines.push({ smiles, name, reaction: smiles.includes('>') })
  }
  return lines
}
