// Ketcher's engine with its WebAssembly in a file of its own, a part of the
// package that its types do not name.
declare module 'ketcher-standalone/dist/binaryWasm' {
  export * from 'ketcher-standalone'
}

// OpenChemLib's data for working out 3D shapes; see electron.vite.config.ts.
declare module 'openchemlib-resources' {
  const resources: Record<string, string>
  export default resources
}

// Indigo's worker on its own; see electron.vite.config.ts.
declare module 'indigo-worker?worker' {
  const IndigoWorker: new () => Worker
  export default IndigoWorker
}
