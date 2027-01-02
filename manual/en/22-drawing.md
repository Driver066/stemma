# Drawing

Stemma has Excalidraw built in: a whiteboard with a hand-drawn look, for free-body diagrams, circuit sketches, diagrams of an idea and anything else that is quicker to draw than to type. It works offline, its fonts included, and in Chinese as well as English.

## Drawing files

- A drawing is a file of its own, `name.excalidraw`, in Excalidraw's own format, so excalidraw.com and other apps open it too.
- To make one, right-click in the file tree and choose **New Drawing**, then type a name; or, in a note, choose Markdown > Code, Tables, Dividers and Drawings > **New Drawing…**, which makes it in the attachment folder, embeds it at the cursor and opens it beside the note.
- Clicking a drawing in the file tree opens it as a board in a tab. Each change is saved to the file a moment later; there is nothing to save by hand.
- If the file changes elsewhere, say in Obsidian or another window, the tab shows the new version as long as it has no change of its own still to save.

## Drawing on the board

- Each drawing tool shows its shortcut in the corner. Hover for the alternative number key. For example, A or 5 selects the arrow. Drag for a straight arrow, click to add points, or press A again to change the arrow type. Press V or 1 to select, or double-click an empty spot to write. Tools wrap onto another row in narrow splits and the scratchpad.
- On a drawing board in the right sidebar, click the diagonal arrows at the top right to draw across the editor. The file tree on the left remains available. Click Exit full screen to keep drawing beside your note, with the drawing and its undo history intact.
- The other shortcuts are R for a rectangle, D for a diamond, O for an ellipse, L for a line, P for the pen, T for text, 9 for a picture and E for the eraser.
- Hold Space and drag, or drag with the middle button, to move the board; Cmd/Ctrl and the scroll wheel zoom. Cmd/Ctrl+Z undoes, Cmd/Ctrl+Shift+Z redoes.
- Pictures can be pasted or dropped onto the board. The ☰ menu exports the drawing as a PNG or SVG picture and changes the board's background. The book icon is Excalidraw's library of ready-made shapes.
- An element can carry a link. A link to a note, written as Obsidian writes it, `[[Newton's laws]]`, opens the note in Stemma.

## Draw with an iPad

You can draw with Apple Pencil in Safari while Stemma on your Mac or Windows PC shows the strokes. The computer serves the board over the local network. You need no internet connection or extra app. Use a trusted network because the connection uses unencrypted HTTP.

1. Choose **View > Tablet Board** or open the **Tablet Board** tab in the right sidebar. Each session starts with a separate blank sheet. Your open drawing, [drawing draft](21-scratchpad.md#drawing-board) and notes stay on the computer.
2. If several addresses are listed, choose the one on the iPad's network. Click **Show QR code**. Scan it with the iPad camera, open the link in Safari and check that the request on the computer is from your iPad. Click **Allow connection**. The code expires after two minutes. Only one iPad can join a session.
3. Draw with Apple Pencil. Keep writing while the computer receives your strokes. Fingers leave no ink. Pinch or spread two fingers to zoom from 50% to 800%. Drag with two fingers to pan a magnified page. You can also tap minus or plus to zoom, or the percentage to fit the page. You can erase strokes, undo and redo on the iPad.
4. Place the cursor in the Markdown note where you want the drawing. Wait for all strokes to reach the computer before clicking **End connection**. Choose **Insert into note** to embed an editable `.excalidraw` attachment at the cursor in the active Markdown note, or **Save as…** to keep a separate drawing.

**Add or clear a page.** Tap the page with a plus sign to append a blank sheet. Use the arrows beside the page count to turn pages. Each new page fits the screen. Turning back restores the previous zoom and position. Each session can hold up to 32 pages, sharing a limit of 2,000 strokes and 250,000 samples. The trash button clears just the current page. Tap **Undo** to bring it back. Each page keeps its own last 50 changes. Saving or inserting makes one editable drawing with all nonempty pages arranged vertically in order.

**Inspect the drawing on your computer.** The zoom controls and **End connection** sit above the paper and wrap onto separate rows in a narrow sidebar. The preview follows your iPad. Use the computer's page arrows to look at another sheet and click **Follow iPad** to return to the current one. Drag to pan and scroll or pinch to zoom around the pointer. Click the percentage or double-click the paper to fit the sheet. Click the diagonal arrows at the top of the right sidebar for full screen. This changes only your desktop view. Switching tabs or hiding the sidebar keeps the session running.

**Adjust the pen and paper on iPad.** Select a color and line width. Tap **Dash** for dashed strokes and tap again for solid lines. Tap the number beside **Stabilize** to set the strength from 0 to 100. The blue line previews the result over the gray unfiltered sample. The default is 65. Set it to 55 to match the previous maximum. Try 90 to 100 for steadier slow strokes. At higher settings, the ink may trail the tip slightly on turns. Slide to 0 or tap **Stabilize** to turn it off. Tap **Stabilize** again to restore your last nonzero setting. Only new strokes are affected. Under **Paper**, choose plain, lined, grid or dotted paper. Only the iPad shows the guides. Saved drawings contain just the ink.

**Draw a diagram.** Tap **Shapes** beside the eraser and choose **Line**, **Arrow**, **Rectangle** or **Ellipse**. Drag from the start to the end of a line or arrow, or between opposite corners of the box around a rectangle or ellipse. Lift to finish. Each shape is one stroke, so you can erase or undo it in one step. Arrows always use solid lines. Other shapes follow **Dash**. Tap **Pen** to write again.

**Straighten a line as you write.** Enable **Hold to straighten** under **Shapes**. This is off by default. With the pen, draw a long, nearly straight line. Keep the tip down at the end for about 0.45 seconds. When the line straightens, drag to adjust its angle and length before lifting. Short marks and curved strokes stay freehand.

**Switch tools quickly.** Safari does not expose Apple Pencil barrel double-taps to webpages. Lift the Pencil and tap the sheet with two fingers together to switch. This gesture is on by default. To turn it off, open **Paper** and disable **Two-finger tap for eraser**. You can also enable **Switch back after erasing** to return to your previous pen or shape. On a keyboard, press E to toggle or P to return to the pen.

**If the page won't open**, check that the devices can reach each other. A guest or campus Wi-Fi network may keep them apart. Check whether the computer's firewall allows incoming connections to Stemma on your private network.

**If the connection drops**, keep the Safari tab open. Return to the same network and bring that tab back to the front. Stemma retries automatically. After 15 minutes without a signal from the iPad, the session ends and you can still save the strokes on the computer. Check that the last stroke appears on the computer before ending the session.

If the board is full, the connection has ended or you cannot reconnect, tap **Save PNG** on the iPad to keep a picture of the current page, including any strokes the computer missed. Save each page separately. A PNG copy cannot be edited stroke by stroke.

## In notes

- `![[name.excalidraw]]` (or `![](name.excalidraw)`) shows the drawing as a picture where it is written, as a picture file would. `![[name.excalidraw|400]]` keeps it 400 pixels wide.
- Point at the picture and click **Edit** to open the drawing beside the note. If the drawing is larger than its pane, the board zooms out on opening so you can see the whole drawing. This leaves the shapes at their original size. The picture in the note changes as soon as the drawing is saved.
- To embed a drawing by dragging it from the file tree into a note, turn off **Drag files to open tabs and splits** under Settings > General > Files and links.
- Holding Cmd/Ctrl over a link to a drawing [previews](05-links.md) the whole picture.
- In the dark theme the board and the pictures in notes take Excalidraw’s dark colors. When you [export a PDF](15-pdf.md), drawings use dark colors on dark paper and light colors on white or light paper.
- The sun and moon button on the toolbar switches that board alone to light (white paper) or dark, so that you need not turn the whole app light for a white board. The scratchpad's board has it too. The switch holds for that tab and goes back to the default when the theme changes. To have every board open light in the dark theme, turn on Settings > Appearance > Light drawing boards in the dark look.

## Obsidian's drawings

Drawings made with Obsidian's Excalidraw plugin are notes named `name.excalidraw.md`, with the drawing's words written out under "Text Elements" and the drawing itself kept, usually compressed, below them.

- Stemma opens them as drawings, not as notes, and saves them in the same format: the properties at the top, any note written above the drawing, the links of its elements and the compression are kept, so Obsidian opens them as before.
- A note embeds one as Obsidian does, without `.md`: `![[name.excalidraw]]`.
- The plugin keeps the pictures on a board as files of the vault, listed under "Embedded Files". Stemma shows them, and a picture you put on such a drawing is saved in the [attachment folder](05-links.md) and listed there too. Entries for other notes are kept but show as empty places; LaTeX formulas (`$$…$$`) show as the next section tells.

## Formulas on a board

- The Σ button on the toolbar opens a box for a formula: write LaTeX (as between `$$` and `$$`; [your own commands](03-math.md#your-own-commands) work too), see it typeset below as you type, and press Cmd/Ctrl+Enter or click Add to put it in the middle of the board. A formula is a picture, to move, scale and turn.
- Select a formula and click Σ: the box holds its LaTeX. Edit it and click **Change** to replace it in place. The preview uses the same MathJax picture as the board. If an error appears below the input, correct it or press Esc to cancel. The original formula stays in place until you submit a valid one.
- If an old formula looks stretched, select it, click Σ, leave the text unchanged and click **Restore proportions**. This adjusts the width while keeping the height. The option appears only for uncropped formulas whose proportions are off.
- Formulas are set as vector pictures by MathJax, as Obsidian's Excalidraw plugin sets them. The formulas of an Obsidian drawing (`$$…$$` under Embedded Files) show, and a formula you add to an Obsidian drawing is kept the same way, so it is still a formula to change in Obsidian. On an `.excalidraw` board a formula is kept as a picture with its LaTeX in the element.
- Boards embedded in notes, link previews and PDFs have the formulas. On a dark board, formulas turn light with it.

## In the scratchpad

The scratchpad's **Drawing Board** tab (Ctrl+Opt+6; Windows and Linux: Ctrl+Alt+Shift+6) is a board for sketches that need no file; see [Scratchpad](21-scratchpad.md#drawing-board).
