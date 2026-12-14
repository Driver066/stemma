# PDF

## Reading PDFs

Click a PDF in the file tree to open it in a tab.

- Cmd/Ctrl+F searches its text.
- Type a page number in the toolbar to go there; the toolbar zooms too. The status bar at the bottom also shows the page and the zoom; click "Page 3 of 12" there to type a page to go to as well.
- Web links in the PDF open in the built-in browser; links inside the document (such as its contents) go to their page.
- Drag the PDF's tab beside a note to write on the left and read on the right.
- The PDF's bookmarks show in the Outline view of the left sidebar, with their pages: click one to go there, see [Outline](16-organizing.md#notebooks-and-pdfs). You can add, rename, move and delete bookmarks there and save them into the PDF, see [Editing a PDF's bookmarks](16-organizing.md#editing-a-pdfs-bookmarks).
- The half-dark Invert colors button at the right of the toolbar turns white paper dark and black text light, colors keeping their hue. Only what is shown changes: marks work as before, exports and printing are not affected, and previews of PDF pages from links follow the setting below. With "Invert PDFs in the dark look" on under Settings > Appearance, PDFs open inverted while the app is dark.
- The Read math button in the toolbar: drag a box on a page, and the math in it is drawn again sharply and [recognized as LaTeX](03-math.md#recognizing-math-in-pictures), to go into the note beside it once you have checked it. Esc stops picking.

## Marking PDFs

The toolbar has a highlighter and a pen:

- Drag the highlighter over text to highlight it; draw freely with the pen.
- Marks are saved in the PDF file, so other PDF readers show them too.
- Click a mark to select it, then press the bin to delete it or drag it to move it. With the pen, a stroke begun on a mark already there draws a new stroke rather than selecting or moving that mark.

## Exporting a note to PDF

Open a note and choose File > Export to PDF…. The dialog shows the pages as you change its options:

- paper size, orientation, scale and margins;
- font, text size and line spacing, and CSS of your own;
- headers and footers: `{title}` the file name, `{page}` the page, `{pages}` the number of pages, `{date}` the date, split into left, middle and right by `|`;
- new pages at `---` rules (a line with only `\newpage` always starts one);
- PDF bookmarks from the headings;
- whether the file name is the title, and whether the properties show below it.

The options are remembered for next time. When the step, unit, chemistry or code checks still find errors or warnings in the note, the dialog says so at the top; Show Problems opens the [problems panel](08-checking.md#the-problems-panel), or export it as it is. Math, callouts, footnotes, pictures and plots are typeset in the PDF, and `%%comments%%` are left out.

For a PDF typeset by LaTeX, use [Export to LaTeX and Build PDF](14-latex.md#exporting-a-note-to-latex).
