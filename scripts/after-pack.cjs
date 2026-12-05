// Runs after electron-builder lays out the app and before it signs it.
// On macOS:
// - The icns that electron-builder makes from the Icon Composer bundle only
//   goes up to 256 px, so the full-size icns that macOS 15 and earlier use
//   is put in its place.
// - node-pty starts shells through its spawn-helper, which its package ships
//   without the permission to run. Without it the terminal fails with
//   "posix_spawnp failed", and an installed, signed app cannot be changed
//   afterwards, so the permission is given here, before signing.
const { chmod, copyFile, readdir, stat } = require('node:fs/promises')
const path = require('node:path')

async function allowSpawnHelpers(resources) {
  const pty = path.join(resources, 'app.asar.unpacked', 'node_modules', 'node-pty')
  const folders = [path.join(pty, 'build', 'Release')]
  const prebuilds = await readdir(path.join(pty, 'prebuilds')).catch(() => [])
  for (const name of prebuilds) if (name.startsWith('darwin-')) folders.push(path.join(pty, 'prebuilds', name))
  let found = 0
  for (const folder of folders) {
    const helper = path.join(folder, 'spawn-helper')
    const info = await stat(helper).catch(() => null)
    if (!info) continue
    await chmod(helper, info.mode | 0o755)
    found++
  }
  if (found === 0) throw new Error(`No node-pty spawn-helper under ${pty}: the terminal would not start.`)
}

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)
  const root = context.packager.projectDir
  const resources = path.join(app, 'Contents', 'Resources')
  await copyFile(path.join(root, 'build', 'icon.icns'), path.join(resources, 'icon.icns'))
  await allowSpawnHelpers(resources)
}
