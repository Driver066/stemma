/**
 * The HTML that notes use for formatting inside a line, such as `<u>`,
 * `<sup>`, `<br>` and `<span style="color: red">`. Notes are shown with
 * these tags applied and everything else in HTML left as text, so that a
 * note cannot run scripts or load things. A style is reduced to its color
 * and background color.
 */

/** An empty GitHub-style anchor. Keep the name as text, never as a DOM id or HTML. */
export const CUSTOM_ANCHOR = /<a[ \t]+(?:id|name)[ \t]*=[ \t]*(["'])([\p{L}\p{M}\p{N}_.:-]+)\1[ \t]*>[ \t]*<\/a[ \t]*>/iu

export function readAnchor(text: string): string | null {
  const tag = text.trim()
  if (!tag.startsWith('<')) return null
  const match = CUSTOM_ANCHOR.exec(tag)
  return match && match[0] === tag ? match[2] : null
}

/** Each tag that is applied, and how its text looks. */
export const INLINE_HTML_STYLES: Record<string, string> = {
  u: 'text-decoration: underline',
  ins: 'text-decoration: underline',
  s: 'text-decoration: line-through',
  del: 'text-decoration: line-through',
  strike: 'text-decoration: line-through',
  b: 'font-weight: 700',
  strong: 'font-weight: 700',
  i: 'font-style: italic',
  em: 'font-style: italic',
  mark: 'background-color: var(--highlight, #fff3a3); color: inherit; border-radius: 2px',
  sub: 'vertical-align: sub; font-size: 0.8em',
  sup: 'vertical-align: super; font-size: 0.8em',
  small: 'font-size: 0.85em',
  kbd: 'font-family: var(--font-mono, monospace); font-size: 0.85em; border: 1px solid #bbb; border-radius: 3px; padding: 0 3px',
  span: '',
  font: ''
}

/** A color as CSS writes it, and nothing that could be more than a color. */
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]+|(?:rgb|rgba|hsl|hsla)\([\d\s.,%]+\)|var\(--[\w-]+\))$/i

export interface InlineHtmlTag {
  /** The tag's name in lower case, such as `u` or `br`. */
  name: string
  closing: boolean
  /** What follows the name inside the brackets. */
  attributes: string
}

/** Reads `<u>`, `</span>` or `<br/>`. Null for anything that is not a single tag. */
export function readInlineTag(text: string): InlineHtmlTag | null {
  const match = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s[^<>]*?)?)\/?>$/.exec(text)
  if (!match) return null
  return { name: match[2].toLowerCase(), closing: match[1] === '/', attributes: match[3] }
}

/**
 * The CSS that the opening tag `name` with `attributes` gives its text: ''
 * for a tag that changes nothing, null for a tag that is not applied.
 */
export function inlineHtmlStyle(name: string, attributes: string): string | null {
  const base = INLINE_HTML_STYLES[name]
  if (base === undefined) return null
  const styles = base ? [base] : []
  if (name === 'font') {
    const color = /\bcolor\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1]
    if (color && COLOR.test(color)) styles.push(`color: ${color}`)
  }
  const style = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attributes)
  for (const rule of (style?.[1] ?? style?.[2] ?? '').split(';')) {
    const [property, ...rest] = rule.split(':')
    const value = rest.join(':').trim()
    const key = property?.trim().toLowerCase()
    if ((key === 'color' || key === 'background-color' || key === 'background') && COLOR.test(value)) {
      styles.push(`${key === 'background' ? 'background-color' : key}: ${value}`)
    }
  }
  return styles.join('; ')
}

/** True for `<br>`, `<br/>` and `<br />`. */
export const isLineBreakTag = (tag: InlineHtmlTag): boolean => tag.name === 'br' && !tag.closing
