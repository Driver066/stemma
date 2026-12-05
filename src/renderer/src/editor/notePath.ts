import { Facet } from '@codemirror/state'

/**
 * Where the note being edited is, for the extensions that resolve links
 * relative to it. A function, because the note can be renamed or moved
 * while it is open.
 */
export const notePath = Facet.define<() => string, () => string>({
  combine: (values) => values[0] ?? (() => '')
})
