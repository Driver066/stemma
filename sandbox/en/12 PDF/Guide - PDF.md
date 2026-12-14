## Reading PDFs

Click `sample.pdf` in the file tree to open it in a tab.

> [!example] Try it
> 1. Press Cmd/Ctrl+F to search the PDF, for example for "momentum".
> 2. Type a page number in the toolbar's page field to go there. The status bar at the bottom shows the page, how many there are and the zoom too; click the page there, type a number and press Return to go there as well.
> 3. Web links in a PDF open in the built-in browser, and links inside it, such as the contents, go to their page.
> 4. Mark some words with the highlighter on the toolbar, or draw with the pen: the changes are saved back into the PDF. Write a few more strokes over what you just wrote: a stroke begun on a mark is a new stroke too. Click a mark to select it, and press the bin button to delete it.
> 5. Drag the PDF's tab beside a note to read and write side by side. Drag a file from the file tree onto the tab bar at the top and it opens in a new tab there; dropped into the text of a note, it is linked instead.
> 6. Press the half-dark Invert colors button at the right of the toolbar: white paper turns dark and black text light, easier on the eyes at night. The highlighter and pen work as before, and exports and printing are not affected. With "Invert PDFs in the dark look" on under Settings > Appearance, PDFs open inverted while the app is dark.
> 7. Show View > Outline: it lists the PDF's bookmarks with their pages. Click "2. Energy" to go to page 3, and scroll the PDF to see the highlighted bookmark follow. Hold Cmd/Ctrl with the mouse on "Conservation of momentum": the page it leads to shows on the right, and a click on the preview's title goes there.
> 8. Click the pencil in the outline's title to edit the bookmarks: double-click "Contents" and rename it, select "Conservation of momentum" and press Shift+Tab to bring it up a level, go to page 4 and press the bookmark-with-a-plus button to add one there, then press Save to PDF. Close the PDF and open it again: the new bookmarks are in the file. (Cmd/Ctrl+Z undoes a step while editing; Cancel leaves the file alone.)

## Exporting a note to PDF

Open any note and choose File > Export to PDF…. The dialog shows a live preview of the pages while you choose:

- the paper size, orientation, scale and margins;
- the font, text size and line height, and CSS of your own;
- a header and footer: `{title}` for the file name, `{page}` the page, `{pages}` the number of pages, `{date}` the date, with `|` between left, center and right;
- where pages break (see Page break marks below), and PDF bookmarks from the headings;
- whether the file name is printed as a title, and the properties under it.

## Page break marks

With Page breaks set to Only where marked, the PDF starts a new page only where you mark one, besides when a page is full. Any of these on a line of its own is a mark:

- `\newpage`
- `\pagebreak`
- Obsidian's `<div style="page-break-after: always;"></div>`

These marks break the page whichever Page breaks choice you make; the other two choices also break before each # heading (or each # and ## heading).

Tick A --- line starts a new page, and a `---` rule on a line of its own breaks the page too, without drawing the rule in the PDF. Leave a blank line before `---`, or it turns the line above into a ## heading.

A `\newpage` in a code block, or with other text on its line, is not a mark. [[Export sample]] has a `\newpage` before Problem 2, so Problem 2 starts on a new page.

Try it on [[Export sample]], or on [[Export practice]] in folder 11.
