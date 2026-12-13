/**
 * Whether typing `'` or `"` in the text of a note adds the closing one too,
 * as the setting says. Kept here rather than read from the settings so that
 * the editor's syntax support needs no settings to load, as in tests.
 */
let pairing = false

export function setQuotePairing(on: boolean): void {
  pairing = on
}

export function pairsQuotesInText(): boolean {
  return pairing
}
