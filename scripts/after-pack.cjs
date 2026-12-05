// Runs after electron-builder lays out the app and before it signs it.
// On macOS, the icns that electron-builder makes from the Icon Composer
// bundle only goes up to 256 px, so the full-size icns that macOS 15 and
// earlier use is put in its place.
const { copyFile } = require('node:fs/promises')
const path = require('node:path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)
  const root = context.packager.projectDir
  await copyFile(path.join(root, 'build', 'icon.icns'), path.join(app, 'Contents', 'Resources', 'icon.icns'))
}
