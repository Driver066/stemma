import { splitExtension } from '../../../shared/paths'

interface IconSpec {
  /** One of the icon colors defined in styles.css. */
  color: string
  /** A short label, or a named shape. */
  label?: string
  shape?: 'text' | 'image' | 'page'
}

const ICONS: Record<string, IconSpec> = {
  md: { color: 'blue', label: 'M↓' },
  markdown: { color: 'blue', label: 'M↓' },
  tex: { color: 'teal', label: 'TeX' },
  sty: { color: 'teal', label: 'TeX' },
  cls: { color: 'teal', label: 'TeX' },
  bib: { color: 'teal', label: 'Bib' },
  py: { color: 'yellow', label: 'Py' },
  pyi: { color: 'yellow', label: 'Py' },
  ipynb: { color: 'orange', label: 'Nb' },
  c: { color: 'blue', label: 'C' },
  h: { color: 'purple', label: 'H' },
  cc: { color: 'blue', label: 'C++' },
  cpp: { color: 'blue', label: 'C++' },
  cxx: { color: 'blue', label: 'C++' },
  hh: { color: 'purple', label: 'H++' },
  hpp: { color: 'purple', label: 'H++' },
  hxx: { color: 'purple', label: 'H++' },
  json: { color: 'yellow', label: '{}' },
  yaml: { color: 'purple', label: 'yml' },
  yml: { color: 'purple', label: 'yml' },
  toml: { color: 'purple', label: 'cfg' },
  csv: { color: 'green', label: 'csv' },
  js: { color: 'yellow', label: 'JS' },
  ts: { color: 'blue', label: 'TS' },
  html: { color: 'orange', label: '<>' },
  css: { color: 'blue', label: '#' },
  sh: { color: 'green', label: '>_' },
  pdf: { color: 'red', label: 'PDF' },
  txt: { color: 'gray', shape: 'text' },
  log: { color: 'gray', shape: 'text' },
  png: { color: 'purple', shape: 'image' },
  jpg: { color: 'purple', shape: 'image' },
  jpeg: { color: 'purple', shape: 'image' },
  gif: { color: 'purple', shape: 'image' },
  svg: { color: 'purple', shape: 'image' },
  webp: { color: 'purple', shape: 'image' }
}

const FALLBACK: IconSpec = { color: 'gray', shape: 'page' }

/** The icon for a file name. Exported for tests. */
export function iconFor(name: string): IconSpec {
  const { extension } = splitExtension(name)
  const key = extension.slice(1).toLowerCase()
  return Object.hasOwn(ICONS, key) ? ICONS[key] : FALLBACK
}

/** A small icon that tells file types apart at a glance. */
export function FileIcon({ name }: { name: string }) {
  const spec = iconFor(name)
  if (spec.label) {
    return (
      <span
        className="file-icon"
        data-color={spec.color}
        data-length={spec.label.length}
        aria-hidden="true"
      >
        {spec.label}
      </span>
    )
  }
  return (
    <span className="file-icon" data-color={spec.color} aria-hidden="true">
      <svg viewBox="0 0 16 16" width="14" height="14">
        {spec.shape === 'image' ? (
          <>
            <rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="5.6" cy="6.4" r="1.1" fill="currentColor" />
            <path d="M2.8 11.6l3.2-3 2.2 2 2-1.8 3 2.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <path d="M4 1.8h5l3 3v9.4H4z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M9 1.8v3h3" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            {spec.shape === 'text' && (
              <path d="M6 8h4M6 10.5h4" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
            )}
          </>
        )}
      </svg>
    </span>
  )
}
