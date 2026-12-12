import { StateEffect } from '@codemirror/state'

/**
 * Asks for a new structure where the cursor is: a structure file in the
 * attachment folder, embedded there and opened beside the note to draw in.
 * Carried out by the attachments extension.
 */
export const drawStructure = StateEffect.define<null>()

/** Asks for a new drawing where the cursor is, as drawStructure asks for a structure. */
export const startDrawing = StateEffect.define<null>()
