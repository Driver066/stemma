import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'dockview-react/dist/styles/dockview.css'
import './styles.css'
import { App } from './App'
import { getLocale } from './i18n'
import { PrintView } from './print/PrintView'

document.documentElement.lang = getLocale()

// The hidden page that lays out a note for export to PDF.
const printing = /^#print=(.*)$/.exec(location.hash)

createRoot(document.getElementById('root')!).render(
  <StrictMode>{printing ? <PrintView path={decodeURIComponent(printing[1])} /> : <App />}</StrictMode>
)
