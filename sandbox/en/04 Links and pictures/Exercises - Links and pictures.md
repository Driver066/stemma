Each exercise says "To do" beside its title, and turns into "✓ Done" once you have done what it asks. The place to answer is right below each exercise. The Exercises button at the right of the status bar shows how far this note is done; click it to go to the next one.

## Writing links

> [!exercise] A link by completion %%re /\[{2}Momentum\]{2}/%%
> On the line below, type `[[Mom`. When Momentum is highlighted, press Enter to complete the link.

Conservation of momentum:

> [!exercise] A link to a section %%re /\[{2}Newton's laws#Second law(\|[^\]]*)?\]{2}/%%
> Write a link to the section Second law of Newton's laws: type `[[Newton's laws#` and pick "Second law" from the sections offered.

F = ma:

> [!exercise] Other text to show %%re /\[{2}Momentum\|[^\]]+\]{2}/%%
> Write a link that shows other words: `[[Momentum|the definition of momentum]]`.

See:

> [!exercise] Links typed with a Chinese input method %%re /\[{2}Newton's laws\]{2}/%%
> If you type Chinese, switch to a Chinese input method and type `【` twice: it becomes `[[`. Write "Newton's laws" and type `】` twice to leave the link. Without one, type `[[Newton's laws]]`.

The three laws:

> [!exercise] Make a note by clicking %%file /A note made here.md%%
> Click the link below (Cmd/Ctrl-click in source mode) to create a note in the root of the sandbox.

[[A note made here]]

## Following links, back and forward

> [!exercise] Follow a link %%event link:here Newton's laws.md%%
> Click the link below: this tab shows that note instead.

[[Newton's laws#Third law]]

> [!exercise] Back %%key navigate-back%%
> In Newton's laws, press Cmd+Opt+← (Ctrl+Alt+← on Windows and Linux) to come back here, with the cursor and scrolling as they were.

> [!exercise] Forward %%key navigate-forward%%
> Press Cmd+Opt+→ (Ctrl+Alt+→) to go forward again, then come back.

> [!exercise] Open in a new tab %%event link:tab Momentum.md%%
> Cmd/Ctrl-click the link below: Momentum opens in a new tab, and these exercises stay open.

[[Momentum]]

## Previews on hover

> [!exercise] Preview a file tab %%event tab:preview Momentum.md%%
> Come back to these exercises, hover over the Momentum tab at the top, then hold Cmd/Ctrl. Move the pointer into the preview and press Esc to dismiss it.

> [!exercise] Preview a note from the file tree %%event tree:preview Momentum.md%%
> Expand “04 Links and pictures” in the file tree. Hold Cmd/Ctrl and hover over “Momentum.md”. Find the momentum formula and press Esc to dismiss the preview.

> [!exercise] Preview a note %%event link-preview:note%%
> Hold Cmd/Ctrl and rest the mouse on the link below: a preview of that section comes up. Click in it to edit right there; click outside or press Esc to close it.

[[Newton's laws#Second law]]

> [!exercise] A preview in a preview %%event link-preview-nested%%
> In the preview of the last exercise, rest the mouse on the link to Momentum (still holding Cmd/Ctrl): another preview comes up over it.

> [!exercise] Preview as soon as the mouse rests %%setting linkPreview = "hover"%%
> In Settings > General > Files and links, set Preview links to When the mouse rests on a link. Set it back afterwards if you like.

## Links follow a rename

> [!exercise] The link follows the new name %%no-file A note to rename.md%% %%not-re /\[{2}A note to rename\]{2}/%% %%re /\[{2}[^\]]+\]{2}/%%
> In the file tree on the left, right-click "A note to rename", choose Rename, give it any new name and press Enter. Then see whether the link below changed with it.

[[A note to rename]]

## Pictures

> [!exercise] Embed a picture %%re /!\[{2}projectile\.png(\|\d+)?\]{2}/%%
> Below, write `![[projectile.png]]` (typing `![[` completes file names): the picture shows in the text.

Write here:

> [!exercise] A picture of a given width %%re /!\[{2}projectile\.png\|200\]{2}|!\x5b[^\]]*\|200\]\([^)]*projectile\.png\)/%%
> Embed it again, 200 pixels wide this time: `![[projectile.png|200]]`.

Write here:

> [!exercise] Paste a screenshot %%re /!\[{2}(?!projectile)[^\]]+\.(png|jpe?g|gif|webp)(\|\d+)?\]{2}|!\x5b[^\]]*\]\((?![^)]*projectile)[^)]+\.(png|jpe?g|gif|webp)\)/%%
> Take a screenshot (Cmd+Ctrl+Shift+4 on macOS, Win+Shift+S on Windows), put the cursor below and press Cmd/Ctrl+V: the picture is saved in the attachments folder and linked.

Paste here:

> [!exercise] Open a picture on its own %%opened projectile.png%%
> In the file tree, open the attachments folder and click `projectile.png`: it opens in a tab of its own.

## The links panel

> [!exercise] Open the links panel %%event panel:links%%
> Use View > Links (or the links icon at the top of the left bar) to show the links panel.

> [!exercise] Preview a note in the Links panel %%event links:preview Momentum.md%% %%opened Newton's laws.md%%
> Open [[Newton's laws]]. Hold Cmd/Ctrl over the file name “Momentum” under Linked mentions. Look at the formulas in the preview, then press Esc to close it.

> [!exercise] Go there from a backlink %%event link:backlink Momentum.md%% %%opened Newton's laws.md%%
> Open [[Newton's laws]], and under Linked mentions in the Links panel click the place in Momentum: it opens with that link selected.

## Dragging from the file tree

> [!exercise] Split a pane at the edge %%event tree:split Momentum.md%%
> In the Files sidebar, expand “04 Links and pictures”. Drag `Momentum.md` to the right edge of these exercises. Drop it when the right half lights up. The exercises stay on the left and the momentum formula appears on the right. If nothing lights up, turn on “Drag files to open tabs and splits” under Settings > General > Files and links.

> [!exercise] Open a tab in the center %%event tree:tab Newton's laws.md%%
> Drag `Newton's laws.md` from the file tree to the center of the Momentum pane. Drop it when the whole right pane lights up. Switch between the two tabs on the right and check that the exercises stay in place on the left.

## Pick up where you left off

> [!exercise] Go to Last Edit %%key navigate-last-edit%% %%re /^Answer = *6$/m%%
> Type `6` at the end of the answer line. Open [[Momentum]], then [[Newton's laws]] from the file tree. Press Cmd+Shift+Backspace (Ctrl+Shift+Backspace on Windows and Linux). Check that the answer line lights up and the cursor is just after the 6.

Answer =
