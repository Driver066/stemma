## Reading PDFs

Click `sample.pdf` in the file tree to open it in a tab.

> [!example] Try it
> 1. Press Cmd/Ctrl+F to search the PDF, for example for "momentum".
> 2. Type a page number in the toolbar's page field to go there. The status bar at the bottom shows the page, how many there are and the zoom too; click the page there, type a number and press Return to go there as well.
> 3. Web links in a PDF open in the built-in browser, and links inside it, such as the contents, go to their page.
> 4. Highlight some words, then draw two lines with Pen. Switch to Select to drag one stroke, or start on blank paper and draw a loop around both. Drag the frame to move them together, click the bin to delete both or click × to deselect. Eraser removes the marks you touch. Stemma saves the changes in the PDF. Press Esc to return to reading.
> 5. Drag `Homework sample.md` from the file tree to the left edge of the PDF. Drop it when the left half lights up to write on the left and read on the right. Drag another note to the center of the left pane and see where its tab opens.
> 6. Press the half-dark Invert colors button at the right of the toolbar: white paper turns dark and black text light, easier on the eyes at night. The highlighter and pen work as before, and exports and printing are not affected. With "Invert PDFs in the dark look" on under Settings > Appearance, PDFs open inverted while the app is dark.
> 7. Show View > Outline: it lists the PDF's bookmarks with their pages. Click "2. Energy" to go to page 3, and scroll the PDF to see the highlighted bookmark follow. Hold Cmd/Ctrl with the mouse on "Conservation of momentum": the preview on the right starts at the bookmark. Scroll up or down inside it to read the whole PDF. Click the title to go to the bookmark.
> 8. Click the pencil in the outline's title to edit the bookmarks: double-click "Contents" and rename it, select "Conservation of momentum" and press Shift+Tab to bring it up a level, go to page 4 and press the bookmark-with-a-plus button to add one there, then press Save to PDF. Close the PDF and open it again: the new bookmarks are in the file. (Cmd/Ctrl+Z undoes a step while editing; Cancel leaves the file alone.)

## Hand in an editable manuscript

Open [[Export sample]] and add a line at the end with `Another approach^[Interview notes, p. 2.]`. Choose File > Export Word document (.docx)…. Try serif type and 1.5 line spacing. Save outside the sandbox and try editing a footnote and a fraction in a word processor.

## Exporting a note to PDF

Open any note and choose File > Export to PDF…. The dialog shows a live preview of the pages while you choose:

- the paper size, orientation, scale and margins;
- the font, text size and line height, and CSS of your own;
- a header and footer: `{title}` for the file name, `{page}` the page, `{pages}` the number of pages, `{date}` the date, with `|` between left, center and right;
- where pages break (see Page break marks below), and PDF bookmarks from the headings;
- whether the file name is printed as a title, and the properties under it.

## Handing in homework: a page per problem

Open [[Homework sample]], choose "File > Export to PDF…", and turn on "Homework mode" in the Homework section on the left:

> [!example] Try it
> 1. Above the preview, "Problems and pages" shows Problem 1 on page 1 and each problem after it starting a page.
> 2. "A problem starts at" is automatic: by `##` headings if the note has them, else by `[!problem]` and `[!exercise]` callouts. A heading right above a problem callout goes with it.
> 3. "Name and course" on "Top of page 1" or "Cover page" reads `name`, `course`, `assignment` and `due` from the properties (front matter). This note has no `name`: type yours in "Name", and it is remembered. The printed labels are English (Name, Course…).
> 4. "Labels in English" in the Text section keeps callout titles such as Problem and Solution in English when the app is set to Chinese.
> 5. Click "Export…": the pages of each problem come up. After you upload the PDF, Gradescope asks you to select the pages of each question; select them as the table says. "Copy" copies the table as text.

## The PDF toolbox

"File > PDF Toolbox…", the "Edit pages" button in a PDF's toolbar, or "Open in PDF Toolbox" when you right-click a PDF or a picture in the file tree.

> [!example] Try it
> 1. Open `sample.pdf` and click "Edit pages" in its toolbar: a thumbnail for each page.
> 2. Drag `homework-photo.jpg` from the file tree into the toolbox. Both the image preview and the toolbox use the orientation recorded in the photo, so "Problem 3" is upright in both places. Toggle "Scan look" to see how the paper and writing change.
> 3. Drag thumbnails into order; with pages chosen, use "Turn left", "Turn right", the bin (or the Delete key) and "Blank page". Shift-click chooses a run of pages, Cmd/Ctrl-click a few apart; the undo button or Cmd/Ctrl+Z takes back a step.
> 4. "Save as PDF…" writes all the pages as one file (that is how you merge); "Save chosen…" only the chosen pages; "Split…" makes a file per page, per so many pages, or per range such as `1-3, 4-6, 7-`. Splitting asks for a folder, and a name that is taken there gets a number instead of being replaced.
>    Suggest from PDF checks each file’s first page against the source PDF’s bookmarks, then contents entries in the first ten pages (internal links or dotted lines), then prominent text on that page. Review the sources and uncheck guesses before applying. Manual names are kept. This uses local text, with no OCR for pictures.
>    Use Naming rule to combine a prefix or suffix with page numbers or a sequence. Choose the starting number, minimum digits and separator, then Apply. Manual names are kept by default. Paste names takes one line per file. Blank or missing lines preserve their names. Remove extra lines before applying.
>    In Split…, edit the file names before saving. Click a thumbnail to check the pages. Tab or Enter moves to the next name. Leave off .pdf. Fix any highlighted names or choose Number duplicates. You can check any changes for existing files before saving.
> 5. The PDF you started from is not changed unless you save over it yourself.

## Page break marks

With Page breaks set to Only where marked, the PDF starts a new page only where you mark one, besides when a page is full. Any of these on a line of its own is a mark:

- `\newpage`
- `\pagebreak`
- Obsidian's `<div style="page-break-after: always;"></div>`

In Live Preview, all three marks appear as a small “Page break” label when the cursor leaves the line. Click the label to see and edit the original mark.

These marks break the page whichever Page breaks choice you make; the other two choices also break before each # heading (or each # and ## heading).

Tick A --- line starts a new page, and a `---` rule on a line of its own breaks the page too, without drawing the rule in the PDF. Leave a blank line before `---`, or it turns the line above into a ## heading.

A `\newpage` in a code block, or with other text on its line, is not a mark. [[Export sample]] has a `\newpage` before Problem 2, so Problem 2 starts on a new page.

Try it on [[Export sample]], or on [[Export practice]] in folder 11.

Footnotes appear at the bottom of the page that cites them, once per page. To use endnotes, turn on Collect footnotes at the end of the document under Text. Switch it on and off in Export sample and compare the previews.

## Handing off an editable draft

Open [[Word sample]] and choose File > Export Word document (.docx)…. The picture on line 5 will be embedded and the matrix on line 7 converts into an editable Word equation. The annotated overbrace on line 11 stays in LaTeX. With step checking enabled, the incorrect equation on line 9 also appears under Source. Select a row to return to the note.
