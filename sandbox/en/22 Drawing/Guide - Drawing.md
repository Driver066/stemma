The drawing board is Excalidraw, built in: a hand-drawn style whiteboard, handy for free-body diagrams, circuit sketches and diagrams of an idea. A drawing is kept as an `.excalidraw` file and shows as a picture in a note that embeds it with `![[name.excalidraw]]`; `.excalidraw.md` drawings made by Obsidian's Excalidraw plugin open and change here too.

> [!example] Opening a drawing and changing it
> 1. Click [[Free body.excalidraw]] in the file tree: it opens as a drawing board in a tab.
> 2. Read the shortcut in the corner of a tool. Press A for an arrow, press A again to change its type and drag across an empty spot. Press V or 1 to select. Hover over a tool to see its number key too.
> 3. No need to save: each change is saved to the file a moment later. Cmd/Ctrl+Z undoes, holding Space and dragging moves the board, Cmd/Ctrl and the scroll wheel zoom.
> 4. Right-click in the file tree, choose New Drawing, type a name and press Enter: a new `.excalidraw` drawing is made and opened.

> [!example] Embedding it in a note
> 1. Open [[Drawing practice]]: its `![[Free body.excalidraw]]` shows as a picture.
> 2. Point at the picture and click Edit at its top right: the drawing opens beside the note. Change something, go back to the note, and the picture has changed too.
> 3. On an empty line of the note choose Markdown > Code, Tables, Dividers and Drawings > New Drawing…: a new, empty drawing is made in the attachment folder, embedded at the cursor and opened beside the note.
> 4. With “Drag files to open tabs and splits” turned off in Settings > General > Files and links, drag a drawing from the file tree into the note to embed it. `![[Free body.excalidraw|300]]` keeps the picture 300 pixels wide.

> [!example] Working with Obsidian
> 1. Open [[Lever (Obsidian).excalidraw.md]]: it is in the format of Obsidian's Excalidraw plugin, and Stemma opens it as a drawing, not as a note.
> 2. Change something and look at the file: it is still in the plugin's format (the properties at the top, the words under `## Text Elements` and the compressed drawing are kept), so Obsidian opens it as before.
> 3. A note can embed it as `![[Lever (Obsidian).excalidraw]]`, without `.md`, as in Obsidian. Pictures put on an Obsidian drawing are kept as files of the vault, as the plugin keeps them.

> [!example] Formulas on a board
> 1. Open [[Falling body (Obsidian).excalidraw.md]]: the two formulas on the right are LaTeX as Obsidian's Excalidraw plugin keeps it (the `$$…$$` under `## Embedded Files` in the file), set as pictures.
> 2. Click the Σ button on the toolbar, write `F = ma`, watch the preview below, and press Cmd/Ctrl+Enter (or click Add): the formula goes in the middle of the board, to move and scale.
> 3. Select a formula and click Σ: the box holds its LaTeX. Change it and click Change: the formula is replaced in place. If the preview shows an error, fix it or press Esc to cancel. To fix a stretched formula on an older board, leave the text unchanged and click Restore proportions.
> 4. A formula added to an Obsidian drawing is kept as the plugin keeps formulas, `$$…$$`, so it is a formula in Obsidian too; on an `.excalidraw` board it is kept as a picture with its LaTeX in the element, to change later. Formulas show where a note embeds the board, and in its PDF.

> [!example] Dark look, link previews and PDF
> 1. Switch to the dark theme in the settings: the board and the pictures in notes turn to their dark colors, as Excalidraw's own dark look does.
> 2. Open [[Free body.excalidraw]] and click the sun button on the toolbar: only this board goes back to light, on white paper, while the app stays dark; click it again (the moon) to make it dark. To have every board open light in the dark theme, turn on Settings > Appearance > Light drawing boards in the dark look.
> 3. In [[Drawing practice]], hold Cmd/Ctrl and point at the `[[Free body.excalidraw]]` link on its "Link preview" line: the preview shows the whole picture.
> 4. Export [[Drawing practice]] to PDF (File > Export to PDF): the pictures are in the PDF, in their light colors for paper.

> [!example] A drawing in the scratchpad
> 1. Open the right sidebar (Cmd+Opt+\\) and its Drawing Board tab (Ctrl+Opt+6; Windows and Linux: Ctrl+Alt+Shift+6), and sketch away.
> 2. Open [[Drawing practice]], put the cursor on an empty line and press Insert into note in the scratchpad: the sketch is saved as an `.excalidraw` file in the attachment folder and embedded at the cursor.
> 3. Not inserting loses nothing: the scratchpad's drawing stays after a restart, until the bin is clicked twice.
