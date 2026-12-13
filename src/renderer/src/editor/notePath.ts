import { Facet } from '@codemirror/state'

/**
 * Where the note being edited is, for the extensions that resolve links
 * relative to it. A function, because the note can be renamed or moved
 * while it is open.
 */
export const notePath = Facet.define<() => string, () => string>({
  combine: (values) => values[0] ?? (() => '')
})

/**
 * The text of the whole note, where an editor shows only part of it: the
 * editor of a table cell. Null in the note's own editor.
 */
export const noteText = Facet.define<() => string, (() => string) | null>({
  combine: (values) => values[0] ?? null
})
