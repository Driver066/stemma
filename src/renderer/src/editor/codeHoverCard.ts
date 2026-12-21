import type { EditorView } from '@codemirror/view'
import { t } from '../i18n'
import { keepDisclosure } from './hoverLayout'
import { clangSignature, pythonSignature } from './hoverSignature'
import { highlightCpp, highlightJava, highlightPython } from './staticHighlight'

interface Summary {
  signature: string
  language: 'python' | 'cpp' | 'java'
  provider?: string
  doc?: Element | null
  keepOriginal: boolean
}

/** Recognize the structures emitted by pyright and clangd, never arbitrary prose. */
function summaryOf(body: HTMLElement): Summary | null {
  const first = body.firstElementChild
  const java = first?.querySelector(':scope > code.language-java')
  if (first?.matches('pre') && java) {
    const signature = java.textContent.trim()
    first.remove()
    return { language: 'java', signature, doc: body.firstElementChild, keepOriginal: false }
  }
  const python = first?.querySelector(':scope > code.language-python')
  if (first?.matches('pre') && python) {
    const code = python.textContent.trim()
    const signature = pythonSignature(code)
    if (!signature) return null
    first.remove()
    if (body.firstElementChild?.matches('hr')) body.firstElementChild.remove()
    const keepOriginal = !code.endsWith(' ' + signature)
    const doc = body.firstElementChild
    if (keepOriginal) body.prepend(first)
    return { language: 'python', signature, doc, keepOriginal }
  }

  const heading = first?.matches('h3') && /^(function|method|variable|parameter|field) (\w+)$/.exec(first.textContent.trim())
  const rule = body.querySelector(':scope > hr')
  const metadata = rule?.nextElementSibling
  const declaration = body.lastElementChild?.querySelector(':scope > code:is(.language-cpp, .language-c)')
  if (!heading || !declaration || !metadata?.matches('p') || !/^(Type: |→ )/.test(metadata.textContent)) return null
  const type = metadata.querySelector('code')?.textContent ?? ''
  const signature = clangSignature(heading[1], heading[2], type, declaration.textContent.trim())
  if (!signature) return null
  const source = first.nextElementSibling
  const provider = source?.matches('p') && source.textContent.startsWith('provided by ') ? source.querySelector('code')?.textContent : undefined
  first.remove()
  if (provider) source?.remove()
  rule?.remove()
  // clangd reports a static value even at uses of a mutable variable after assignments.
  const valueLabel = /(?:^|\n)constexpr\s/.test(declaration.textContent)
    ? t('code.constantValue')
    : heading[1] === 'variable' && / = /.test(declaration.textContent)
      ? t('code.initialValue')
      : t('code.staticValue')
  for (const node of metadata.childNodes) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.includes('Value = ')) {
      node.textContent = node.textContent.replace('Value = ', valueLabel + ' ')
    }
  }
  const next = metadata.nextElementSibling
  const doc = metadata.textContent.includes('Parameters:') && next?.matches('ul') ? next.nextElementSibling : next
  return { language: 'cpp', signature, provider, doc, keepOriginal: true }
}

/** The compact card reuses the server's rendered Markdown, including the fallback and details. */
export function renderCodeHover(view: EditorView, dom: HTMLElement, html: string): void {
  const body = document.createElement('div')
  body.innerHTML = html
  const info = summaryOf(body)
  if (!info) {
    dom.append(body)
    return
  }

  const signature = document.createElement('pre')
  signature.className = 'cm-hover-signature'
  signature.innerHTML = (info.language === 'python' ? highlightPython : info.language === 'java' ? highlightJava : highlightCpp)(info.signature)
  dom.append(signature)
  if (info.doc?.matches('p')) {
    const summary = document.createElement('div')
    summary.className = 'cm-hover-summary'
    summary.append(info.doc)
    dom.append(summary)
    if (info.doc.textContent.length > 190 || info.doc.querySelectorAll('br').length > 2) {
      body.prepend(info.doc.cloneNode(true))
      summary.classList.add('cm-hover-truncated')
    }
  }
  if (info.provider) {
    const source = document.createElement('span')
    source.className = 'cm-hover-provider'
    source.textContent = t('code.providedBy', { header: info.provider })
    dom.append(source)
  }
  if (info.keepOriginal || body.childElementCount) {
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'cm-hover-toggle'
    body.className = 'cm-hover-details'
    function expand(open: boolean): void {
      toggle.textContent = t(open ? 'code.collapse' : 'code.details')
      toggle.setAttribute('aria-expanded', String(open))
      body.hidden = !open
      dom.classList.toggle('cm-hover-expanded', open)
    }
    expand(false)
    toggle.addEventListener('click', () => {
      keepDisclosure(view, toggle)
      expand(!!body.hidden)
    })
    dom.append(toggle, body)
  }
}
