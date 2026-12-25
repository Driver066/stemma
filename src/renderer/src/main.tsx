import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'dockview-react/dist/styles/dockview.css'
import './fonts.css'
import './styles.css'
import './illustrations/workspace.css'
import './illustrations/code.css'
import './editor/diagnosticCards.css'
import { App } from './App'
import { getLocale } from './i18n'
import { PrintView } from './print/PrintView'
import { QuickCapture } from './tasks/QuickCapture'
import { IconDefaults } from './icons'
import './theme'
import './motion'

document.documentElement.lang = getLocale()

// The quick capture's small window is `#quick-capture`.
// The hidden page that lays out a note for export to PDF: `#print=<note>&options=<json>`.
const printing = location.hash.startsWith('#print=') ? new URLSearchParams(location.hash.slice(1)) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <IconDefaults>
      {printing ? (
        <PrintView path={printing.get('print') ?? ''} options={printing.get('options')} />
      ) : location.hash === '#quick-capture' ? (
        <QuickCapture />
      ) : (
        <App />
      )}
    </IconDefaults>
  </StrictMode>
)
