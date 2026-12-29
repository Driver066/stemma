import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Layers } from 'lucide-react'
import { isCppSource } from '../../../shared/cppProfiles'
import { parentDir } from '../../../shared/paths'
import { t, useLocale } from '../i18n'
import { saveProfiles, useProfiles } from './cppProfiles'
import './buildProfiles.css'

export function BuildProfiles({ path }: { path: string }) {
  const { selected } = useProfiles(path)
  useLocale()
  const [open, setOpen] = useState(false)
  if (!isCppSource(path)) return null
  const name = selected || t('cpp.single')
  return <>
    <button className="cpp-profile" type="button" title={t('cpp.profiles') + ' · ' + name}
      aria-label={t('cpp.profiles') + ' · ' + name} onClick={() => setOpen(true)}>
      <Layers size={14} /><span>{name}</span>
    </button>
    {open && createPortal(<ProfileDialog key={path} path={path} close={() => setOpen(false)} />, document.body)}
  </>
}

function ProfileDialog({ path, close }: { path: string; close(): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const profiles = useProfiles(path)
  const { selected, items } = profiles
  const [index, setIndex] = useState(items.findIndex((p) => p.name === selected))
  const [name, setName] = useState(selected)
  const [sources, setSources] = useState(items[index]?.sources ?? [])
  const [files, setFiles] = useState<string[]>()
  const [filter, setFilter] = useState('')
  const [error, setError] = useState(false)
  const [remove, setRemove] = useState(false)
  const single = index === -1
  const duplicate = items.some((p, i) => i !== index && p.name === name.trim())
  const missing = files && sources.filter((p) => !files.includes(p))
  const disabled = !single && (!files || !name.trim() || duplicate || !sources.length || sources.length > 128 || !!missing?.length)
  useEffect(() => {
    dialog.current?.showModal()
    void window.stemma.fs.files().then((paths) => {
      const local = (file: string) => Number(parentDir(file) === parentDir(path))
      setFiles(paths.filter((p) => p !== path && isCppSource(p)).sort((a, b) => local(b) - local(a) || a.localeCompare(b)))
    }).catch(() => setError(true))
  }, [path])
  function choose(next: number) {
    setIndex(next)
    setName(items[next]?.name ?? '')
    setSources(items[next]?.sources ?? [])
    setFilter('')
    setRemove(false)
  }
  function commit(deleting = false) {
    const rest = items.filter((_, i) => i !== index)
    const profile = { name: name.trim(), sources }
    if (!single && !deleting) rest.splice(index, 0, profile)
    try {
      saveProfiles(path, { items: rest, selected: deleting ? (selected === items[index].name ? '' : selected) : single ? '' : profile.name })
      close()
    } catch { setError(true) }
  }
  return <dialog className="build-profiles" ref={dialog} aria-label={t('cpp.profiles')} onCancel={close}>
    <h3>{t('cpp.profiles')}</h3>
    <p>{t('cpp.hint')}</p>
    <code>{path}</code>
    <select aria-label={t('cpp.profiles')} value={index} onChange={(e) => choose(Number(e.target.value))}>
      <option value={-1}>{t('cpp.single')}</option>
      {items.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
      <option value={items.length}>{t('cpp.new')}</option>
    </select>
    {!single && <>
      <input aria-label={t('cpp.name')} placeholder={t('cpp.name')} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      {duplicate && <p role="alert">{t('cpp.duplicate')}</p>}
      <input type="search" aria-label={t('cpp.filter')} placeholder={t('cpp.filter')} value={filter} onChange={(e) => setFilter(e.target.value)} />
      <section>
        {[...(missing ?? []), ...(files ?? [])].filter((p) => p.toLowerCase().includes(filter.toLowerCase())).map((p) =>
          <label key={p}><input type="checkbox" checked={sources.includes(p)}
            onChange={(e) => setSources(e.target.checked ? [...sources, p] : sources.filter((x) => x !== p))} />
            {p} {missing?.includes(p) && t('cpp.missing')}
          </label>)}
        {files && !files.length && <p>{t('cpp.empty')}</p>}
      </section>
      <p>{t('cpp.count', { n: String(sources.length) })}</p>
    </>}
    {error && <p role="alert">{t('cpp.error')}</p>}
    <footer>
      {items[index] && <button type="button" className="dialog-button" onClick={() => remove ? commit(true) : setRemove(true)}>
        {t(remove ? 'cpp.confirm' : 'cpp.delete')}
      </button>}
      <button type="button" className="dialog-button" onClick={close}>{t('dialog.cancel')}</button>
      <button type="button" className="dialog-button" data-primary="true" disabled={disabled} onClick={() => commit()}>{t('cpp.apply')}</button>
    </footer>
  </dialog>
}
