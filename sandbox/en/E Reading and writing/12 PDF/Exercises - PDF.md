## Find and mark a passage

> [!exercise] Open a PDF %%opened sample.pdf%%
> Open [[sample.pdf]] in the file tree. Type 2 in the toolbar’s page box, then use the page number in the status bar to go back to the first page.

> [!exercise] Search a PDF %%event pdf-find%%
> In the PDF press Cmd/Ctrl+F and search for "momentum"; press Enter for the next match.

> [!exercise] Highlighter and pen %%event pdf-marks%%
> Highlight a sentence you found. Use the pen to draw a curve, then start a short line on the curve. The curve stays put and the marks are saved in the PDF.
> > [!tip]- Take notes beside the PDF
> > Drag [[Homework sample]] from the file tree to the left edge of the PDF. Release when the left half lights up. Drag another note into the middle of the left pane. Where does the tab open?

> [!exercise] Collect a region for a card %%event cards:pdf%% %%optional%%
> Select a sentence in sample.pdf and add it to the back. Choose Select region, drag a box on another page, adjust a corner and add it to the front. Press Esc. Preview both sides and click a source to revisit the passage. Try ⋯ to recognize the selection if a model is installed.

## Optional · Move and erase marks

> [!exercise] Select a stroke %%event pdf-select%% %%optional%%
> Switch to Select and drag the short line away from the curve. Check that it keeps its shape. Click × to deselect it.

> [!exercise] Lasso several strokes %%event pdf-lasso%% %%optional%%
> Keep Select active. Start on blank paper and draw a loop around the entire curve and short line. Release and drag inside the frame. Check that the spacing stays the same. Click × to deselect so you can erase the short line in the next exercise.

> [!exercise] Erase a stroke %%event pdf-erase%% %%optional%%
> Choose Eraser and click the short line. Check that the curve is still there. Press Esc to return to reading.

## Optional · Reading and bookmarks

> [!exercise] Invert %%event pdf-invert%% %%optional%%
> Click the half-black, half-white Invert button at the right end of the toolbar: black text on white turns white on black. Click it again to turn it back.
> Inversion only changes the view. Your annotations, printouts and exports keep their colors.

> [!exercise] Invert by default in the dark look %%setting pdfInvertDark = true%% %%optional%%
> Under Settings > Appearance, turn on inverting PDFs by default in the dark look. You may turn it off afterwards: the exercise is remembered.

> [!exercise] A PDF's outline %%event outline:pdf-bookmark%% %%optional%%
> With the PDF in front, open View > Outline: it lists the bookmarks with their pages. Click "2. Energy" to go to page 3.

> [!exercise] Preview a bookmark's page %%event outline-preview:pdf%% %%optional%%
> Hold Cmd/Ctrl with the mouse on "Conservation of momentum" in the outline: the preview on the right starts at the bookmark. Move the pointer into the preview and scroll to the pages before and after it.

> [!exercise] Edit the bookmarks %%event pdf-bookmarks%% %%optional%%
> Click the pencil in the outline's title: double-click "Contents" and rename it, or go to page 4 and press the bookmark-with-a-plus button to add one, then press Save to PDF.
> > [!tip]- Move a bookmark up a level
> > Select “Conservation of momentum” while editing and press Shift+Tab. Undo with Cmd/Ctrl+Z or save and reopen the PDF to check.

## Optional · Export a PDF

> [!exercise] Export a note %%event pdf-exported%% %%optional%%
> Open [[Export sample]] and choose File > Export to PDF…. Under Colors, try Glacier on white paper, then switch to Dark and compare the headings and equations in Nebula. Select Blueprint, turn on “Keep the theme’s paper pattern” and look for the drawing ticks in the preview. Click Export…, choose a location and save. To keep the PDF after leaving the sandbox, save it outside the sandbox, for example on your desktop.
> Open the PDF in the dark look. Its paper keeps its color even with automatic inversion on. Try switching the colors manually.
> > [!tip]- Where do footnotes go?
> > Under Text, try collecting footnotes at the end. Compare the preview with the default placement at the bottom of the citing page.

> [!exercise] The file name in the header %%event pdf-title-header%% %%optional%%
> Put `{title}` (the file name) in the header. You can leave `{page} / {pages}` in the footer. Use `|` to separate left, middle and right. Export and save the PDF again.

> [!exercise] A page break %%re /^\\newpage[ \t]*$/m%% %%optional%%
> Write `\newpage` on its own line between the two paragraphs below. In Live Preview, move the cursor away, then click the “Page break” label to see the mark again. Export this note to PDF with “Only where marked” selected and check that the second paragraph starts on a new page.

This paragraph comes before the page break.

This paragraph should be on a new page.

## Optional · Start each problem on a new page

> [!exercise] Export homework a page per problem %%event homework-exported%% %%optional%%
> Open [[Homework sample]], turn on "Homework mode" in the Homework section of "File > Export to PDF…" and click "Export…": the pages of each problem come up.
> Check the Problems and pages table. Use those numbers when assigning pages on Gradescope.
> > [!tip]- Where does a problem start?
> > Automatic splitting uses level-two headings if present, then falls back to `[!problem]` and `[!exercise]`. Preview the name and course at the top of page one or on a separate cover.

## Optional · Merge and split

> [!exercise] Save a PDF from the toolbox %%event pdf-tools-saved%% %%optional%%
> In the toolbar of [[sample.pdf]], click Edit pages. Drag in `homework-photo.jpg` and check that Problem 3 is upright. Try Scan look, reorder thumbnails, remove a page and choose Save as PDF… to create a separate file.
> > [!tip]- Keep one problem in the note
> > Write `![[homework-photo.jpg]]` on the blank line below. Right-click the picture, choose **Edit Image…**, select the calculation and turn on **Scan look**. Compare it with **Show original** and try turning it left and right. Save the copy. Check that the note shows just the selection and the PDF still has the full photo.

> [!exercise] Split a PDF %%event pdf-tools-split%% %%optional%%
> Open [[sample.pdf]] in the toolbox, select "Split…" and "Each page", then choose "Suggest from PDF". Check which titles come from bookmarks and apply a suggestion. Try a numbering rule or paste a list of names. Check the names and choose "Split and save…".
> > [!tip]- Check the names
> > Suggestions use bookmarks, contents and prominent text, without OCR. Click a thumbnail to preview, then Tab to edit the next name. Paste one name per line. Empty lines keep existing names. You can number duplicates automatically.

## Optional · Hand in an editable Word document

> [!exercise] Return to the source from the Word dialog %%event word-review%% %%optional%%
> Open [[Word sample]] and temporarily change the picture path on line 5 to `missing.png`. Choose File > Export Word document (.docx)… and select the missing picture on line 5. Check where the cursor lands. Change the picture path to `homework-photo.jpg`, then reopen the dialog to check that the image notice is gone. Set Paper color to Light and choose Orchard for this document. After exporting, click the matrix in Word and change the top left entry from 1 to 2.
> > [!tip]- What can you edit?
> > Compare the matrix on line 7 with the LaTeX retained on line 11. With step checking enabled, find the error on line 9. In [[Export sample]], add `Another approach^[Interview notes, p. 2.]`. Export and try editing a footnote and a fraction.

## Optional · Compare two pages

> [!exercise] Read a whole page %%event pdf-read-page%% %%optional%%
> Open [[Water temperature.pdf]]. Try selecting text on each page. Page 1 has selectable text and page 2 is a scan. On the second page choose **Read whole page**. Check the two temperatures against the enlarged image. Try the same command on page 1.
>
> > [!tip]- Check the readings
> > The second experiment starts at 19.0 °C and ends at 20.5 °C. Text only needs RapidOCR. Use the install command in the recognizer if it is missing.
