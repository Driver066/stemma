The right sidebar has drafts for a quick plot, a calculation, a structure, code, Markdown and a drawing. Drafts belong to no folder, so what you write there stays after this sandbox is deleted.

> [!example] Opening it and switching tabs
> 1. Click the button at the top right, left of the settings button, or press Cmd+Opt+\\ (Ctrl+Alt+\\ on Windows and Linux). Choose a draft after the thin line or click **…** for the tabs that do not fit.
> 2. The icons at its top switch tabs. Each tab has its own key: Ctrl+Opt+1–6 (Windows and Linux: Ctrl+Alt+Shift+1–6). Pressing the key of the tab in front hides the right sidebar.
> 3. Drag its left edge to widen it, and double-click the edge for the usual width. Each tab keeps its own width.

> [!example] Plot draft
> 1. Open Plot Draft. On the input line at the top, type `y = a\sin x` and press Enter. Type `a = 1` on the next line. The curve and a slider for a appear below.
> 2. Move the pointer onto the curve, drag the slider, or press **Mathematica** on the picture to copy it for Mathematica.
> 3. Open [[Scratchpad playground]], put the cursor on an empty line and press Insert into note: the plot goes into the note as a `plot` block.

> [!example] Code draft
> 1. Open the Code Draft tab, type `x = 6 * 7` in the notebook and press Shift+Enter; then type `x` in the next cell and press Shift+Enter to see `42`.
> Change `6` to `7` in the first cell and click the double triangle (**Run all**). The second cell should now show `49`.
> For Java, choose Program and then Java. Run `System.out.println(42);` and save a copy to see the generated main method.
> In Program mode try `x=6*7` in Python or `int x=6*7;` in C++. Click **Format Code**, then undo once. The draft need not be saved to a file.
>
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
> 1. While a draft holds something, its tab icon has a small dot and the bin right of its name is red.
> 2. Press the save button, left of the bin, to save the draft as a file: code as `.ipynb`, or `.py`, `.cpp` or `.c`; a structure as `.ket`. A file saved in this folder opens in a tab.
> 3. Click the bin once: it fills red and says "Click again to clear". Only a second click within about a second clears the draft; otherwise the button goes back after a moment and the draft stays.

> [!example] Try notification counts
> 1. In an empty Calculator draft, type `42`, press Return and double-click the bin. Repeat while “Draft cleared” is still on screen. The card shows ×2 and its timer restarts.
> 2. Wait for the card to disappear and repeat once. The new card starts at one, with no count shown.
> 3. Click the bell in the status bar. If no other message came between them, the three clears appear together as ×3. Check the time of the last one, then click × on that row to remove it.

> [!example] Arranging the sidebar tabs
> 1. The left sidebar holds only the three tabs for finding your way: Files, Outline and Links. Formulas, Constants, Chemistry, Functions and the drafts are in the right sidebar, with a thin line between kinds.
> 2. Drag the right sidebar's Calculator tab in front of Formulas: a blue line shows where it goes.
> 3. Drag the Constants tab onto the left sidebar's row of icons: it moves to the left. Right-click it and choose Move to Right Sidebar to bring it back.
> 4. Right-click the Functions tab and choose Hide This Tab; then press Ctrl+Cmd+7 (Windows and Linux: Ctrl+Shift+7): it comes back, in front.
> 5. Open Settings > Appearance > Sidebar tabs: choose the side of each tab and whether it shows; Restore my layout returns to your personal arrangement. Restore Default Layout uses the factory order.
> 6. Narrow the right sidebar until **…** appears. Open the list and drag Drawing Board in front of Formulas. You can do this on either side. Choosing a tab leaves the order alone. Tabs you hide stay out of the list.
