/**
 * The text a snippet inserts, with the places the cursor visits afterwards.
 *
 * A replacement is written the way LaTeX Suite writes it: `$0`, `$1`, ...
 * are stops, visited in that order with Tab; `${0:n}` is a stop that starts
 * out holding `n`, selected so that typing replaces it; stops with the same
 * number are edited together; `${VISUAL}` is the text that was selected.
 */

export interface Stop {
  /** Stops are visited from the lowest number up. */
  number: number
  /** Where the stop is, counted from the start of the inserted text. */
  from: number
  to: number
}

export interface Expansion {
  text: string
  /** In the order they appear in the text. */
  stops: Stop[]
}

/** The index of the brace that closes the one before `start`, or -1. */
function closingBrace(template: string, start: number): number {
  let depth = 1
  for (let index = start; index < template.length; index++) {
    const char = template[index]
    if (char === '\\') index++ // an escaped brace is text, not grouping
    else if (char === '{') depth++
    else if (char === '}' && --depth === 0) return index
  }
  return -1
}

export function parseTemplate(template: string, visual = ''): Expansion {
  let text = ''
  const stops: Stop[] = []
  for (let index = 0; index < template.length; ) {
    const rest = template.slice(index)
    const plain = /^\$(\d+)/.exec(rest)
    if (plain) {
      stops.push({ number: Number(plain[1]), from: text.length, to: text.length })
      index += plain[0].length
      continue
    }
    if (rest.startsWith('${VISUAL}')) {
      text += visual
      index += '${VISUAL}'.length
      continue
    }
    const braced = /^\$\{(\d+)([:}])/.exec(rest)
    if (braced) {
      const contentStart = index + braced[0].length
      const end = braced[2] === '}' ? contentStart - 1 : closingBrace(template, contentStart)
      if (end !== -1) {
        const content = braced[2] === '}' ? '' : template.slice(contentStart, end)
        stops.push({ number: Number(braced[1]), from: text.length, to: text.length + content.length })
        text += content
        index = end + 1
        continue
      }
    }
    text += template[index]
    index++
  }
  return { text, stops }
}

/** An expansion written out directly, for text that must not be read as a template. */
export function expansion(parts: (string | number)[]): Expansion {
  let text = ''
  const stops: Stop[] = []
  for (const part of parts) {
    if (typeof part === 'string') text += part
    else stops.push({ number: part, from: text.length, to: text.length })
  }
  return { text, stops }
}
