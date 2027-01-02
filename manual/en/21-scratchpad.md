# Scratchpad

The scratchpad is the drafts: tabs of the right sidebar for what you use once and throw away: a quick plot, a sum, a structure, a bit of code to try, a sketch, or a problem copied beside your working. It belongs to no note, and stays when you open another folder. Every window shares the same scratchpad: a sum worked out or a structure drawn in one window is there to go on with in another, and changes show in the other windows as you make them.

In the sandbox you can practise arranging and hiding sidebar tabs temporarily. Draft contents are still shared. Save anything important outside the sandbox before clearing a draft.

## Opening it

- Click the right sidebar button at the top right, left of the settings button, press Cmd+Opt+\\, or choose View > Toggle Right Sidebar. By default, drafts follow the thin line. Click **…** at the end of the row to find any that did not fit. You can also drag draft tabs to the left sidebar as described in [Arranging the sidebar tabs](01-getting-started.md#arranging-the-sidebar-tabs).
- Each tab has its own key: Ctrl+Opt+1 plot, 2 calculator, 3 structure, 4 code, 5 Markdown, 6 drawing board (Windows and Linux: Ctrl+Alt+Shift+1–6). Pressing the key of the tab in front hides its sidebar.
- Drag the right sidebar's left edge to make it wider; double-click the edge for the usual width. Each tab keeps its own width.
- Both sidebars make room for the note as the window narrows and regain their widths when it grows. At high zoom the right bar may shrink to its expand and close buttons. The left bar stays available.
- On the right, open the drawing board, Tablet Board, structure, plot or Markdown draft, or a web page. Click the diagonal arrows at the top right to fill the editor and right sidebar. The left sidebar stays as it was. Click Exit full screen to return to the side-by-side layout, or open a file from the left to return to the editor.

## Drafts stay

- A draft is kept as you go in Stemma's own data folder: it is still there after you quit, restart, or even after a crash.
- A tab whose draft holds something has a small dot on its icon.

## Clearing

- The bin right of the draft's name clears the tab in front. It is gray while the draft is empty and red while it holds something.
- It takes two clicks within about a second: the first fills the button red and says "Click again to clear"; without a second click it goes back after a moment, so nothing is lost by accident.
- Only the tab in front is cleared.

## Saving as a document

The save button, left of the bin, saves the draft as a file of its own, in the open folder unless you pick another place. A file saved in the folder opens in a tab:

| Tab | Saved as |
| --- | --- |
| Plot | A note with a `plot` block (`.md`) |
| Calculator | A note with a display formula for each calculation (`.md`) |
| Structure | A Ketcher file (`.ket`), with its lone pairs and arrows |
| Code | A notebook (`.ipynb`), or for a program a `.py`, `.java`, `.cpp` or `.c` file |
| Markdown | A note (`.md`) |
| Drawing board | A drawing (`.excalidraw`) |

The draft stays after it is saved; clear it when you are done.

## Plot

Write the lines of a plot block, one thing to draw on each line, as in a note ([Plotting](10-plotting.md)): the picture follows below them, with its sliders, the points under the pointer, dragging and zooming. "Insert into note" puts it into the note in front as a `plot` block at the cursor, and **Mathematica** on the picture copies it as Wolfram Language.

## Calculator

A scientific calculator: type a calculation and press Enter; it converts units too (`65 mph to m/s`, `350 °F to °C`). A calculation and its result go into the note in front as math from the list, and the variables given values stay with the draft. Use the arrow beside Copy Result to copy 3, 4 or 6 significant figures with units. See [The scientific calculator](07-formulas.md#the-scientific-calculator).

## Structure

It is the Ketcher editor, as for a structure file, with ChemDraw's keys and the [lone pair and arrow tools](18-chemistry.md). "Insert into note" puts the structure into the note in front, as a `smiles` block at the cursor (the structure only, without the electrons drawn over it). In the dark theme this page is dark too; the half-filled circle in its toolbar switches it between light and dark (see [Chemistry](18-chemistry.md#dark-and-light)).

## Code

- **Notebook**: Choose Python, Java (JShell), or an installed C or C++ kernel. Saving the notebook retains the selected standard. The cells share one kernel, used as in [Notebooks](12-notebooks.md); Shift+Enter runs a cell and moves on. When the status says **Off**, running a cell starts the kernel in the open folder so it can read the files there. Clearing the draft restarts the kernel too.
- In a Java program, try `System.out.println(42);`. Saving as a document adds a main method in `StemmaDraft.java`, leaving the draft untouched. If you wrote a public class, the suggested file name matches it.
- Use **Format Code** in Program mode. Python uses Ruff or Black, C and C++ use clang-format and Java uses JDT LS. Undo reverses the whole formatting change. If you edit while formatting, your latest changes are kept.
- **Program**: a piece of Python, Java, C or C++. Run or Cmd/Ctrl+Enter runs it, and what it prints, and asks for, is in the output panel below. It also runs in the open folder.

## Markdown

A note of its own beside the one you are writing, edited as notes are: math, snippets, callouts, tables and links all work, in the editing mode chosen in the settings.

- **Keep a problem in sight**: select it in a note, right-click and choose **Copy to Markdown Draft**. It goes to the end of the draft and the scratchpad opens on it, so the problem stays beside your answer however far down you scroll. Links and pictures in it still lead to the same files.
- **Work things out**: [Work Out Result](07-formulas.md#work-out-result) (Cmd/Ctrl+Shift+E), [symbolic math](09-symbolic.md) and Plot Math act on the draft while it has the focus, with the values given earlier in the draft, so a rough calculation does not clutter the note. Its right-click menu has them too, and [step checking](08-checking.md) marks wrong steps as in a note.
- "Insert into note" puts the selection, or the whole draft if nothing is selected, into the note in front at the cursor.
- Links in the draft are read as if it were a note at the top of the open folder.

## Drawing board

An Excalidraw board, as in a [drawing](22-drawing.md)'s tab, for a sketch that needs no file. "Insert into note" saves it as an `.excalidraw` file in the attachment folder of the note in front and embeds it at the cursor.

For Apple Pencil, choose **View > [Tablet Board](22-drawing.md#draw-with-an-ipad)**. Switch back here to continue your draft. Each tab keeps its own drawing and undo history.
