/**
 * Counting the words of a note, as the status bar shows them. A word is a
 * run of letters or digits in scripts written with spaces, or one character
 * of Chinese, Japanese or Korean, which are written without them. Front
 * matter and `%%comments%%` are not counted.
 */

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const TOKEN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}][\p{L}\p{N}\p{M}'’_-]*/gu

export interface Count {
  words: number
  /** Characters other than white space. */
  characters: number
}

/** The text that is counted: without front matter and comments. */
export function countedText(text: string): string {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '').replace(/%%[\s\S]*?%%/g, '')
}

export function countWords(text: string): Count {
  let words = 0
  for (const match of text.matchAll(TOKEN)) if (match[0] !== '') words++
  let characters = 0
  for (const char of text) if (!/\s/.test(char)) characters++
  return { words, characters }
}

export function isCjk(char: string): boolean {
  return CJK.test(char)
}
