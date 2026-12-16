/** Only shorten familiar language-server output. Keep the full declaration available. */
export function pythonSignature(code: string): string | null {
  const match = /^\((function|method|variable|parameter|constant|property)\) ([\s\S]+)$/.exec(code)
  if (!match) return null
  const signature = match[2]
  // Move repetitive Any or Unknown annotations to Details when there is no concrete type.
  const untyped = /^(def \w+)\(\s*(\w+: (?:Unknown|Any)(?:,\s*\w+: (?:Unknown|Any))*)\s*\) -> (?:Unknown|Any)$/.exec(signature)
  if (untyped) return untyped[1] + '(' + untyped[2].replace(/: (?:Unknown|Any)/g, '').replace(/,\s*/g, ', ') + ')'
  // Pyright puts even two short typed parameters on separate lines. Reflow
  // only argument lists, leaving overloads, literals and long signatures intact.
  if (/^def \w+\(\n/.test(signature) && !/['"#]/.test(signature)) {
    const line = signature.replace(/\(\n +/, '(').replace(/,\n +/g, ', ').replace(/\n\)/, ')')
    if (line.length <= 52 && !line.includes('\n')) return line
  }
  return signature
}

/** clangd gives the inferred type separately, even when the declaration uses auto. */
export function clangSignature(kind: string, name: string, type: string, declaration: string): string | null {
  if (!/^\w+$/.test(name) || !type || !declaration) return null
  if (kind === 'variable' || kind === 'parameter' || kind === 'field') {
    // Pointers to functions and arrays need the name inside the declarator.
    if (/[()[\]]/.test(type)) return null
    return type + ' ' + name
  }
  if (kind !== 'function' && kind !== 'method') return null
  const signature = declaration.replace(/^(\/\/[^\n]*\n)+/, '').replace(/^extern /, '')
  if (!signature.includes(name + '(') || signature.includes('\n')) return null
  return signature.replace(/ noexcept\(true\)$/, '')
}
