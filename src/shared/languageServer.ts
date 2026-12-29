/** The languages whose code a language server reads: names in libraries are completed from it. */
export type ServerLanguage = 'python' | 'cpp' | 'java'

/** Whether a language server runs, or which program it needs that is not there. */
export type ServerStatus = { available: true; realRoot?: string } | { available: false; missing: string }
