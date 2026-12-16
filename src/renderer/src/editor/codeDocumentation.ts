import MarkdownIt from 'markdown-it'
import type { ServerLanguage } from '../../../shared/languageServer'
import { inlineMath } from '../../../shared/noteMarkdown'
import katex from '../katex'

/** Language-server Markdown has math in prose, but no raw HTML, note embeds or file access. */
const markdown = new MarkdownIt({ html: false, linkify: false })
markdown.inline.ruler.before('escape', 'math', inlineMath)
markdown.renderer.rules.math_inline = (tokens, index, _, env) => formula(tokens[index].content, false, env)
markdown.renderer.rules.math_display = (tokens, index, _, env) => formula(tokens[index].content, true, env)

function formula(source: string, displayMode: boolean, server?: Record<string, unknown>): string {
  // Math is tokenized before Markdown escapes. Undo the escapes added by
  // these servers within formulas only, preserving TeX commands and braces.
  let tex = source
  if (server?.language === 'cpp') tex = tex.replace(/\\([\\_*])/g, '$1')
  if (server?.language === 'python') {
    tex = tex.replace(/\\([_*])/g, '$1').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
  }
  try {
    return katex.renderToString(tex, {
      displayMode, trust: false, throwOnError: true, strict: 'ignore', maxSize: 10, output: 'html'
    })
  } catch {
    // Preserve the author's text when this isn't TeX that KaTeX understands.
    const marker = displayMode ? '$$' : '$'
    return markdown.utils.escapeHtml(marker + source + marker)
  }
}

export type Documentation = string | { kind?: string; value: string } | { language: string; value: string }

/** Plain text and marked code stay literal, including any dollar signs inside. */
export function documentationHtml(value: Documentation | Documentation[], language: ServerLanguage | null): string {
  if (Array.isArray(value)) return value.map((item) => documentationHtml(item, language)).join('')
  if (typeof value === 'string') return markdown.render(value, { language })
  if ('language' in value) {
    const id = markdown.utils.escapeHtml(value.language)
    return `<pre><code class="language-${id}">${markdown.utils.escapeHtml(value.value)}</code></pre>`
  }
  if (value.kind === 'plaintext') return `<pre>${markdown.utils.escapeHtml(value.value)}</pre>`
  return markdown.render(value.value, { language })
}
