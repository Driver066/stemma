import { ipcMain } from 'electron'
import type { WebContents } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '../shared/api'
import type { InkStroke, IpadUpdate } from '../shared/ipad'
import { ipadAddresses, startIpadServer } from './ipadServer'
import type { IpadServer } from './ipadServer'

const html = `<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Stemma</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/page.css">
<script defer src="/page.js"></script>
</head><body><div id="app"></div></body></html>`

/** A window owns at most one listener, including while the OS is binding its port. */
const sessions = new Map<number, { server?: IpadServer }>()

export function stopIpad(page: number): void {
  const session = sessions.get(page)
  sessions.delete(page)
  session?.server?.close()
}

export function registerIpad(isWorkspace: (contents: WebContents) => boolean): void {
  // A test workspace may have no LAN interface, or be on a public CI runner.
  const loopback = () => !!process.env.STEMMA_USER_DATA && process.env.STEMMA_IPAD_TEST_LOOPBACK === '1'
  ipcMain.handle(IPC.ipadAddresses, ({ sender }) => {
    if (!isWorkspace(sender)) return []
    return loopback() ? ['127.0.0.1'] : ipadAddresses()
  })
  ipcMain.handle(IPC.ipadStart, async ({ sender, senderFrame }, host: string) => {
    const id = sender.id
    if (senderFrame !== sender.mainFrame || !isWorkspace(sender) || sessions.has(id)) throw new Error('Unavailable window')
    const session: { server?: IpadServer } = {}
    sessions.set(id, session)
    try {
      const asset = (name: string) => fs.readFile(join(__dirname, 'ipad', name), 'utf8')
      const [js, css] = await Promise.all([asset('page.js'), asset('page.css')])
      let sent: InkStroke[] = []
      session.server = await startIpadServer(host, { html, js, css }, ({ strokes, ...status }) => {
        if (sessions.get(id) !== session) return
        if (status.phase === 'closed') sessions.delete(id)
        if (sender.isDestroyed()) return
        // Skip committed points during previews. Even on a long drawing, a
        // newly committed stroke only needs to cross IPC once.
        const update: IpadUpdate = status
        if (strokes !== sent) {
          const previous = new Set(sent.map((line) => line.id))
          update.strokes = strokes.filter((line) => !previous.has(line.id))
          update.order = strokes.map((line) => line.id)
          sent = strokes
        }
        sender.send(IPC.ipadChanged, update)
      }, loopback())
      if (sessions.get(id) !== session) {
        session.server.close()
        throw new Error('Window closed')
      }
      return session.server.status()
    } catch (error) {
      if (sessions.get(id) === session) sessions.delete(id)
      throw error
    }
  })
  ipcMain.handle(IPC.ipadApprove, ({ sender }) => sessions.get(sender.id)?.server?.approve())
  ipcMain.handle(IPC.ipadFinish, ({ sender }) => sessions.get(sender.id)?.server?.finish() ?? true)
  ipcMain.handle(IPC.ipadStop, ({ sender }) => {
    // Notify the dialog with a final snapshot of the committed strokes.
    const session = sessions.get(sender.id)
    if (session?.server) session.server.close()
    else stopIpad(sender.id)
  })
}
