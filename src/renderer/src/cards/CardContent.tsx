import { useLayoutEffect, useMemo, useRef } from 'react'
import { useLocale } from '../i18n'
import { drawStructures, renderMarkdown } from '../notebook/markdown'

/** Use the same Markdown, math and workspace image resolution as a note. */
export function CardContent({ text, source }: { text: string; source?: string }) {
  const locale = useLocale()
  const node = useRef<HTMLDivElement>(null)
  // Keep the populated DOM while typing an answer. A new face needs its
  // own drawings, chemical structures and diagram layout observers.
  const markup = useMemo(() => ({ __html: renderMarkdown(text, source) }), [text, source, locale])
  useLayoutEffect(() => drawStructures(node.current), [markup])
  return <div ref={node} className="card-content nb-markdown" onClick={(event) => {
    if ((event.target as Element).closest('a')) event.preventDefault()
  }} dangerouslySetInnerHTML={markup} />
}
