import { InlineContext } from '@lezer/markdown'
import type { MarkdownConfig } from '@lezer/markdown'

/**
 * `**bold**` and `*italic*` next to Chinese, Japanese and Korean text, as
 * Obsidian reads them. By CommonMark's rules a closing `**` that follows
 * punctuation must be followed by a space or more punctuation, so
 * `**第一条。**接着` stays plain text: Chinese puts no space there. Here a
 * CJK character on either side of the marks counts as if it were a space,
 * as the "CJK-friendly" amendment to CommonMark has it.
 */

const PUNCTUATION = /[\p{P}\p{S}]/u
const SPACE = /\s|^$/
const CJK =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}　-〿＀-￯⺀-⿟㇀-㇯︰-﹏]/u

const STAR = 42
const UNDERSCORE = 95

/** The character before `pos`, whole even when it is a surrogate pair. */
function before(cx: InlineContext, pos: number): string {
  const one = cx.slice(pos - 1, pos)
  if (/[\udc00-\udfff]/.test(one) && pos - 2 >= cx.offset) return cx.slice(pos - 2, pos)
  return one
}

function after(cx: InlineContext, pos: number): string {
  const one = cx.slice(pos, pos + 1)
  if (/[\ud800-\udbff]/.test(one)) return cx.slice(pos, pos + 2)
  return one
}

/** Whether a run of `*` or `_` can open and close emphasis, given what is around it. */
export function flanking(
  char: '*' | '_',
  previous: string,
  next: string
): { open: boolean; close: boolean } {
  const pBefore = PUNCTUATION.test(previous)
  const pAfter = PUNCTUATION.test(next)
  const sBefore = SPACE.test(previous)
  const sAfter = SPACE.test(next)
  const cjk = CJK.test(previous) || CJK.test(next)
  const left = !sAfter && (!pAfter || sBefore || pBefore || cjk)
  const right = !sBefore && (!pBefore || sAfter || pAfter || cjk)
  return {
    open: left && (char === '*' || !right || pBefore || CJK.test(previous)),
    close: right && (char === '*' || !left || pAfter || CJK.test(next))
  }
}

export const cjkEmphasis: MarkdownConfig = {
  parseInline: [
    {
      // The same name as the built-in parser, which it takes the place of.
      name: 'Emphasis',
      parse(cx, next, start) {
        if (next !== UNDERSCORE && next !== STAR) return -1
        let pos = start + 1
        while (cx.char(pos) === next) pos++
        const { open, close } = flanking(next === STAR ? '*' : '_', before(cx, start), after(cx, pos))
        return cx.addDelimiter(
          next === UNDERSCORE ? InlineContext.emphasisUnderscore : InlineContext.emphasisAsterisk,
          start,
          pos,
          open,
          close
        )
      }
    }
  ]
}
