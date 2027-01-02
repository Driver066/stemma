Draw in an `.excalidraw` file and embed it in a note. The built-in Excalidraw editor saves changes automatically and updates the picture in the note.

## Edit a free-body diagram and embed it here

> [!exercise] Open a board %%opened Free body.excalidraw%%
> Open [[Free body.excalidraw]] from the file tree to see the drawing tools.

> [!exercise] Draw an ellipse %%file Free body.excalidraw re /"type": ?"ellipse"/%%
> Press O and drag an ellipse in a clear area. Press V to select again.
>
> > [!tip]- Try this next
> > Press A for an arrow and A again to switch types. Drag with Space to pan, scroll with Cmd/Ctrl to zoom and use Cmd/Ctrl+Z to undo.

> [!exercise] Write text %%file Free body.excalidraw re /"text": ?"[^"]*acceleration/%%
> Press T (text), click the board and write "acceleration a".

> [!exercise] Embed a board %%re /!\[{2}Free body\.excalidraw/%%
> Return here and type `![[Free body.excalidraw]]` on the blank line below. Hover over the image and click Edit at the top right. Change a stroke on the board beside the note and check this picture again.

## Optional · Set the width and create new boards

> [!exercise] Limit the width %%re /!\[{2}Free body\.excalidraw\|300\]{2}/%% %%optional%%
> On the empty line below embed the board again, this time as `![[Free body.excalidraw|300]]`: the picture is at most 300 pixels wide.

> [!exercise] A new board %%file My board.excalidraw%% %%optional%%
> In the file tree, right-click the "E Reading and writing › 22 Drawing" folder > New Drawing, type `My board` and press Enter.

> [!exercise] A new board from the menu %%re /!\[{2}[^\]\n]+\.excalidraw\]{2}/%% %%not-re /Free body/%% %%optional%%
> Put the cursor on the empty line below and choose Markdown > Code, Tables, Dividers and Drawings > New Drawing…: a new, empty board is made in the attachment folder, embedded here and opened beside the note.

## Optional · Obsidian drawings and math

> [!exercise] A board of Obsidian's %%opened Lever (Obsidian).excalidraw.md%% %%optional%%
> Click [[Lever (Obsidian).excalidraw.md]]: this is the format of Obsidian's Excalidraw plugin. Stemma opens it as a board, not a note, and keeps the plugin's format when it saves.
>
> > [!tip]- Try this next
> > Try embedding it with `![[Lever (Obsidian).excalidraw]]`, omitting `.md`. Stemma keeps the plugin’s properties, text and compressed drawing data.

> [!exercise] Drop the ball from rest %%file Falling body (Obsidian).excalidraw.md re /\$\$\s*y\s*=\s*y_0\s*-\s*\\t?frac\{1\}\{2\}\s*g\s*t\^2\s*\$\$/%% %%optional%%
> Open [[Drawing practice]] and click Edit on the falling ball diagram. Select the first formula, click Σ and remove `+ v_0 t`. Check the preview of `y = y_0 - \tfrac{1}{2} g t^2`. Press Cmd/Ctrl+Enter, then check the updated picture in the note.
>
> > [!tip]- Try this next
> > Deselect everything on [[Falling body (Obsidian).excalidraw.md]], then use Σ to add `F = ma`. For a stretched formula, select it and click Σ, then Restore proportions without editing the text.

> [!exercise] Preview on hover %%event link-preview:drawing%% %%optional%%
> In [[Drawing practice]], hold Cmd/Ctrl and point to the link on the “Link preview” line. Try exporting that note to PDF to see the formulas and the board in print colors.

> [!exercise] Light boards in the dark look %%setting drawingLightInDark = true%% %%optional%%
> Note the current value of Settings > Appearance > Light drawing boards in the dark look. Turn it on, then restore your setting. In a dark theme, the sun button changes just the current board.

## Optional · Sketch in the scratchpad

The drawing draft is shared with your workspace and stays after a restart. Sketch in a clear area.

> [!exercise] Sketch in a draft %%event panel:draft-drawing%% %%optional%%
> Press Ctrl+Opt+6 (Windows and Linux: Ctrl+Alt+Shift+6) for the Drawing tab of the right sidebar, and sketch something.

> [!exercise] A draft into the note %%re /!\[{2}[^\]\n]+\.excalidraw\]{2}/%% %%optional%%
> Put the cursor on the empty line below and press Insert into note in the scratchpad: the drawing is saved as an `.excalidraw` file in the attachment folder and embedded here.

## Optional · Draw with Apple Pencil

Try this if you have an iPad and Apple Pencil on hand. Use a trusted local network because the connection is unencrypted. No internet access is needed.

> [!exercise] Sketch a falling ball on iPad %%re /!\[{2}[^\]\n]+\.excalidraw\]{2}/%% %%optional%%
> Put the cursor on the empty line below. Choose View > Tablet Board and click Show QR code. Scan with the iPad camera, open the page in Safari and click Allow connection on the computer.
>
> Under Paper, choose Grid. Tap Shapes beside the eraser. Choose Ellipse to draw a ball and Arrow to draw its weight downward. Tap Pen. Tap the number beside Stabilize. Slowly draw one arc at 55 and another at 90. Compare the curves, then tap Stabilize to turn it off and back on. On the computer, click the plus sign above the preview to zoom in on the arrow, then double-click the paper to see the whole drawing. Switch to the drawing draft and back. The ball stays on Tablet Board. Spread two fingers to zoom in on the arrow on iPad. Tap the percentage to fit the page. Tap with two fingers to switch to the eraser, erase the arrow and undo.
>
> Tap the page with a plus sign and sketch the path of the bouncing ball. Open Shapes, turn on Hold to straighten and return to Pen. Tap Dash, draw a nearly horizontal line through the highest point and keep the tip down for half a second. Once the line straightens, drag its end to level it and lift. Tap the trash button and check that the ball on page one is still there. Return to page two and tap Undo. When the path reappears on the computer, click End connection and then Insert into note. Hover over the picture and click Edit to see the two pages stacked vertically.
