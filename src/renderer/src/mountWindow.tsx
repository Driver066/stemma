import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts.css'
import './styles.css'
import { getLocale } from './i18n'
import { IconDefaults } from './icons'
import './theme'
import './motion'

export function mountWindow(view: ReactNode): void {
  document.documentElement.lang = getLocale()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <IconDefaults>{view}</IconDefaults>
    </StrictMode>
  )
}
