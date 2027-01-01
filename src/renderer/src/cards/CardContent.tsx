import { useMemo } from 'react'
import { calloutLook, defaultTitle } from '../editor/callouts'
import { t, useLocale } from '../i18n'
import { workspaceFiles } from '../links/fileIndex'
import { renderNote } from '../print/renderNote'

/** Use the same Markdown, math and workspace image resolution as a note. */
export function CardContent({ text, source }: { text: string; source?: string }) {
  const locale = useLocale()
  const html = useMemo(() => renderNote(text, {
    notePath: source ?? '', files: workspaceFiles(), calloutLook, calloutTitle: defaultTitle, translate: t
  }), [text, source, locale])
  return <div className="card-content nb-markdown" onClick={(event) => {
    if ((event.target as Element).closest('a')) event.preventDefault()
  }} dangerouslySetInnerHTML={{ __html: html }} />
}
