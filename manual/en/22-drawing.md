# Drawing

Stemma has Excalidraw built in: a whiteboard with a hand-drawn look, for free-body diagrams, circuit sketches, diagrams of an idea and anything else that is quicker to draw than to type. It works offline, its fonts included, and in Chinese as well as English.

## Drawing files

- A drawing is a file of its own, `name.excalidraw`, in Excalidraw's own format, so excalidraw.com and other apps open it too.
- To make one, right-click in the file tree and choose **New Drawing**, then type a name; or, in a note, choose Markdown > Code, Tables, Dividers and Drawings > **New Drawing…**, which makes it in the attachment folder, embeds it at the cursor and opens it beside the note.
- Clicking a drawing in the file tree opens it as a board in a tab. Each change is saved to the file a moment later; there is nothing to save by hand.
- If the file changes elsewhere, say in Obsidian or another window, the tab shows the new version as long as it has no change of its own still to save.

## Drawing on the board

- The toolbar at the top has the tools, each with a key: V or 1 select, R rectangle, D diamond, O ellipse, A arrow, L line, P pen, T text, 9 picture, E eraser. Double-click the board to write text where you click.
- Hold Space and drag, or drag with the middle button, to move the board; Cmd/Ctrl and the scroll wheel zoom. Cmd/Ctrl+Z undoes, Cmd/Ctrl+Shift+Z redoes.
- Pictures can be pasted or dropped onto the board. The menu at the top left exports the drawing as a PNG or SVG picture and changes the board's background. The book at the top right is Excalidraw's library of ready-made shapes.
- An element can carry a link. A link to a note, written as Obsidian writes it, `[[Newton's laws]]`, opens the note in Stemma.

## In notes

- `![[name.excalidraw]]` (or `![](name.excalidraw)`) shows the drawing as a picture where it is written, as a picture file would. `![[name.excalidraw|400]]` keeps it 400 pixels wide.
- Point at the picture and click **Edit** to open the drawing beside the note. The picture in the note changes as soon as the drawing is saved.
- To embed a drawing by dragging it from the file tree into a note, turn off **Drag files to open tabs and splits** under Settings > General > Files and links.
- Holding Cmd/Ctrl over a link to a drawing [previews](05-links.md) the whole picture.
- In the dark theme the board and the pictures in notes take Excalidraw's dark colors. A [PDF](15-pdf.md) of the note has the pictures in their light colors, for paper.
- The sun and moon button at the top right of a board switches that board alone to light (white paper) or dark, so that you need not turn the whole app light for a white board. The scratchpad's board has it too. The switch holds for that tab and goes back to the default when the theme changes. To have every board open light in the dark theme, turn on Settings > Appearance > Light drawing boards in the dark look.

## Obsidian's drawings

Drawings made with Obsidian's Excalidraw plugin are notes named `name.excalidraw.md`, with the drawing's words written out under "Text Elements" and the drawing itself kept, usually compressed, below them.

- Stemma opens them as drawings, not as notes, and saves them in the same format: the properties at the top, any note written above the drawing, the links of its elements and the compression are kept, so Obsidian opens them as before.
- A note embeds one as Obsidian does, without `.md`: `![[name.excalidraw]]`.
- The plugin keeps the pictures on a board as files of the vault, listed under "Embedded Files". Stemma shows them, and a picture you put on such a drawing is saved in the [attachment folder](05-links.md) and listed there too. Entries for other notes are kept but show as empty places; LaTeX formulas (`$$…$$`) show as the next section tells.

## Formulas on a board

- The Σ button at the top right of the board opens a box for a formula: write LaTeX (as between `$$` and `$$`; [your own commands](03-math.md#your-own-commands) work too), see it typeset below as you type, and press Cmd/Ctrl+Enter or click Add to put it in the middle of the board. A formula is a picture, to move, scale and turn.
- Select a formula and click Σ: the box holds its LaTeX. Change it and click Change: the formula is replaced where it is, at the same scale.
- Formulas are set as vector pictures by MathJax, as Obsidian's Excalidraw plugin sets them. The formulas of an Obsidian drawing (`$$…$$` under Embedded Files) show, and a formula you add to an Obsidian drawing is kept the same way, so it is still a formula to change in Obsidian. On an `.excalidraw` board a formula is kept as a picture with its LaTeX in the element.
- Boards embedded in notes, link previews and PDFs have the formulas. On a dark board, formulas turn light with it.

## In the scratchpad

The scratchpad's **Drawing Board** tab (Ctrl+Opt+6; Windows and Linux: Ctrl+Alt+Shift+6) is a board for sketches that need no file; see [Scratchpad](21-scratchpad.md#drawing-board).
