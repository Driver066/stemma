## Link to a note or section and choose the link text

> [!exercise] A link by completion %%re /\[{2}Momentum\]{2}/%%
> Double brackets link to a note. Type `[[Mom` after the prompt below, select Momentum and press Enter.

Conservation of momentum:

> [!exercise] A link to a section %%re /\[{2}Newton's laws#Second law(\|[^\]]*)?\]{2}/%%
> A `#` after the name points to a heading. Type `[[Newton's laws#` below and select “Second law”.

F = ma:

> [!exercise] Other text to show %%re /\[{2}Momentum\|[^\]]+\]{2}/%%
> The text after `|` is what the reader sees. Type `[[Momentum|the definition of momentum]]`. Move the cursor away and compare the link with the first one.

See:

## Optional · Type links and create notes

> [!exercise] Links typed with a Chinese input method %%re /\[{2}Newton's laws\]{2}/%% %%optional%%
> If you type Chinese, switch to a Chinese input method and type `【` twice: it becomes `[[`. Write "Newton's laws" and type `】` twice to leave the link. Without one, type `[[Newton's laws]]`.
> > [!tip]- Link to a single block
> > On another line, type `[[Newton's laws#^` and select `^third-law`. Press Enter, then hold Cmd/Ctrl and hover to see how much text appears.

The three laws:

> [!exercise] Insert an anchor %%has <a id="cart"></a>%% %%optional%%
> Click the sentence below. Choose **Insert > Insert Anchor** on the format bar or the context menu. Type `cart` over the selected name and press Tab. Look for the colored `#cart` label.

A cart rolls down the ramp.

> [!exercise] Link to a custom anchor %%re /\[{2}Momentum#impulse(\|[^\]]*)?\]{2}/%% %%optional%%
> In the space below, type `[[Momentum#imp` and choose `impulse`. Hold Cmd/Ctrl and hover over your link to preview the formula. Click the link and look for the colored `#impulse` label above it.

Impulse:

> [!exercise] Make a note by clicking %%file /A note made here.md%% %%optional%%
> Click the link below (Cmd/Ctrl-click in source mode) to create a note in the root of the sandbox.

[[A note made here]]

## Optional · Follow a link and navigate back

> [!exercise] Follow a link %%event link:here Newton's laws.md%% %%optional%%
> Click the link below to jump to a section in this tab. Remember how to get back with Cmd+Opt+← on Mac or Ctrl+Alt+← on Windows and Linux.

[[Newton's laws#Third law]]

> [!exercise] Back %%key navigate-back%% %%optional%%
> In Newton's laws, press Cmd+Opt+← (Ctrl+Alt+← on Windows and Linux) to come back here, with the cursor and scrolling as they were.

> [!exercise] Forward %%key navigate-forward%% %%optional%%
> Press Cmd+Opt+→ (Ctrl+Alt+→) to go forward again, then come back.

> [!exercise] Go to Last Edit %%key navigate-last-edit%% %%re /^Answer = *6$/m%% %%optional%%
> Type `6` at the end of the answer line. Open [[Momentum]], then [[Newton's laws]] from the file tree. Press Cmd+Shift+Backspace (Ctrl+Shift+Backspace on Windows and Linux). Check that the answer line lights up and the cursor is just after the 6.
> > [!tip]- Will it take you to the last page you read?
> > Press again for an earlier edit. Reading notes or PDFs and working in the scratchpad leave this list unchanged. You can also right-click the Back arrow ‹ and choose Go to Last Edit.

Answer =

> [!exercise] Open in a new tab %%event link:tab Momentum.md%% %%optional%%
> Cmd/Ctrl-click the link below: Momentum opens in a new tab, and these exercises stay open.
> > [!tip]- In source mode
> > Cmd/Ctrl-click opens the link in this tab. Middle-click or right-click and choose Open Link in New Tab to keep both tabs.

[[Momentum]]

## Optional · Preview without leaving your note

> [!exercise] Preview a file tab %%event tab:preview Momentum.md%% %%optional%%
> Come back to these exercises, hover over the Momentum tab at the top, then hold Cmd/Ctrl. Move the pointer into the preview and press Esc to dismiss it.

> [!exercise] Preview a note from the file tree %%event tree:preview Momentum.md%% %%optional%%
> Expand “A Note basics › 04 Links and pictures” in the file tree. Hold Cmd/Ctrl and hover over “Momentum.md”. Find the momentum formula and press Esc to dismiss the preview.

> [!exercise] Preview a note %%event link-preview:note%% %%optional%%
> Hold Cmd/Ctrl over the link below. Edits inside the preview are saved to the original note. Keep it open for the next exercise.

[[Newton's laws#Second law]]

> [!exercise] A preview in a preview %%event link-preview-nested%% %%optional%%
> In the preview of the last exercise, rest the mouse on the link to Momentum (still holding Cmd/Ctrl): another preview comes up over it. Press Esc to close the preview.

> [!exercise] Preview as soon as the mouse rests %%setting linkPreview = "hover"%% %%optional%%
> In Settings > General > Files and links, set Preview links to When the mouse rests on a link. Set it back afterwards if you like.
> > [!tip]- Compare file previews
> > Compare [[sample.pdf#page=2]] and [[sample.pdf#pages=2-3]]. Which lets you scroll to page 1?
> > Compare [[geometry.py#triangle_area]], [[geometry.py#Polygon.area]] and [[geometry.py#L6-L7]]. Click the preview title to see which line opens.
> > Hover over [[sample.ipynb#cell=3]], [[Caffeine.cdxml]] and [[Aspirin.mol]] to see a cell and two chemical structures.

## Optional · Rename a note and embed images

> [!exercise] The link follows the new name %%no-file A note to rename.md%% %%not-re /\[{2}A note to rename\]{2}/%% %%re /\[{2}[^\]]+\]{2}/%% %%optional%%
> In the file tree on the left, right-click "A note to rename", choose Rename, give it any new name and press Enter. Then see whether the link below changed with it.

[[A note to rename]]

> [!exercise] Embed a picture %%re /!\[{2}projectile\.png(\|\d+)?\]{2}/%% %%optional%%
> Below, write `![[projectile.png]]` (typing `![[` completes file names): the picture shows in the text.

Write here:

> [!exercise] A picture of a given width %%re /!\[{2}projectile\.png\|200\]{2}|!\x5b[^\]]*\|200\]\([^)]*projectile\.png\)/%% %%optional%%
> Embed it again, 200 pixels wide this time: `![[projectile.png|200]]`.
> > [!tip]- Resize with the pointer
> > Drag the blue corner at the bottom right of the first image. Find the new width in its source. Try Markdown too with `![Projectile|300](attachments/projectile.png)`. Click another paragraph, then press Cmd/Ctrl+Shift+Backspace to return to the resized image. Cmd/Ctrl+Z undoes the resize.

Write here:

> [!exercise] Paste a screenshot %%re /!\[{2}(?!projectile)[^\]]+\.(png|jpe?g|gif|webp)(\|\d+)?\]{2}|!\x5b[^\]]*\]\((?![^)]*projectile)[^)]+\.(png|jpe?g|gif|webp)\)/%% %%optional%%
> Take a screenshot (Cmd+Ctrl+Shift+4 on macOS, Win+Shift+S on Windows), put the cursor below and press Cmd/Ctrl+V: the picture is saved in the attachments folder and linked.

Paste here:

> [!exercise] Crop only the second picture %%event image-crop%% %%optional%%
> Both pictures below link to the same file. Right-click the second one, choose **Edit Image…**, draw a box around the peak and dashed line, then click **Save copy and replace here**. Check that the first picture still shows the whole path. How wide is the second one now?
> > [!tip]- Restore the link
> > Press Cmd/Ctrl+Z. Both pictures should show the full path again. Look in the attachment folder for the cropped PNG copy.

![[projectile.png|240]]  ![[projectile.png|240]]

> [!exercise] Cover just the first diagram %%event tape:image%% %%optional%%
> In Live Preview, choose Study tape and drag two rectangles on the first picture. Check the second copy. Press Esc, then click one cover twice. Right-click the picture and choose Image tape… to adjust a corner.

> [!exercise] Recall the whole diagram %%event cards:occlusion%% %%optional%%
> Right-click the first picture and choose Create image occlusion card…. Keep the covers and add a hint in the explanation. Create the card and try Free practice. Reveal one cover at a time. The last one shows the explanation and four ratings automatically. Rate the picture once.

> [!exercise] Open a picture on its own %%opened projectile.png%% %%optional%%
> In the file tree, open the attachments folder and click `projectile.png`: it opens in a tab of its own.

## Optional · See which notes link here

> [!exercise] Open the links panel %%event panel:links%% %%optional%%
> Use View > Links (or the links icon at the top of the left bar) to show the links panel. Linked mentions lead here. Outgoing links start here.

> [!exercise] Preview a note in the Links panel %%event links:preview Momentum.md%% %%opened Newton's laws.md%% %%optional%%
> Open [[Newton's laws]]. Hold Cmd/Ctrl over the file name “Momentum” under Linked mentions. Look at the formulas in the preview, then press Esc to close it.
> > [!tip]- Find the mention without a link
> > Choose Show more context to read the paragraph around the formula. Search for “a block”, then press Esc. Why does Momentum also appear under Unlinked mentions?

> [!exercise] Go there from a backlink %%event link:backlink Momentum.md%% %%opened Newton's laws.md%% %%optional%%
> Open [[Newton's laws]], and under Linked mentions in the Links panel click the place in Momentum: it opens with that link selected.

## Optional · Drag files into panes and tabs

> [!exercise] Split a pane at the edge %%event tree:split Momentum.md%% %%optional%%
> In the Files sidebar, expand “A Note basics › 04 Links and pictures”. Drag `Momentum.md` to the right edge of these exercises. Drop it when the right half lights up. The exercises stay on the left and the momentum formula appears on the right. If nothing lights up, turn on “Drag files to open tabs and splits” under Settings > General > Files and links.

> [!exercise] Open a tab in the center %%event tree:tab Newton's laws.md%% %%optional%%
> Drag `Newton's laws.md` from the file tree to the center of the Momentum pane. Drop it when the whole right pane lights up. Switch between the two tabs on the right and check that the exercises stay in place on the left.
> > [!tip]- What if you drag in a picture?
> > In Settings > General > Files and links, turn off “Drag files to open tabs and splits”. Drag `projectile.png` into this note and inspect the link. Restore your previous setting afterwards.
