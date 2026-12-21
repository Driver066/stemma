import { FileUp, Plus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { MAX_SAMPLE_BYTES, MAX_SAMPLE_FILES } from '../../../shared/samples'
import type { ExpectedFile } from '../../../shared/samples'
import { t } from '../i18n'

interface Props {
  output: boolean
  files: ExpectedFile[]
  onChange(files: ExpectedFile[]): void
}

function encode(data: Uint8Array): string {
  let value = ''
  for (let i = 0; i < data.length; i += 8192) value += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(value)
}

/** Imports a snapshot, never a link to a path on this computer. */
function FileField({ file, output, remove, update }: {
  file: ExpectedFile
  output: boolean
  remove(): void
  update(value: ExpectedFile): void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const mode = file.existsOnly ? 'exists' : file.binary ? 'binary' : 'text'
  const size = file.binary ? atob(file.content).length : 0

  const read = async (chosen: File): Promise<void> => {
    setError('')
    if (chosen.size > MAX_SAMPLE_BYTES) {
      setError(t('samples.problem.size'))
      return
    }
    try {
      const bytes = new Uint8Array(await chosen.arrayBuffer())
      const path = file.path || chosen.name
      if (!file.binary && !bytes.includes(0)) {
        try {
          update({ path, content: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) })
          return
        } catch {
          // Invalid UTF-8 is binary. Keep the original bytes.
        }
      }
      update({ path, binary: true, content: encode(bytes) })
    } catch {
      setError(t('samples.importError'))
    }
  }
  const importLabel = t('samples.import')
  return (
    <div className="sample-file">
      <div className="sample-file-head">
        <input
          className="sample-file-path"
          placeholder={output ? 'result.txt' : 'data.in'}
          aria-label={t('samples.path')}
          value={file.path}
          maxLength={200}
          spellCheck={false}
          onChange={(event) => update({ ...file, path: event.target.value })}
        />
        <select
          aria-label={output ? t('samples.outputs') : t('samples.inputs')}
          value={mode}
          onChange={(event) => {
            const next = event.target.value
            const binary = next === 'binary' || (next === 'exists' && file.binary)
            let content = file.content
            if (binary && !file.binary) content = encode(new TextEncoder().encode(content))
            if (!binary && file.binary) content = new TextDecoder().decode(Uint8Array.from(atob(content), (s) => s.charCodeAt(0)))
            update({ path: file.path, content, binary, ...(output ? { existsOnly: next === 'exists' } : {}) })
          }}
        >
          <option value="text">{t('samples.text')}</option>
          <option value="binary">{t('samples.binary')}</option>
          {output && <option value="exists">{t('samples.exists')}</option>}
        </select>
        <input type="file" hidden ref={picker} onChange={(event) => {
          const chosen = event.target.files?.[0]
          if (chosen) void read(chosen)
          event.target.value = ''
        }} />
        {!file.existsOnly && (
          <button type="button" className="icon-button" title={importLabel} aria-label={importLabel} onClick={() => picker.current?.click()}>
            <FileUp size={15} />
          </button>
        )}
        <button type="button" className="icon-button" onClick={remove} aria-label={t('samples.removeFile')} title={t('samples.removeFile')}>
          <X size={14} />
        </button>
      </div>
      {!file.existsOnly && (file.binary ? (
        <button type="button" className="sample-import" onClick={() => picker.current?.click()}>
          {size ? t('samples.binaryData', { size: String(size) }) : t('samples.binaryEmpty')} · {importLabel}
        </button>
      ) : (
        <textarea
          rows={2} spellCheck={false} value={file.content} className="sample-file-content"
          aria-label={output ? t('samples.expectedContent') : t('samples.fileContent')}
          placeholder={output ? t('samples.expectedContent') : t('samples.fileContent')}
          onChange={(event) => update({ ...file, content: event.target.value })}
        />
      ))}
      {error && <div role="alert">{error}</div>}
    </div>
  )
}

export function FileFields({ output, files, onChange }: Props) {
  const add = output ? t('samples.addOutput') : t('samples.addInput')
  return (
    <div className="sample-file-group">
      <div className="sample-field-label">
        <span>{output ? t('samples.outputs') : t('samples.inputs')}</span>
        <button
          type="button"
          className="icon-button sample-file-add"
          aria-label={add}
          title={add}
          disabled={files.length >= MAX_SAMPLE_FILES}
          onClick={() => onChange([...files, { path: '', content: '' }])}
        >
          <Plus size={15} />
        </button>
      </div>
      {files.map((file, i) => (
        <FileField
          key={i} file={file} output={output}
          remove={() => onChange(files.filter((_, j) => j !== i))}
          update={(next) => onChange(files.map((prior, j) => j === i ? next : prior))}
        />
      ))}
    </div>
  )
}
