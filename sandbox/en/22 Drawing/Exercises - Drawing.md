Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". Drawing boards are Excalidraw, built in, and changes are saved into the file by themselves. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Opening and changing a board

> [!exercise] Open a board %%opened Free body.excalidraw%%
> Click [[Free body.excalidraw]] in the file tree: it opens in a tab as a drawing board.

> [!exercise] Draw an ellipse %%file Free body.excalidraw re /"type": ?"ellipse"/%%
> Find O on the ellipse tool. Press O and drag on an empty part to draw one; press V to go back to selecting. No need to save: it is saved after a moment.

> [!exercise] Write text %%file Free body.excalidraw re /"text": ?"[^"]*acceleration/%%
> Press T (text), click the board and write "acceleration a".

> [!exercise] A new board %%file My board.excalidraw%%
> In the file tree, right-click the "22 Drawing" folder > New Drawing, type `My board` and press Enter.

## Embedding in notes

> [!exercise] Embed a board %%re /!\[{2}Free body\.excalidraw/%%
> On the empty line below write `![[Free body.excalidraw]]`: it shows as a picture. Point at it and click Edit at its top right: the board opens beside the note; change a stroke, come back, and the picture has followed.

> [!exercise] Limit the width %%re /!\[{2}Free body\.excalidraw\|300\]{2}/%%
> On the empty line below embed the board again, this time as `![[Free body.excalidraw|300]]`: the picture is at most 300 pixels wide.

> [!exercise] A new board from the menu %%re /!\[{2}[^\]\n]+\.excalidraw\]{2}/%% %%not-re /Free body/%%
> Put the cursor on the empty line below and choose Markdown > Code, Tables, Dividers and Drawings > New Drawing…: a new, empty board is made in the attachment folder, embedded here and opened beside the note.

## Obsidian's boards

> [!exercise] A board of Obsidian's %%opened Lever (Obsidian).excalidraw.md%%
> Click [[Lever (Obsidian).excalidraw.md]]: this is the format of Obsidian's Excalidraw plugin. Stemma opens it as a board, not a note, and keeps the plugin's format when it saves.

> [!exercise] Drop the ball from rest %%file Falling body (Obsidian).excalidraw.md re /\$\$\s*y\s*=\s*y_0\s*-\s*\\t?frac\{1\}\{2\}\s*g\s*t\^2\s*\$\$/%%
> Open [[Drawing practice]] and click Edit on the falling ball diagram. Select the first formula, click Σ and remove `+ v_0 t`. Check the preview of `y = y_0 - \tfrac{1}{2} g t^2`. Press Cmd/Ctrl+Enter, then check the updated picture in the note.

> [!exercise] Preview on hover %%event link-preview:drawing%%
> In [[Drawing practice]] hold Cmd and point at the link on the "Link preview" line: the preview shows the whole drawing.

> [!exercise] Light boards in the dark look %%setting drawingLightInDark = true%%
> Turn on Settings > Appearance > Light drawing boards in the dark look. You may turn it off afterwards: the exercise is remembered.

## The drawing in the scratchpad

> [!exercise] Sketch in a draft %%event panel:draft-drawing%%
> Press Ctrl+Opt+6 (Windows and Linux: Ctrl+Alt+Shift+6) for the Drawing tab of the right sidebar, and sketch something.

> [!exercise] A draft into the note %%re /!\[{2}[^\]\n]+\.excalidraw\]{2}/%%
> Put the cursor on the empty line below and press Insert into note in the scratchpad: the drawing is saved as an `.excalidraw` file in the attachment folder and embedded here.
