Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Reading PDFs

> [!exercise] Open a PDF %%opened sample.pdf%%
> Click [[sample.pdf]] in the file tree: it opens in a tab. Type a page number in the box on the toolbar to go there.

> [!exercise] Search a PDF %%event pdf-find%%
> In the PDF press Cmd+F and search for "momentum"; press Enter for the next match.

> [!exercise] Highlighter and pen %%event pdf-marks%%
> Highlight some text, then use Pen to draw a curve. Start a short line on the curve. Check that the curve stays in place and no selection frame appears.

> [!exercise] Select a stroke %%event pdf-select%%
> Switch to Select and drag the short line away from the curve. Check that it keeps its shape. Click × to deselect it.

> [!exercise] Lasso several strokes %%event pdf-lasso%%
> Keep Select active. Start on blank paper and draw a loop around the entire curve and short line. Release and drag inside the frame. Check that the spacing stays the same. Click × to deselect so you can erase the short line in the next exercise.

> [!exercise] Erase a stroke %%event pdf-erase%%
> Choose Eraser and click the short line. Check that the curve is still there. Press Esc to return to reading.

> [!exercise] Invert %%event pdf-invert%%
> Click the half-black, half-white Invert button at the right end of the toolbar: black text on white turns white on black. Click it again to turn it back.

> [!exercise] Invert by default in the dark look %%setting pdfInvertDark = true%%
> Under Settings > Appearance, turn on inverting PDFs by default in the dark look. You may turn it off afterwards: the exercise is remembered.

> [!exercise] A PDF's outline %%event outline:pdf-bookmark%%
> With the PDF in front, open View > Outline: it lists the bookmarks with their pages. Click "2. Energy" to go to page 3.

> [!exercise] Preview a bookmark's page %%event outline-preview:pdf%%
> Hold Cmd/Ctrl with the mouse on "Conservation of momentum" in the outline: the preview on the right starts at the bookmark. Move the pointer into the preview and scroll to the pages before and after it.

> [!exercise] Edit the bookmarks %%event pdf-bookmarks%%
> Click the pencil in the outline's title: double-click "Contents" and rename it, or go to page 4 and press the bookmark-with-a-plus button to add one, then press Save to PDF.

## Exporting a note to PDF

> [!exercise] Export a note %%event pdf-exported%%
> Open [[Export sample]] and choose File > Export to PDF…. Adjust the options while watching the preview. Click Export…, choose a location and save. To keep the PDF after leaving the sandbox, save it outside the sandbox, for example on your desktop.

> [!exercise] The file name in the header %%event pdf-title-header%%
> Put `{title}` (the file name) in the header. You can leave `{page} / {pages}` in the footer. Use `|` to separate left, middle and right. Export and save the PDF again.

## Homework and the PDF toolbox

> [!exercise] Export homework a page per problem %%event homework-exported%%
> Open [[Homework sample]], turn on "Homework mode" in the Homework section of "File > Export to PDF…" and click "Export…": the pages of each problem come up.

> [!exercise] Save a PDF from the toolbox %%event pdf-tools-saved%%
> Open [[sample.pdf]], click "Edit pages" in its toolbar, drag `homework-photo.jpg` in from the file tree, delete a page, and click "Save as PDF…".

> [!exercise] Split a PDF %%event pdf-tools-split%%
> Open [[sample.pdf]] in the toolbox, select "Split…" and "Each page", then choose "Suggest from PDF". Check which titles come from bookmarks and apply a suggestion. Try a numbering rule or paste a list of names. Check the names and choose "Split and save…".

## Page breaks

> [!exercise] A page break %%re /^\\newpage[ \t]*$/m%%
> Write `\newpage` on its own line between the two paragraphs below. In Live Preview, move the cursor away, then click the “Page break” label to see the mark again. Export this note to PDF with “Only where marked” selected and check that the second paragraph starts on a new page.

This paragraph comes before the page break.

This paragraph should be on a new page.

## Word documents

> [!exercise] Return to the source from the Word dialog %%event word-review%%
> Open [[Word sample]] and temporarily change the picture path on line 5 to `missing.png`. Choose File > Export Word document (.docx)… and select the missing picture on line 5. Check where the cursor lands. Change the picture path to `homework-photo.jpg`, then reopen the dialog to check that the image notice is gone. After exporting, click the matrix in Word and change the top left entry from 1 to 2.
