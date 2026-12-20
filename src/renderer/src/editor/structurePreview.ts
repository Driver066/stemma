import { syntaxTree } from '@codemirror/language'
import { StateField } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import { selectionTouches } from './reading'
import { splitElectrons } from '../../../shared/chemistry/electrons'
import { isSmilesFence, readSmilesBlock } from '../../../shared/chemistry/smiles'
import { baseName } from '../../../shared/paths'
import { filePicture, showPicture, smilesPicture } from '../chemistry/structurePictures'
import { openPathBeside } from '../fileOps'
import { t } from '../i18n'
import { notePath } from './notePath'
import { addResizeHandle, onResizeHandle } from './imageResize'

/**
 * Structures in a note, drawn: a structure file embedded with
 * `![[name.ket]]`, which opens in the structure editor beside the note, and
 * ```smiles blocks, a picture for each line. The 3D view is a click away
 * on each.
 */

function button(label: string, action: () => void): HTMLButtonElement {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'cm-structure-button'
  element.textContent = label
  element.addEventListener('mousedown', (event) => {
    // Not a click into the note, which would show the source.
    event.preventDefault()
    event.stopPropagation()
  })
  element.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    action()
  })
  return element
}

function view3d(source: { smiles: string } | { path: string }, title: string): void {
  void Promise.all([import('../chemistry/viewer3d'), import('../chemistry/indigo')]).then(async ([{ show3d }, { readStructureFile }]) => {
    show3d('smiles' in source ? source : { data: splitElectrons(source.path, await readStructureFile(source.path)).structure }, title)
  })
}

/** A structure file embedded in a note. */
export class StructureEmbedWidget extends WidgetType {
  constructor(
    readonly path: string,
    readonly version: number,
    readonly width: number | null,
    /** Shown after its source, on a line of its own, rather than in its place. */
    readonly below: boolean
  ) {
    super()
  }

  eq(other: StructureEmbedWidget): boolean {
    return other.path === this.path && other.version === this.version && other.width === this.width && other.below === this.below
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span')
    wrap.className = this.below ? 'cm-embed-structure cm-embed-image-below' : 'cm-embed-structure'
    wrap.dataset.path = this.path
    const image = document.createElement('img')
    image.alt = baseName(this.path)
    image.draggable = false
    if (this.width !== null) image.style.width = `${this.width}px`
    const tools = document.createElement('span')
    tools.className = 'cm-structure-tools'
    const from = view.state.facet(notePath)()
    tools.append(
      button(t('structure.edit'), () => openPathBeside(this.path, from)),
      button('3D', () => view3d({ path: this.path }, baseName(this.path)))
    )
    wrap.append(image, tools)
    addResizeHandle(view, wrap, image)
    void showPicture(image, filePicture(this.path, this.version), () => view.requestMeasure())
    return wrap
  }

  // A click on the picture puts the cursor there, so that its source shows.
  ignoreEvent(event: Event): boolean {
    return event.target instanceof HTMLButtonElement || onResizeHandle(event)
  }
}

// ---------------------------------------------------------------------------
// ```smiles blocks
// ---------------------------------------------------------------------------

interface Block {
  from: number
  to: number
  source: string
  closed: boolean
}

function smilesBlocks(state: EditorState): Block[] {
  const blocks: Block[] = []
  const { doc } = state
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== 'FencedCode') return
      const info = node.node.getChild('CodeInfo')
      if (!info || !isSmilesFence(doc.sliceString(info.from, info.to))) return false
      const first = doc.lineAt(node.from)
      // Only blocks of their own, not in a quote or a list.
      if (first.from !== node.from) return false
      const closed = node.node.getChildren('CodeMark').length >= 2
      const last = closed ? doc.lineAt(node.to).number - 1 : doc.lineAt(node.to).number
      const lines: string[] = []
      for (let number = first.number + 1; number <= last; number++) lines.push(doc.line(number).text)
      blocks.push({ from: node.from, to: node.to, source: lines.join('\n'), closed })
      return false
    }
  })
  return blocks
}

class SmilesWidget extends WidgetType {
  constructor(
    readonly block: Block,
    readonly below: boolean
  ) {
    super()
  }

  eq(other: SmilesWidget): boolean {
    // Its place too: a click on it puts the cursor in the block where it is now.
    return other.block.source === this.block.source && other.block.from === this.block.from && other.below === this.below
  }

  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('div')
    // Let the widget take focus on press so CodeMirror won't collapse a
    // native selection of the rendered text back to its source position.
    box.tabIndex = -1
    box.className = this.below ? 'cm-smiles cm-smiles-below' : 'cm-smiles'
    const lines = readSmilesBlock(this.block.source)
    if (lines.length === 0) {
      const hint = document.createElement('div')
      hint.className = 'structure-note'
      hint.textContent = t('structure.smilesHint')
      box.append(hint)
    }
    for (const line of lines) {
      const figure = document.createElement('figure')
      figure.className = 'cm-smiles-figure'
      const image = document.createElement('img')
      image.alt = line.name || line.smiles
      image.draggable = false
      const caption = document.createElement('figcaption')
      caption.textContent = line.name
      if (!line.reaction) {
        const tools = document.createElement('span')
        tools.className = 'cm-structure-tools'
        tools.append(button('3D', () => view3d({ smiles: line.smiles }, line.name || line.smiles)))
        figure.append(tools)
      }
      figure.prepend(image)
      if (line.name) figure.append(caption)
      box.append(figure)
      void showPicture(image, smilesPicture(line.smiles), () => view.requestMeasure()).then(() => {
        // An unreadable line says which it is.
        const failed = figure.querySelector('.structure-note')
        if (failed) failed.textContent = t('structure.smilesInvalid', { smiles: line.smiles })
      })
    }
    // A click on a picture edits the block.
    box.addEventListener('mousedown', (event) => {
      if (view.state.readOnly || this.below || event.target instanceof HTMLButtonElement) return
      event.preventDefault()
      const line = view.state.doc.lineAt(Math.min(this.block.from, view.state.doc.length))
      const next = line.number < view.state.doc.lines ? view.state.doc.line(line.number + 1) : line
      view.dispatch({ selection: { anchor: next.to } })
      view.focus()
    })
    return box
  }

  ignoreEvent(): boolean {
    return true
  }
}

function build(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = []
  for (const block of smilesBlocks(state)) {
    if (selectionTouches(state, block.from, block.to) || !block.closed) {
      decorations.push(Decoration.widget({ widget: new SmilesWidget(block, true), block: true, side: 1 }).range(block.to))
    } else {
      decorations.push(Decoration.replace({ widget: new SmilesWidget(block, false), block: true }).range(block.from, block.to))
    }
  }
  return Decoration.set(decorations, true)
}

const smilesField = StateField.define<DecorationSet>({
  create: build,
  update(value, transaction) {
    return transaction.docChanged || transaction.selection || syntaxTree(transaction.startState) !== syntaxTree(transaction.state)
      ? build(transaction.state)
      : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

/** Pictures for the ```smiles blocks of a note. */
export const smilesPreview: Extension = smilesField
