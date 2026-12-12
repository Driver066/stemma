The scratchpad on the right of the window holds drafts you use once and throw away: a plot, the calculator, a structure, code, Markdown, a drawing. Drafts belong to no folder, so what you write there stays after this sandbox is deleted.

> [!example] Opening it and switching tabs
> 1. Click the button at the top right, left of the settings button, or press Cmd+Opt+\\ (Windows and Linux: Ctrl+Alt+\\): the scratchpad comes out on the right.
> 2. The icons at its top switch tabs. Each tab has its own key: Ctrl+Opt+1–6 (Windows and Linux: Ctrl+Alt+Shift+1–6). Pressing the key of the tab in front hides the scratchpad.
> 3. Drag its left edge to widen it, and double-click the edge for the usual width.

> [!example] Plot draft
> 1. Open the Plot Draft tab and type `y = a\sin x`, then on the next line `a = 1`: the picture and a slider for a show below the lines.
> 2. Move the pointer onto the curve, drag the slider, or press **Mathematica** on the picture to copy it for Mathematica.
> 3. Open [[Scratchpad playground]], put the cursor on an empty line and press Insert into note: the plot goes into the note as a `plot` block.

> [!example] Code draft
> 1. Open the Code Draft tab, type `x = 6 * 7` in the notebook and press Shift+Enter; then type `x` in the next cell and press Shift+Enter to see `42`.
> 2. Click Program at the top, choose C++, write an `int main()` that prints something, and press Run or Cmd/Ctrl+Enter: what it prints is in the output panel below.
> 3. Quit Stemma and open it again: the draft is still there.

> [!example] Structure draft
> 1. Open the Structure Draft tab and draw a benzene ring, or any structure.
> 2. Open [[Scratchpad playground]], put the cursor on an empty line and press Insert into note in the scratchpad: the structure goes into the note as a `smiles` block, drawn below it.

> [!example] Markdown draft: the problem beside you, rough work beside the note
> 1. Open [[Scratchpad playground]], select the paragraph that starts with "Problem", right-click and choose Copy to Markdown Draft: the scratchpad opens with the problem at the end of the Markdown draft.
> 2. On a new line of the draft type `$v = \sqrt{2gh} =$`, put the cursor before the last `$` and press Cmd/Ctrl+Shift+E: v is worked out from the g and h of the problem, in the draft, and the note is left as it was.
> 3. Select the line worked out in the draft and press Insert selection into note: it goes into the note at its cursor.

> [!example] Saving and clearing
> 1. While a draft holds something, its tab icon has a small dot and the bin at the top is red.
> 2. Press the save button, left of the bin, to save the draft as a file: code as `.ipynb`, or `.py`, `.cpp` or `.c`; a structure as `.ket`. A file saved in this folder opens in a tab.
> 3. Click the bin once: it fills red and says "Click again to clear". Only a second click within about a second clears the draft; otherwise the button goes back after a moment and the draft stays.
