/** Only shorten familiar language-server output. Keep the full declaration available. */
export function pythonSignature(code: string): string | null {
  const match = /^\((function|method|variable|parameter|constant|property)\) ([\s\S]+)$/.exec(code)
  if (!match) return null
  const signature = match[2]
  // Move repetitive Any or Unknown annotations to Details when there is no concrete type.
  const untyped = /^(def \w+)\(\s*(\w+: (?:Unknown|Any)(?:,\s*\w+: (?:Unknown|Any))*)\s*\) -> (?:Unknown|Any)$/.exec(signature)
  return untyped ? untyped[1] + '(' + untyped[2].replace(/: (?:Unknown|Any)/g, '').replace(/,\s*/g, ', ') + ')' : signature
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
