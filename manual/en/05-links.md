# Links and pictures

## Wiki links

`[[note name]]` links to another note, as in Obsidian:

| Written | Means |
| --- | --- |
| `[[Newton's laws]]` | A link to the note |
| `[[Newton's laws#Second law]]` | A link to a section of it |
| `[[Newton's laws#^block-id]]` | A link to a block (block ids are in [Obsidian syntax](06-obsidian-syntax.md)) |
| `[[Newton's laws\|shown text]]` | Other text to show |
| `[[A note not yet written]]` | Following it makes the note |

- Type `[[` and part of a name, then press Enter to insert the highlighted file name. After a note name, type `#` for sections and custom anchors or `#^` for block ids.
- The file list omits the current note. Type `[[#` for its sections or `[[#^` for its block ids, as in `[[#^third-law]]`.
- With a Chinese input method, `【【` becomes `[[`, and `】】` leaves the link.
- Markdown links such as `[text](path.md)` can be followed too.
- When a note is renamed or moved (in the file tree, or by changing the title above it), the links to it are updated. Turn off Update links when a file moves under Settings > General > Files and links if you do not want that.

While editing, right-click a link and choose **Remove Link** to keep its label without the destination. For example, `[[Newton's laws|Second law]]` becomes “Second law” and `[**paper**](paper.pdf)` keeps “paper” in bold. Only this occurrence changes. The file, other links and any shared reference definition stay intact. This action is unavailable for images and embeds. Press Cmd/Ctrl+Z to undo.

## Custom anchors

Give a paragraph a stable link even if you change its heading later. Click in the paragraph, then choose **Insert > Insert Anchor** on the format bar or the right-click menu. Type over the selected name and press Tab to return to the text. You can also search for **Insert Anchor** in the command palette or choose **Markdown > Text Style > Insert Anchor**.

The result is an empty anchor above the paragraph, as in a GitHub README.

```md
[Try the exercise](#instructor-trial)

<a id="instructor-trial"></a>

Start with a fictional submission.
```

Live preview shows a small colored `#instructor-trial` label. Click it to edit the tag. Hold Cmd/Ctrl and hover over the link to preview the text below the label. Click the link to jump there.

From another note, use `[Try the exercise](README.md#instructor-trial)` or `[[README#instructor-trial]]`. Stemma also reads `<a name="instructor-trial"></a>`. Match the case of the name and use a unique name in each note. Keep examples in backticks so they stay examples.

## Following links, back and forward

As in Obsidian:

| Do | Opens in |
| --- | --- |
| Click a link in live preview | The same tab, in place of the note you were reading |
| Cmd+click a link in live preview | A new tab |
| Cmd+click a link in a source mode (a plain click places the cursor) | The same tab |
| Cmd+Opt+click a link in a source mode | A new tab |
| Click a link with the middle mouse button | A new tab |
| Right-click a link > Open Link / Open Link in New Tab | The same tab / a new tab |

If the file is open in another tab already, that tab comes to the front instead of a second copy.

You can always go back:

- Cmd+Opt+Left goes back and Cmd+Opt+Right goes forward (Ctrl+Alt+Left / Right on Windows and Linux); so do the ‹ › at the left end of the tab bar and the side buttons of a mouse. The menu has them under View > Back / Forward.
- Each tab has a history of its own. Going back shows the file you came from where you were in it: the same cursor and the same part of the page.
- What counts as a jump: following a link (in a preview too), going between a footnote number and its footnote, F12 to a definition in code, and going to a place from the search box, the Outline, Links, Formulas and Functions tabs or the output panel, and opening a file from the file tree.
- After a jump to another tab (the file was open already, or Cmd+click opened a new tab), going back there brings the first tab to the front again.
- The history lasts while the app runs; closing a tab drops its history.
- With a browser tab in front, the same keys go back and forward in the browser.

## Go to Last Edit

After reading a PDF, checking other notes and using the calculator, press **Cmd+Shift+Backspace** (**Ctrl+Shift+Backspace** on Windows and Linux) to pick up where you left off. The line lights up briefly. Press again to visit earlier edits.

You can also choose View > Go to Last Edit, right-click the Back arrow ‹ on the tab bar or search the command palette for “last edit”.

- This works in notes, code, LaTeX, text files and notebook cells. Consecutive edits in a paragraph leave one stop at the last cursor position. Pasting, deleting, commenting code and inserting pictures or tables count too. After resizing a picture or checking off a task, you return to its line.
- Moving the cursor, scrolling, searching, following links and working in a draft leave no stops. Inserting the draft into a note counts as editing the note. Autosave, formatting on save and automatic table alignment leave no stops.
- Each window remembers up to 100 places. Closing a tab leaves its edits in the list. Renaming or moving a file in Stemma updates its path. The list stays in memory until you change folders or close the window.

## Previews on hover

Hold Cmd/Ctrl and rest the mouse on a link to see the note, or the section, it leads to. Preview links under Settings > General can show it when the mouse rests there, or never.

The file tree follows the same setting. If you choose hover alone, rest the mouse on a file name to preview its contents. File tabs still require Cmd/Ctrl. Turning off Preview links also turns off both file previews.

In a table, you can preview wiki links and Markdown links to workspace files without clicking into the cell. For example, hold Cmd/Ctrl over “practice table” in `[[Table practice|practice table]]` to preview the note “Table practice”.

- Click text in the preview to edit it there; changes are saved to that note. The preview then stays until you click outside it or press Esc.
- Links in a preview can be previewed too, one over the other.
- With Cmd/Ctrl held, hover over a raised number to read the footnote. Hover over the number at the start of the footnote to see the line that first cites it.

A link to a file that is not a note previews the file itself:

| Link to | The preview shows |
| --- | --- |
| A PDF | Scroll through the whole PDF from page 1 or start at a specific page with `[[slides.pdf#page=3]]`. Use `#pages=2-5` or `#page=2-5` for pages 2 through 5 only, or `#pages=2-2` for page 2 alone. Click the title to open the PDF at the linked starting page. |
| A structure file (.cdxml, .cdx, .mol, .ket and others) | The structure, drawn |
| Code and text files (.py, .java, .c, .cpp, .tex, .txt, .json, .csv, .html and others) | Source with line numbers and highlighting for recognized languages. Click to edit in place. `[[Lengths.java#Lengths.twice(double)]]` selects a Java overload by parameter type. `[[hw.py#area]]` shows only the function `area` (a method is `Class.method`), and `[[hw.py#L10-L20]]` only lines 10 to 20; the title opens the file there |
| A Jupyter notebook | The cells and their outputs, plots too. `#cell=3` shows only the third cell, and `#name` the cell that defines that function |
| A picture | The picture |

Other files, such as archives and videos, show only their name; the title opens them.

## Web links

`[text](https://...)` and addresses written out show as links. In Live Preview a click opens them; in the other modes Cmd/Ctrl+click. They open in the built-in [browser](17-browser.md), or in the system's browser if Open web links in Stemma is off under Settings > Browser.

## Pictures

| Written | Shows |
| --- | --- |
| `![[picture.png]]` | The picture in the note |
| `![[picture.png\|300]]` | 300 pixels wide |
| `![caption\|300](attachments/picture.png)` | The Markdown way, with a width too |
| `![](https://...)` | A picture from the web |

- Paste a screenshot (Cmd/Ctrl+V): the picture is saved in the attachment folder and linked.
- Drag a picture from Finder or your system file manager into a note to save and embed it. To embed an existing picture by dragging it from the file tree, turn off **Drag files to open tabs and splits** under Settings > General > Files and links.
- Where attachments go is set in `.obsidian/app.json`, the setting Obsidian reads; without it they go at the top of the folder, as in Obsidian.
- Click a picture in the file tree to open it in a tab of its own.
- Resizing: in Live Preview, point at a picture and drag the blue corner at its bottom right; the width shows beside it. When you let go, the width is written into the source the way Obsidian writes it: `![[picture.png|240]]`, `![caption|240](attachments/picture.png)`. A width (and height) already there is replaced, and a caption kept. Structures and [drawings](22-drawing.md) resize the same way. Cmd/Ctrl+Z undoes it.

## Editing a picture

To keep just one problem from a page, right-click a local PNG or JPEG displayed in an editable Markdown note and choose **Edit Image…**. Dragging the blue corner in the note still changes only the display width.

1. Drag a box on the left. Drag inside the box to move it or use the handles to resize it. The arrow keys move the box and Shift + arrows resize it. Click **Whole image** to start a new selection.
2. **Turn left** and **Turn right** rotate the picture and the box together by 90°. For a photo of a page, try **Scan look**. As in the [PDF toolbox](15-pdf.md#the-pdf-toolbox), it removes colour and increases contrast. Click **Show original** to check faint pencil marks, then click it again to return to the preview.
3. Choose **Save copy and replace here**. Stemma saves the selection as a PNG in the attachment folder and updates just this link. The original and other references stay intact. The link keeps its wiki or Markdown syntax, caption and specified width. If the aspect ratio changes, Stemma drops any explicit height to avoid stretching the picture.

Press Esc to cancel. After saving, Cmd/Ctrl+Z in the note restores the old link and leaves the copy in the attachment folder. To get just the formula, click [Recognize math in selection](03-math.md#recognizing-text-and-math-in-pictures) without saving a copy.

## The links panel

The Links view of the left sidebar (or View > Links) lists, for the note in front:

- **Linked mentions** (backlinks): the notes that link to it;
- **Outgoing links**: the files it links to;
- **Unlinked mentions**: notes that name it without a link.

Hold Cmd/Ctrl over a file name in any of these groups to preview the file beside the panel. Click the preview title to open it. Under Settings > General, Preview links lets you preview on hover alone or turn previews off here too.

Each place reads as the note does: math typeset, bold and highlights shown, links as their text, and the link to the note in front (or the mention of its name) marked in blue. Clicking a place opens that note with the link selected.

- **Search**: the box at the top keeps only the places that have its words; when a note's name has them, all of that note stays. The words found are marked in orange; Esc clears the box.
- **Fold by note**: the arrow left of each note's name folds or unfolds its places; the double arrow at the top right of the panel folds or unfolds them all, and is remembered.
- **Show more context**: the quote button at the top right shows each place's whole paragraph (up to 4 lines either way) in place of its line, with lists, callouts and display math as they are. Click it again for single lines.
- A note that already links to the note in front still lists, under Unlinked mentions, the places where it names it without a link. The name inside math or code does not count.
