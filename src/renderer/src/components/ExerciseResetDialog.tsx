import { useEffect, useRef, useState } from 'react'
import { progressByFolder, progressChanges, resetProgress } from '../exercises/store'
import { t, useLocale } from '../i18n'
import { toasts } from '../notifications'
import './exerciseReset.css'

/** History is shared by windows. Choose one explicit scope before resetting. */
export function ExerciseResetDialog({ onClose }: { onClose(): void }) {
  useLocale()
  const ref = useRef<HTMLDialogElement>(null)
  const [folders, setFolders] = useState(progressByFolder)
  const [selected, setSelected] = useState('sandbox')
  useEffect(() => progressChanges.subscribe(() => setFolders(progressByFolder())), [])
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog className="exercise-reset" ref={ref} aria-labelledby="exercise-reset-title" onCancel={onClose}>
      <h2 id="exercise-reset-title">{t('exercise.resetConfirm')}</h2>
      <div role="radiogroup" aria-labelledby="exercise-reset-title">
        {Array.from(folders, ([path, { done }]) => (
          <label key={path}>
            <input type="radio" name="scope" checked={selected === path} onChange={() => setSelected(path)} />
            <span>{path === 'sandbox' ? t('sandbox.badge') : path.split(/[\\/]/).pop() || path}
              {path !== 'sandbox' && <small>{path}</small>}
            </span>
            <span>{t('exercise.resetCount', { count: String(done) })}</span>
          </label>
        ))}
      </div>
      <p>{t('exercise.resetDetail')}</p>
      <footer>
        <button type="button" className="dialog-button" onClick={onClose}>{t('dialog.cancel')}</button>
        <button type="button" className="dialog-button" data-primary="true" disabled={!folders.has(selected)} onClick={() => {
          resetProgress(selected)
          onClose()
          toasts.publish(t('exercise.resetDone'))
        }}>
          {t(selected === 'sandbox' ? 'exercise.resetSandbox' : 'exercise.resetFolder')}
        </button>
      </footer>
    </dialog>
  )
}
