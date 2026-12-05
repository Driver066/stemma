import { useMemo } from 'react'
import { parseDoc } from '../../../shared/docstrings'
import type { DocItem } from '../../../shared/docstrings'
import { t, useLocale } from '../i18n'
import { renderMarkdown } from '../notebook/markdown'

/**
 * A docstring shown in parts: the summary with its math typeset, then the
 * parameters, return values, exceptions, the rest and the examples.
 */

/**
 * A docstring's lines joined into paragraphs: it is wrapped by hand for a
 * narrow terminal, and the card wraps it again. Lists, quotes, headings,
 * tables, math blocks, examples, indented lines and everything inside a
 * fenced code block keep their own lines.
 */
export function unwrap(text: string): string {
  const fence = /^\s*(`{3,}|~{3,})/
  const keeps = (line: string): boolean =>
    line.trim() === '' || /^(\s|>|[*+-]\s|\d+[.)]\s|#{1,6}(\s|$)|\||\$\$|<)/.test(line) || fence.test(line)
  const out: string[] = []
  let open: string | null = null
  for (const line of text.split('\n')) {
    const marker = fence.exec(line)?.[1]
    if (open !== null) {
      // A fence closes with at least as many of the same mark.
      if (marker && marker[0] === open[0] && marker.length >= open.length) open = null
      out.push(line)
      continue
    }
    if (marker) {
      open = marker
      out.push(line)
      continue
    }
    const previous = out.length > 0 ? out[out.length - 1] : null
    if (previous !== null && !keeps(previous) && !keeps(line) && !previous.endsWith(':')) out[out.length - 1] = `${previous} ${line}`
    else out.push(line)
  }
  return out.join('\n')
}

/** Markdown with math, as in notes. */
function Prose({ text, path, className }: { text: string; path: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(unwrap(text), path), [text, path])
  return <div className={`function-prose ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />
}

function Items({ title, items, path }: { title: string; items: DocItem[]; path: string }) {
  if (items.length === 0) return null
  return (
    <>
      <h4>{title}</h4>
      <dl className="function-items">
        {items.map((item, index) => (
          <div key={index} className="function-doc-item">
            <dt>
              {item.name && <code className="function-param">{item.name}</code>}
              {item.type && <span className="function-type">{item.type}</span>}
            </dt>
            {item.text && (
              <dd>
                <Prose text={item.text} path={path} />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </>
  )
}

export function DocBody({ doc, path }: { doc: string; path: string }) {
  useLocale()
  const parts = useMemo(() => parseDoc(doc), [doc])
  return (
    <>
      {parts.summary ? <Prose text={parts.summary} path={path} /> : doc === '' && <p className="function-nodoc">{t('functions.noDoc')}</p>}
      <Items title={t('functions.params')} items={parts.params} path={path} />
      <Items title={t('functions.returns')} items={parts.returns} path={path} />
      <Items title={t('functions.raises')} items={parts.raises} path={path} />
      {parts.details && <Prose text={parts.details} path={path} />}
      {parts.examples.length > 0 && (
        <>
          <h4>{t('functions.examples')}</h4>
          {parts.examples.map((example, index) => (
            <pre key={index} className="function-example">
              {example}
            </pre>
          ))}
        </>
      )}
    </>
  )
}
