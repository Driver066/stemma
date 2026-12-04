/** Turns an error from the main process into a short message for the user. */
export function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  // Electron prefixes errors thrown in IPC handlers with the channel name.
  return message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '')
}

export function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}
