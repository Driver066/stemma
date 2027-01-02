# PDF

## Reading PDFs

Click a PDF in the file tree to open it in a tab.

- Cmd/Ctrl+F searches its text.
- Type a page number in the toolbar to go there; the toolbar zooms too. The status bar at the bottom also shows the page and the zoom; click "Page 3 of 12" there to type a page to go to as well.
- Web links in the PDF open in the built-in browser; links inside the document (such as its contents) go to their page.
- Drag a PDF from the file tree to the right edge of a note. Drop it when the right half lights up to write on the left and read on the right. If the PDF is open, you can also drag its tab.
- The PDF's bookmarks show in the Outline view of the left sidebar, with their pages: click one to go there, see [Outline](16-organizing.md#notebooks-and-pdfs). You can add, rename, move and delete bookmarks there and save them into the PDF, see [Editing a PDF's bookmarks](16-organizing.md#editing-a-pdfs-bookmarks).
- The half-dark Invert colors button changes the view in one tab. White paper turns dark and black text light, with colors keeping their hue. Marks, printing and exports are unaffected. With "Invert PDFs in the dark look" on under Settings > Appearance, the reader and link previews invert pages while the app is dark. PDFs exported by Stemma with dark paper keep their colors, even after you rename or move them.
- For **study cards**, select ordinary PDF text and choose Add to front or Add to back. For a diagram, click **Select region** and drag. Move the box or resize it by the handles. Add a high-resolution picture to either side, start an image occlusion card or copy the picture. Use **⋯** to recognize text, math or both with the existing [recognizer](03-math.md) and send the edited Markdown to either side.
- Draw another box to keep collecting. Press Esc to leave selection mode. Combine material from several pages, PDFs and Markdown notes in one draft. Click a source in review to return to the highlighted area. Removing the original PDF breaks the jump, but a saved image still works as long as its attachment stays in the workspace.
- Click **Read whole page** to read the current page in Text only mode. This captures the full page at high resolution even when zoomed in, including pages with selectable text. Click the image to enlarge it, scroll to check small print, then click again to fit it. Use Text and math for formulas in a paragraph. For multiple columns, read one column at a time with Read selection. Recognition leaves the PDF and its search results unchanged.
- Click Read selection in the toolbar and draw a box around text or a formula. The adjacent arrow lets you choose Text only, Math only or Text and math for this selection. On both scans and selectable PDFs, Stemma reads a fresh rendering of the page, ignoring the embedded text. [Recognition and setup](03-math.md#recognizing-text-and-math-in-pictures). Press Esc to cancel the selection.

To keep the source, open your Markdown note and put the cursor in prose before opening the PDF. In the recognizer, check **Include source link on insert**. Insert adds a link such as `[[formulas.pdf#page=2]]` after the result. Follow it to return to that page. Copy leaves the link out. Switching modes keeps the source. Choosing another image clears it.

## Marking PDFs

Pick a tool in the toolbar. Press Esc or click the active tool again to return to reading.

- **Pen and Highlighter** let you keep drawing, even when you start on an existing mark. Each stroke ends when you lift the pen, without opening a selection frame. Drag the highlighter over text to highlight the words.
- **Eraser** removes a whole stroke or highlight with a click. Drag across several marks to erase them together. If an older PDF groups several strokes into one mark, they erase together.
- **Select** lets you drag a single stroke. Click a mark to change its color or delete it with the bin. Click × or a blank area outside the frame to deselect.
- **Lasso several strokes** with Select. Start on blank paper and draw a loop. When you release, the loop closes and selects pen strokes fully inside it on that page. Highlights and strokes crossing the boundary stay in place. Drag anywhere inside the frame to move the strokes together. Click the bin or press Delete or Backspace to delete them together.

Stemma saves your changes in the PDF so other PDF readers can show them.

## Exporting a Word document

Open a Markdown note and choose File > Export Word document (.docx)…. Colors, paper, orientation, margins, font, size and line spacing start with the last PDF settings. Changes here apply only to this Word document. Choose Export… and a destination.

For Paper color, choose White or Light. If the last PDF used dark paper, Word starts with the light version of that theme. For example, Nebula becomes Glacier. The document uses Word’s page color without a pattern. Some apps and print settings omit the background, so the ink stays readable on white.

Before saving, check the note name and the two kinds of findings. Source warnings and errors come from the same checks as PDF. Conversion notices identify pictures that will become descriptions and equations that will stay in LaTeX. Select a row to go back to that line, correct it and reopen the dialog, or export with the notices.

Headings stay with the following text. The table header repeats across pages and the columns keep their Markdown alignment. Quoted text has a left rule and code blocks use a shaded background with fixed-width type.

The document includes headings, paragraphs, lists, quotations, tables, web links, code, bold, italics, underline, strikethrough, supported local images and native Word footnotes. Stemma converts common LaTeX into editable Word equations, including fractions, roots, scripts, sums, vectors, number sets, matrices and piecewise functions. Click an equation in Word to change an individual element. LibreOffice may display these equations in black even when the document specifies a theme color. Unsupported notation, such as an annotated overbrace, keeps its LaTeX source. Remote or unreadable images leave their description in the text. A notice reports these substitutions so you can check them. Front matter and hidden comments stay out of the manuscript.

## Exporting a note to PDF

Open a note and choose File > Export to PDF…. The options are in sections listed down the left of the dialog, each with what it is set to under its name; the preview on the right shows the pages as you change them:

- Homework: homework mode, a page per problem, see [Handing in homework](#handing-in-homework).
- Under Colors, choose a paper color. White is suitable for printing or handing in homework. Keep the default style or use a theme’s light inks on white. Light and Dark include the theme’s paper color. Dark works well for reading on screen.
- Follow editor uses the active theme and your custom colors for the chosen look. Choosing a theme by name, such as Glacier or Nebula, uses its built-in colors. Check the preview on the right without changing the editor.
- Graph paper, Chalkboard, Tracing Paper and Blueprint also offer “Keep the theme’s paper pattern”. Grid lines and chalk dust appear behind the text. Drawing ticks sit in the margins.
- Page: paper size, orientation, scale and margins.
- Text: font, text size and line spacing; whether the file name is the title, whether the properties show below it, and PDF bookmarks from the headings. "Labels in English" prints callout titles (Problem, Solution, Proof…) and the other words the app adds in English even when the app is in Chinese, for a class taught in English.
- With File name as a title on, a matching opening heading stands in for the file name. If `Experiment.md` starts with `# Experiment`, the preview and PDF show the heading once. Turn off Merge matching titles under Text to print both. The PDF and editor preferences are independent.
- Footnotes appear at the bottom of the page that cites them, once per page. To use endnotes, turn on Collect footnotes at the end of the document under Text.
- Header and footer: `{title}` the file name, `{page}` the page, `{pages}` the number of pages, `{date}` the date, split into left, middle and right by `|`.
- Page breaks: before each `#` or `##` heading, and at `---` rules. A line with only `\newpage` or `\pagebreak` always starts a new page. In Live Preview, move the cursor off the line to see a small “Page break” label. Click the label to edit the mark.
- Extra CSS: CSS of your own.

Click Export…, choose a location and save. Saving the PDF either inside or outside the sandbox completes the "Export a note" exercise. PDFs saved inside the sandbox are deleted along with the samples when you leave.

The options are remembered for next time. When the step, unit, chemistry or code checks still find errors or warnings in the note, the dialog says so at the top; Show Problems opens the [problems panel](08-checking.md#the-problems-panel), or export it as it is. Math, callouts, footnotes, pictures and plots are typeset in the PDF, and `%%comments%%` are left out.

For a PDF typeset by LaTeX, use [Export to LaTeX and Build PDF](14-latex.md#exporting-a-note-to-latex).

## Handing in homework

Turn on "Homework mode" in the Homework section of the Export to PDF dialog to make a PDF for Gradescope:

- Each problem starts a page. "A problem starts at" chooses how problems are found: automatically (by `##` headings if the note has them, else by `[!problem]` and `[!exercise]` callouts), each `##` heading, each problem callout, or each `#` heading. A heading right above a problem callout goes onto the callout's page. The first problem stays on page 1 when only the title and the cover come before it.
- "Name and course" prints the name, course, assignment and date at the top of page 1, on a cover page of their own, or not at all. They are read from the front matter: `name` (or `student`, `author`), `course` (or `class`), `assignment` (or `homework`, `hw`), `due` (or `date`); without an assignment, the file name is used. When the front matter gives no name, type it in the dialog once and it is remembered. The printed labels are in English.
- Above the preview, a table shows the pages of each problem as they come out. After the export, the same table comes up: Gradescope asks you to select the pages of each question once the PDF is uploaded, so select them as it says. Copy puts the table on the clipboard as text.

To find the pages, the export puts an invisible link at the start of each problem, reads where Chromium printed it, and takes it out again before the PDF is saved: the PDF handed in has none of them.

## The PDF toolbox

The toolbox puts pages of PDFs and pictures together, in a tab of its own. Open it with File > PDF Toolbox…, the Edit pages button in a PDF's toolbar (with that PDF in it), or Open in PDF Toolbox when you right-click a PDF or a picture in the file tree.

- Add files: Add files…, or drag PDFs and pictures from the file tree or the desktop to where they should go among the pages.
- Choose pages by clicking; Shift-click chooses a run, Cmd/Ctrl-click adds or takes away one; Cmd/Ctrl+A chooses all. The arrow keys go from page to page, and Alt+arrow moves the chosen pages along.
- Drag pages into order. Turn left and Turn right turn the chosen pages; the bin or Delete deletes them; Blank page puts a blank page of the same size after them. The undo button or Cmd/Ctrl+Z takes back a step.
- Save as PDF… writes all the pages as one PDF: merging is adding files and saving. Save chosen… writes only the chosen pages. Split… writes a file per page, per so many pages, or per range such as `1-3, 4-6, 7-` into a folder you pick; a name that is taken there gets a number, so nothing is replaced.
- Suggest from PDF checks each file’s first page against the source PDF’s bookmarks, then contents entries in the first ten pages (internal links or dotted lines), then prominent text on that page. Review the sources and uncheck guesses before applying. Manual names are kept. This uses local text, with no OCR for pictures.
- Use Naming rule to combine a prefix or suffix with page numbers or a sequence. Choose the starting number, minimum digits and separator, then Apply. Manual names are kept by default. Paste names takes one line per file. Blank or missing lines preserve their names. Remove extra lines before applying.
- In Split…, edit the file names before saving. Click a thumbnail to check the pages. Tab or Enter moves to the next name. Leave off .pdf. Fix any highlighted names or choose Number duplicates. You can check any changes for existing files before saving.
- Pictures, such as photos of handwritten work from a phone, are turned upright by the orientation the camera wrote, made smaller if very large, and put on Letter or A4 with a small margin, or on a page of their own shape (Pictures on). Scan look makes them grey with whiter paper and darker writing. iPhone HEIC photos are converted on macOS; on Windows and Linux, export them as JPEG first.
- To keep just one problem from a photo, [crop the picture in your note](05-links.md#editing-a-picture), turn on the same **Scan look** and save a PNG.
- The files you started from are never changed, unless you save over one yourself. An encrypted PDF cannot be added; save a copy without the password first.
