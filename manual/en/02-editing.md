# Editing notes

Notes are `.md` files, written as in Obsidian.

In a [notebook Markdown cell](12-notebooks.md#editing-markdown-cells), click text to edit it in Live Preview and press Esc for command mode. Pasted pictures stay in that cell in the `.ipynb` file. The [view button](12-notebooks.md#notebook-views) changes the whole notebook.

## Editing and reading modes

The mode button at the top right of a note's tab bar switches that tab to another mode for now; which mode notes open in is chosen under Settings > Editor.

1. **Live Preview**: formatted as you type; markers such as `**` and `#` hide when the cursor is elsewhere, math and tables show typeset, and tables are edited right in their cells.
2. **Live Preview with Markers**: formatted, with the markers always visible.
3. **Source with Highlighting**: the raw text with syntax colors.
4. **Plain Source**: the raw text with no styling.

For reading, choose one of the three modes with a lock on the mode button.

- **Reading View** uses the same layout as Live Preview. Selecting text keeps markers hidden and formulas and tables typeset. Click anywhere on a foldable callout's title line to open or close it. You can try a plot's sliders without saving the new values.
- **Read-Only Source with Highlighting** shows the Markdown exactly as written, with syntax colors.
- **Read-Only Plain Source** shows the same text without syntax colors.

You can search, select and copy in all three. The title, task boxes and table cells stay read-only. The lock applies to this tab. Edits made in another view still appear here. To write again, choose an editing mode.

Click a link to follow it in Live Preview or Reading View. In other modes hold Cmd/Ctrl and click.

To show a literal backtick or asterisk in prose, put a backslash before it. For example, type `` Ctrl+Shift+\` `` so the shortcut’s backtick won’t pair with the one before a command. Live Preview shows the backslash when the cursor is next to the symbol and hides it when you move away. Backslashes in inline code and code blocks stay visible.

## Study tape and erasers

Cover an answer to test yourself. For example, hide “borrow” in “May I borrow this book?” and say the whole sentence aloud.

1. Click **Study Tape** at the right of a Markdown note’s tab bar. Drag across the answer and release. Keep dragging over other answers to add more strips. Line breaks split a strip. The tool skips code, math, links and tables. Press Esc or click the active tool again to return to editing.
2. In Live Preview or Reading View, click a strip to reveal the answer and click again to cover it. Use the eye button to **Reveal All Tapes** or **Cover All Tapes**. Revealing answers affects only this tab and leaves the file unchanged. Reopening the note covers the answers again.
3. Click **Study Tape** to show **Tape Eraser**. Drag across several strips and release to remove them together, keeping the words and their formatting.
4. While editing, click **Formatting Eraser** just left of the divider in the tab bar. Drag across the styles you want to clear. A dashed outline shows the entire affected text, even when a style continues onto another line. Release to apply, press Esc during a stroke to cancel, or press Cmd/Ctrl+Z afterward to undo the whole stroke.

The eraser removes bold, italics, highlights, underlining, strikethrough, text and background colors, and simple HTML styles such as `<b>` and `<mark>`. In Live Preview, tables temporarily appear as editable rows so you can sweep just the text in one cell. Press Esc to exit the tool.

Sweeping `[**paper**](paper.pdf)` leaves a working `[paper](paper.pdf)` link. To keep the label and remove the destination, right-click and choose **[Remove Link](05-links.md#wiki-links)**. The eraser preserves study tape, code and math. To strip inline code backticks, select the code and choose **Clear Formatting** from the context menu.

The note stores the tape as `%%tape%%borrow%%/tape%%`. Edit the word between the markers in source mode. Answers remain accessible when copying or exporting. Never rely on tape to conceal sensitive information.

Tape follows the palette and light or dark appearance. Stemma keeps its yellow tape. Other palettes use their accent color. Changing the theme leaves the note and tape positions intact.

In Live Preview, drag the same tape tool over an embedded workspace picture to cover a rectangle. Try embedding one picture twice. Each copy keeps its own covers as relative coordinates in the note. Resizing the picture preserves their positions. The eye, eraser, undo and redo apply to picture tape too. Click a cover to peek in Live Preview or Reading View.

Right-click the picture and choose **Image tape…** for a larger workspace. Zoom in and use the hand to pan. Drag an existing cover to move it or pull a handle to resize it. Save commits all changes together. The original image stays intact.

## Make cards from notes

Select text in a Markdown note and click the stacked cards in the tab bar to add it to the front. You can also right-click and choose Add selection to card back. Try sending “take temporarily” to the back first and “borrow” to the front next. Both selections go into one draft and the note stays unchanged.

- Open View > Study cards. On the Create tab, Add selection works for either side. Each addition starts a new paragraph. Swap front and back reverses the order. Images selected from different folders keep their original targets. Preview and review also show embedded drawings and chemical structures.
- Both sides, sentences, explanations and alternative answers use the same live Markdown editor as a note. Move the cursor away from headings, lists or math to see the result. Preview shows both sides together. Choose a deck and click Create card. Choose One side to rate a passage directly.
- With Fill blanks, edit the sentence first. Select a word and click Make blank. Repeat to add more blanks. The underlined text stays editable. Use the cross beside a blank to restore the original text. The back can hold an explanation or stay empty. Answers are checked individually and the card gets one rating.
- Recall meaning uses a word on the front and its definition on the back. Click Add alternative once per additional answer. Each blank can also have its own alternatives. Put “borrow” and “take on loan” in separate fields to accept either answer. A semicolon within a field stays part of the answer. Enter the words as they appear, without Markdown formatting. Checking ignores case and surrounding spaces.

- Choose **Choice** and enter a question. Select Single answer or Multiple answers, enter each option and mark the correct ones. Add an optional explanation. During review, select your answers and click Check answers. An extra or missed choice counts as a mistake.
- Choose **Image occlusion**, paste or choose an image, and drag covers over the answers. Or right-click a covered picture in your note and choose **Create image occlusion card…**. The card starts with a separate copy of the covers and keeps using the same image file. You can also start from a [PDF region](15-pdf.md). Use Expand editor for small details. Add notes below if helpful.
- Click individual covers to reveal or hide them. Opening the last one brings up the explanation and four rating buttons automatically, even from an enlarged image. Use Show answer at any point to reveal everything at once. Rate the whole picture once. All card types share the same decks, practice modes, forecast and review schedule.

## Decks and reviews

To bring in an Anki deck, export an **.apkg** with media. Click **Import Anki deck…** beside deck settings. Check the counts and confirm. Names such as `Science::Motion` stay together in the deck list. Matching decks receive new cards. Importing the same cards again skips them and keeps your progress.

Basic, reversed and cloze cards import with a fresh schedule. Hints and typed answers appear on the back. Stemma converts common HTML formatting to Markdown and saves PNG, JPEG, WebP and GIF files with your attachments. Review history, scripts, custom styling and audio stay in Anki. Check cards with custom templates after import. For large decks, export smaller subdecks (up to 256 MB per package including expanded contents, 50,000 cards).

Choose a deck from the list at the top. Use the plus button to add a deck and the settings button to rename it, adjust the daily limit or delete an empty deck. Each deck starts with a limit of 10 new cards per day. Set it to 0 for reviews only. In Library, search either side, edit a card, move it to another deck or delete it. Cards and progress stay in Stemma’s local profile under the workspace path. Copying the note or changing that path does not transfer them. Save the draft before leaving the workspace.

Choose Review in the Study cards sidebar. Start, Free practice and Difficult cards open in a Card review tab. You can switch to a note and return to your unfinished answer. To keep the note in view, click the small sidebar icon beside the activity. Click ⓘ beside Daily review, Difficult cards or Next 7 days for details. Press Esc to close the explanation.

1. Daily review offers due cards before new ones. Recall the answer, then choose Show answer or Check answers. Rate your recall with Again, Hard, Good or Easy. Each shows the expected interval. FSRS schedules the next review from your rating. A card due in a few minutes appears again when its time comes.
2. Free practice shuffles the current deck and leaves review dates unchanged. Incorrect answers and Again or Hard ratings add a card to Difficult cards. A successful recall rated Good or Easy removes it.
3. Difficult cards focuses on cards in this deck that need more work. Practicing them also leaves review dates unchanged.
4. Next 7 days counts scheduled cards starting tomorrow in local time. New learning and subsequent ratings change the forecast.

## Title and properties

- Show the title above a note under Settings > Editor displays the file name above the text. In editing mode, click into the file name, change it and press Enter to rename the file.
- Merge matching titles is on by default. If `Experiment.md` starts with `# Experiment`, only the heading appears. Properties and blank lines at the top do not affect the match. Editing the heading changes only the note. Right-click the tab and choose Rename… to change the file name. Turn off merging to always show the file name.
- What is between the `---` lines at the start of a file is its properties (YAML), shown as a table in Live Preview.

## Dragging blocks

In both live modes, point at a part of a note: a handle of six dots shows to its left. Drag it up or down; a blue line shows where it will go, and letting go moves it there.

- These move as one block: paragraphs, headings, whole lists, quotes and callouts, code blocks, display math and tables. A blank line is kept before and after them.
- An item of a list moves with the items indented under it, to a place between the items of any list, and takes the indentation of its new place. Where more than one depth is possible at one height (the end of a sublist and the next item of the list around it), where the pointer is from left to right picks the depth, and the blue line starts there.
- Numbered lists are numbered again from the number they started with, both the one an item left and the one it joined.
- Escape stops a drag. A move is one step to undo (Cmd/Ctrl+Z).

## The format bar

The narrow bar to the right of a note has buttons for formatting, math, Greek letters, symbols and matrices. Select text and press Bold to make it bold; with the cursor in math, a Greek letter or a matrix goes into the math. `.tex` files have a set of buttons of their own. Turn off Show the format bar under Settings > Editor if you do not want it.

- Select text and click Underline, or choose Text Superscript, Text Subscript, Small Text or Keyboard Key in More Formatting. Repeat to undo the style. With no selection, type between the tags and press Tab to leave them.
- For H₂O, select the 2 and choose More Formatting > Text Subscript. In a formula use Common Math > Subscript.
- Insert offers tables, code blocks, dividers, line breaks, footnotes, inline footnotes, block IDs, [custom anchors](05-links.md#custom-anchors) and drawings. Lists offers bulleted, numbered and task lists.
- Choose Background Color from the context menu or Markdown > Format, or add it to the bar in settings. Text and background colors can be changed or removed independently. More Formatting > Clear Formatting removes both colors and text styles.

### Customizing the format bar

Settings > Editor > Format bar > Format bar buttons sets which buttons the bar has and in which order, one set for notes and one for LaTeX (switch at the top):

- To reorder, drag a row, or use the arrows at its right.
- To take a button off, press the × of its row, or right-click the button on the bar and choose Remove from the Format Bar.
- In Available buttons, choose a category or search for a name or syntax such as `<sub>` or `\alpha`. Click + to append a menu or an individual command. The choices include custom callouts, background colors and New Drawing.
- Add a divider line puts a line at the end; drag it where you want it.
- Restore the default buttons brings the bar back as it came. Right-click the bar and choose Customize the Format Bar… to come here.

## The Markdown menu

While a note is in front, the menu bar has a Markdown menu (clicking Markdown in the status bar opens it too): heading levels, lists, quotes, callouts, code blocks, tables, math and the editing modes.

## The context menu

- Right-click a wiki link to copy it, open it beside the note or find its file in the sidebar. Right-click a local picture in a note to copy it, recognize text and math or open it in a new tab. For a PNG or JPEG in an editable note, choose [Edit Image…](05-links.md#editing-a-picture) to crop, turn or recognize math in a selection.
- Right-click math to copy LaTeX or an image, or send it to the calculator or plot draft. Check the calculator input before running it. Complex LaTeX may need editing. For chemistry, choose a molar mass to copy it or balance an unbalanced equation when a solution is available.
- Check a code block or send it to the code draft. Code in the same language goes after the existing code. Right-click the margin or open View to toggle focus mode and typewriter scrolling.
- Right-click a formula in the sidebar to calculate or plot it, a constant to copy its value with or without units, a variable to copy its definition or send it to the calculator, or a function to copy its signature, see its documentation or insert a call. Right-click a problem to jump to it, copy the message or ignore a grammar rule where available. Right-click a draft tab to save or clear it.
- Right-click a search result or an entry in the links panel to open it in a new tab, open it beside the current note or find its file in the sidebar.

Right-click in the editor and the menu offers what fits the place you clicked: first what belongs to the spot (a link, math, a code block, a table, a name in code), then formatting, then Cut, Copy and Paste. A right-click outside the selection first moves the cursor there; a right-click inside the selection keeps it.

| Right-click on | Adds |
| --- | --- |
| Selected text | Bold (Cmd/Ctrl+B), Italic (Cmd/Ctrl+I), Underline, More Formatting, Text Color, Background Color, Strikethrough, Highlight, Inline Code, Inline Math, Comment, Clear Formatting; Remove Bold when it is bold already |
| A line of text | Paragraph turns it into a heading, list, task or quote; Insert adds links, footnotes, tables, callouts, a divider, code and math blocks, templates |
| Math | Work Out Result, Significant Figures in This Note, Symbolic Math, Plot Math |
| A table cell | Table: insert, delete and move rows and columns, align them |
| A [supported code block](11-running-code.md#code-blocks-in-notes) | Run or check this block, toggle a comment, look up a name |
| A wiki or Markdown link | Open Link, Open Link in New Tab, Remove Link (while editing) |
| An English word or English selected | Look Up “…” and Synonyms of “…”; Read Aloud From Here, or Read Selection Aloud with a selection (see [Dictionary and synonyms](#dictionary-and-synonyms) and [Reading aloud to proofread](#reading-aloud-to-proofread)) |
| An English word marked for spelling or grammar | Its suggestions first, then Add "…" to Dictionary or Turn Off Suggestions Like This (see [English spelling and grammar](08-checking.md#english-spelling-and-grammar)) |
| The space beside the text | Switch between Readable Line Length and the other width, change the editing mode, line numbers, the format bar |

At full width there is no space beside the text; the same choices are under View at the bottom of the text's menu.

In Python, Java, C and C++ files, right-click to look up a name, run the file, toggle comments or format the file. Python also has Run Line in Python and Run Selection in Python. Look Up resolves Python aliases such as `np` to the module name `numpy`. In Java, send the line or selection to JShell. C and C++ have Switch Header/Source. In LaTeX files the menu has texdoc, Build PDF, Show Line in PDF, text formatting and Toggle Comment.

## Text color

Select text and pick a color with the Text Color button of the format bar, Text Color in the context menu, or Markdown > Format > Text Color: red, orange, yellow, green, blue, purple, pink or gray. The note holds `<span style="color: var(--color-red)">text</span>`.

- The colors use the same variable names as Obsidian and have a shade for each look. A [PDF](15-pdf.md) uses the colors for the paper you choose. LaTeX uses the light shades.
- To take a color away, put the cursor in the colored text (nothing selected), or select the part to clear, and choose Remove Text Color in the context menu. It shows only where there is a color to remove; Remove Color in the Text Color submenu, the format bar and the Markdown menu does the same. With only part of a colored stretch selected, only that part loses its color and the rest keeps it.
- Clear Formatting takes away the colors of the selected text too.
- Picking the color text already has takes the color away as well; another color replaces it.
- With the cursor in colored text and nothing selected, the whole colored stretch changes.

## Centering

Markdown cannot center by itself. As on GitHub, Stemma centers what is between `<div align="center">` and `</div>` on lines of their own, with Markdown as usual inside, such as pictures, math and bold:

```
<div align="center">

![[picture.png]]

</div>
```

- Cmd/Ctrl+Shift+C, Paragraph > Center in the context menu, or Paragraph and Heading > Center on the format bar puts the two tags around the paragraph the cursor is in, or the selected paragraphs; again takes them away. It works in quotes and callouts too.
- In live preview, a tag shows as a small "Centered" or "End of centered" while the cursor is not on its line.
- It is centered in an exported PDF as well, and exported to LaTeX as a `center` environment. `<p align="center">`, `<div style="text-align: center">` and `<center>` are read too.

## Pasting a web address makes a link

Select text in a note and paste a web address (starting with `https://`, `http://` or `mailto:`): the text becomes the link `[text](address)`. With nothing selected, over an address, or in code and math, it is pasted as it is.

## Brackets and quotes

Typing `(`, `[` or `{` in a note adds the closing bracket. Quotes are different:

- In text, `'` and `"` come alone by default, since a `'` in prose is mostly an apostrophe, as in don't. To have the closing quote added, turn on Close quotes in text under Settings > Editor; even then, a quote right after a formula, as in `$U$'s`, comes alone.
- In math they always come alone: `'` is a prime, so `f''` types as it reads. LaTeX files never close quotes either.
- Code blocks and inline code close quotes as code does.

## Several cursors and column selection

- Hold Opt (Alt on Windows and Linux) and drag: this selects a rectangle, a cursor or a selection on each line. It suits editing one column of a matrix or of `align`, or typing at the start of several lines at once. The crosshair (+) means you can drag to select a column. Holding Opt alone or with Cmd doesn’t add a cursor.
- Cmd+Opt+Up / Cmd+Opt+Down (Ctrl+Alt+Up and Down on Windows and Linux) adds a cursor at the same place on the line above or below.
- Cmd+D selects the next occurrence of the selected text, and again for the one after.
- With several cursors, the status bar shows how many; Esc goes back to one.

## Tables

Tables show as a grid in Live Preview, and you edit them right in their cells, as in Obsidian: click a cell and it becomes a small editor, while the other cells stay typeset.

- To start a table, type a header such as `| Quantity | Unit |` and press Enter at the end. Stemma adds the separator and an empty row, with the cursor in the first data cell. In a quote or callout, both new lines keep the `>` prefix.
- In Live Preview or Reading View, click the link text to follow it. A folder opens in the file tree. Cmd-click (Ctrl-click on Windows and Linux) or middle-click a file link to open it in a new tab. To edit the link in Live Preview, click the space beside it in the same cell.
- Math, links and bold in the cell show as they do in the note, with their source while the cursor is in them; snippets, completion, the format bar, the formula library and the right-click menu all work in a cell.
- What you type goes into the note at once, and Cmd+Z undoes it as in the note.
- Tab moves to the next cell (selecting its text) and lines up the columns; Shift+Tab goes back a cell. Tab in the last cell adds a row.
- Enter moves to the cell below, and in the last row adds a row; Shift+Enter breaks the line within the cell (written `<br>`).
- The arrow keys move to the next cell at either end of a cell's text, and Up and Down to the cell above or below; going up from the first row or down from the last leaves the table. Esc leaves it too, for the line below.
- When one empty quoted line separates two tables in a quote or callout, arrows at the edge enter the adjacent table. Press Esc in the upper table to type between them.
- On the line above a table, press ↓ anywhere or → at the end of the line to enter the top-left cell.
- On the line below, press ↑ to enter the first cell of the last row. Press ← at the start of the line to enter the bottom-right cell.
- A `|` typed in a cell is written `\|`, so that it does not split the cell; a `|` in math stays as it is. Plain text lines pasted into one cell are joined with spaces.
- To see a table's source, switch to Source mode (the editing mode button in the status bar). When the cursor gets into a table some other way, as from a search, its source shows too.
- Markdown > Table adds, deletes and moves rows and columns, and aligns them, also from inside a cell.
- The bar in `$|x|$` and in `[[note|alias]]` inside a table does not split the cell.
- Turn off Line up tables under Settings > Editor if you do not want the columns lined up.

### Selecting cells and aligning columns

- Drag across cells or Shift-click the opposite corner. Cmd-click (Ctrl-click on Windows and Linux) adds separate cells. Click a handle above or to the left for a column or row. Extend a range with Shift and the arrows. Esc edits the starting cell, then leaves the table.
- The toolbar names the columns that alignment affects, including headers and cells outside the selection. Reset removes the colons in the separator. Format Table Source only lines up spaces.
- B, I and H toggle bold, italic and highlighting. Delete clears contents without dropping rows or columns. Cmd+Z undoes the whole edit.
- Copy, cut and paste keep the grid shape when moving data to or from Excel. A single value fills the selection. Pasting several cells overwrites from the top left of one rectangle, adding rows and columns if needed. Stemma asks before replacing data outside your selection. Right-click to transpose on paste or copy as a Markdown table.
- To copy part of a column, drag over the cells, copy, then click the first destination cell and paste. An empty cell at the end clears the corresponding destination.

### Fill, sort and summarize

- Click + at the right or bottom to add a column or row. Drag a handle to move a column or body row. Select a column and click ↑ or ↓ to sort whole rows, keeping the heading fixed and blanks last.
- Drag the blue square at the bottom right of a cell down or right to copy. Select two or more numbers, labels or dates with a constant step to continue the pattern. Uneven steps repeat the selected block. Alt-drag always copies. Fill down continues to the bottom.
- Select multiple cells in one data row to see a single summary for that row. Other selections are summarized by column, excluding the header. The summary counts filled, empty and distinct values. Numeric selections also show sum, mean, minimum and maximum. Click a result to copy it. Summaries are temporary.

### Analyze readings and use Flash fill

- Select one column or part of it and click Analyze. The plot follows nonblank readings in row order. The dashed line is the mean. Click a result to copy it. Put a unit in the header, as in Period (s), or after a reading, as in 2520 ms. Summaries and sorting use the header unit or the first reading’s unit. Unknown or incompatible units prevent numeric analysis, as do bare numbers mixed with units without a header unit.
- Click the handle on the left of a row or select several cells across one data row, then click Analyze row. The plot follows the column letters from left to right, skipping blanks. Text in the first column serves as a row label. A selected number in that column counts as a reading. Bare numbers use the units in their column headings first, then the unit in the row label, such as Period (s). Incompatible units give counts only.
- The panel gives the median, sample variance and sample standard deviation. For independent repeated measurements, the type A standard uncertainty of the mean is $s/\sqrt{n}$, with $n-1$ in the denominator of the sample variance. Variance, deviation and uncertainty require two or more readings.
- Conditional formatting previews maxima, minima, above-mean values or duplicates. Highlight matches writes static `==…==` marks to the matching cells. Row and column analysis previews stay out of the file.
- Flash fill splits measurements into their original values and units, preserving precision. To extract numbers or delimited fields, enter an example in the column immediately to the right, select that target column and click Analyze. Check the preview before applying. Existing values are preserved.

### Fit a line to two columns

1. Drag across the same two or more consecutive readings in two columns. For separate columns, click the handle above one and Cmd-click (Windows and Linux, Ctrl-click) the other. Choose **Fit line**.
2. The left column is x. Use **Swap axes** to change it. Check the scatter plot, slope, intercept and $R^2$. For Current (mA) and Voltage (V), a slope of 0.1 V/mA gives 100 Ω. The columns can have different units. Each needs varying values in compatible units. Fill every selected cell. The header counts as row 1 in messages such as “Check B3”.
3. **Insert plot** puts an editable `plot local` block below the table. Keep it there with the same column headings. When the readings change, the old points remain until you click **Refresh from table**. A selection covering all data rows includes new rows on refresh. A partial selection keeps the same row numbers.

Refresh keeps any extra lines you added to the plot. If you edited its coordinates, insert a new plot to keep both versions. To disconnect a plot, remove the line starting with `% table-fit`.

## Find and replace

Cmd/Ctrl+F finds in the file in front. In [notebooks](12-notebooks.md#find-in-a-notebook) it starts in the current cell and can also search every cell and include outputs. The find bar can match case, whole words or a regular expression, and replace. To search many files, see [Organizing notes](16-organizing.md#search); to replace in many files, see [Replace in files](16-organizing.md#replace-in-files).

## Spaces between Chinese and English

Edit > Add Spaces Between Chinese and English (also in the Markdown menu) puts a space between Chinese and Latin letters or digits: 用Python算3次 becomes 用 Python 算 3 次.

- With text selected, only the selection changes; otherwise the whole note does. Right-clicking selected text offers it too, when the selection lacks such spaces.
- Words such as `100%`, `C++` and `C#` stay whole, and the space comes after them.
- Marks of bold, italic, highlight and strikethrough are stepped over, and the space goes outside them: 这是**bold**文字 becomes 这是 **bold** 文字.
- Code, math (`$...$`, `$$...$$`), link addresses, wikilinks, tags, HTML tags, comments and the properties at the top (front matter) are left as they are.
- One Cmd/Ctrl+Z takes all of it back.
- Turn on Space Chinese and English under Settings > General > Only when pressing Save. This adds spaces when you press Cmd/Ctrl+S. Automatic saves leave the text alone.

## Heading path

Once a note or LaTeX file is scrolled, a strip at the top of the editor shows the headings the top line is under, such as Chapter 2 › Forces › Friction, with their math typeset. Click a heading to go to it. Near a heading, while it is still in sight, the strip does not show. To do without it, turn off Show the heading path while scrolling in Settings > Editor.

## Focus mode

For long writing, focus mode leaves the part you are writing as it is and dims the rest of the file, so that the eye stays on it.

- Turn it on and off with View > Focus Mode, or Cmd+Opt+F. While it is on, the status bar says so, as in Focus: Block.
- **See the whole text briefly.** Hold the Focus button in the status bar to see the text, equations and figures at full brightness in the active pane. Release to return to the same spot. Other panes and windows are unchanged. With the button focused, you can also hold Space.
- Click Focus or press Cmd+Opt+Shift+F to cycle through the three units. The shortcut turns focus mode on first if it is off. To pick one directly, right-click Focus, press Shift+F10 on the button or choose View > Focus On.
  - **Line** highlights the cursor line.
  - **Block** (the default): a paragraph, a heading, a block of math (`$$ … $$`), a code block, a table, a whole callout or quote; in a list, the item at the cursor with the items indented under it.
  - **Section**: everything under the cursor's heading, with the smaller headings below it; the text before the first heading is a section of its own.
- In all three units, selected lines also stay bright, even across paragraphs or in separate selections. Clear the selection to follow the cursor again.
- In a LaTeX file a block is a paragraph (between blank lines), grown to hold the whole of any environment it starts or ends, such as `\begin{equation}`; sections follow `\section`, `\subsection` and the like.
- In a Python, Java, C or C++ file a block is the function or class the cursor is in (the innermost, with its decorators or `template` line), and a section the outermost class or function. Outside any, a block is the lines without a blank line between them, and a section the code between the definitions before and after it.
- **Typewriter scrolling**: turned on in View > Typewriter Scrolling or in the settings, it keeps the line you are typing on in the middle of the editor in focus mode. Clicking somewhere does not make the text jump.
- In a [notebook](12-notebooks.md#focus-mode), Block keeps the selected cell and its output bright. Section follows Markdown headings.
- All three are in Settings > Editor > Focus mode, and every window and tab shares them. Link previews and the scratchpad stay at full brightness.

## Saving

Files are not saved by themselves unless you ask for it: a file with unsaved changes shows a dot in place of its tab's ×, and the left of the status bar says Unsaved changes. Cmd/Ctrl+S saves the file in front; File > Save All saves every open file.

- Closing a tab with unsaved changes asks whether to save them: Save, Don’t Save or Cancel. If the file is still open in another view, it does not ask, and the changes stay in that view.
- Closing the window, quitting Stemma and opening another folder ask the same, once, for every unsaved file.
- A link that would open another file in the tab in front opens it in a new tab when the file in front is not saved, rather than saving it for you.
- Running code, building LaTeX and exporting a PDF save the files they use first.
- To save as you write, turn on Save automatically under Settings > General > Saving: edits are saved a moment after you stop typing, and the status bar says Saved or Saving…; closing a tab or window saves without asking. Changes not saved yet are saved as soon as you turn it on.
- Drawings, structures and marks on PDFs are saved as they change, whatever the setting; edits in a link preview are saved when the preview closes.

When a file is changed somewhere else, Stemma reads it again, and if you changed it too it says Changed on disk. Earlier versions can be brought back from [File history](16-organizing.md#file-history).

### Recovering after a crash

Every two seconds, Stemma keeps a copy of the changes you have not saved in its own data (your files are not touched), whether Save automatically is on or not. If Stemma crashes, is forced to quit or loses power, opening the folder again asks:

- **Restore**: the files open in tabs with the changes put back, not saved yet (the tab shows a dot). Look them over, then press Cmd/Ctrl+S (with Save automatically on, they are saved as usual). If another program changed a file after the crash, its tab says This file was changed outside Stemma and nothing is saved until you [compare changes](16-organizing.md#save-conflicts) and choose to save a copy, overwrite or reload; if the file is gone, it is written again from the changes kept.
- **Discard Changes**: the kept changes are deleted and the files stay as they are.
- **Later**: nothing happens now, and it asks again the next time the folder opens.

Closing a window, quitting or opening another folder normally deletes the copy, since the changes were then saved or given up as you chose, so nothing is asked. Changes in the sandbox are not kept. Changes nobody came back for are deleted after a month.

## Dictionary and synonyms

Put the cursor on an English word (or select a word or a phrase) and press Ctrl+Cmd+D (Windows and Linux: Alt+Shift+D), or choose Edit > Look Up in Dictionary, or right-click and choose Look Up “…”:

- On a Mac, the system dictionary opens, as with a three-finger tap in other apps, with whichever dictionaries you ticked in the Dictionary app.
- On Windows and Linux, a card opens under the word with its meanings from WordNet 3.1, Princeton's English lexical database. It comes with the app and works offline.

Ctrl+Cmd+T (Windows and Linux: Alt+Shift+T), or Edit > Synonyms, opens the same card on every system: each sense by part of speech, with its definition, an example and its synonyms, the common senses first; More shows them all. Click a synonym to put it in place of the word, in the same case (`Quickly` becomes `Rapidly`). Inflected words are looked up by their base form: `running` finds `run`, `mice` finds `mouse`, and the card says so. On a Mac the card also has Open in macOS Dictionary.

Typing, moving the cursor off the word or pressing Esc closes the card.

## Reading aloud to proofread

Press Ctrl+Cmd+R (Windows and Linux: Alt+Shift+R), or choose Edit > Read Aloud, to hear the note from the cursor on; with a selection, only the selection is read. The sentence being read is shaded and the word being read a little more, so you can follow along and catch missing words, repeated words and sentences that sound wrong.

- Only the prose is read: headings, paragraphs, lists and table cells. Math, code blocks, front matter, comments and HTML are skipped, and so are inline math and inline code.
- Press the keys again, click Reading aloud in the status bar, or type, to stop.
- Chinese sentences are read with the system's Chinese voice, English ones with an English voice. The speed and the English voice are under Settings > Spelling and Grammar > Read aloud, with Try it beside them.
- The voices come from the system. macOS and Windows have them; Linux needs a speech engine such as speech-dispatcher, and without one you are told no voice was found.

## Word count

The right of the status bar shows how many words the note has (Chinese is counted by character). Hover over it for the number of characters; with text selected it counts the selection. It can be turned off under Settings > Editor. Both 从1949年到今天 and 从 1949 年到今天 count as six words. Letters and digits next to Chinese characters count the same with or without spaces.

Under **Settings > Editor > Leave out of the word count**, tick any items to exclude from the total and your writing goals. Choose from math, code, block quotes, footnotes and the references section (headed References, Works Cited, Bibliography or 参考文献).

### Footnotes and essay limits

Footnote text counts by default. An inline note like `^[Interview, page 2.]` counts the same as `[^a]` with a separate `[^a]: Interview, page 2.` definition. Labels never count. Citing the same definition again adds no words.

Hover over the count or tab to it to see separate totals for the main text and footnotes. A word limit also shows how many words you have left or how far over you are. Press Esc to close the details.

If a course excludes footnotes, put `word-count-skip: [footnotes]` in that essay’s front matter. This list replaces the choices in Settings for this note alone. Use `[footnotes, references]` to leave both out, or `[]` to include everything on the checklist. The notes still appear in the exported document.

### Word goals

Write a goal in the note's front matter and the status bar shows how far along you are, with a thin bar under the count:

```yaml
---
word-goal: 1500          # the goal
word-limit: 1800         # the most; red past it
---
```

| Write | The status bar shows |
| --- | --- |
| `word-goal: 1500` | `820 / 1500 words`, green once reached |
| `word-goal: 1000-1200` | `820 / 1000–1200 words`, green in the range, red past it |
| `word-limit: 500` | `420 / 500 words at most`, red past it |
| `page-goal: 4` | `about 3 / 4 pages`, at 275 words a page; `words-per-page: 300` changes that |
| `word-count-skip: [math, code, quotes, references, footnotes]` | What this note leaves out, in place of the boxes ticked in Settings |

`wordGoal` and `word_goal` work too, and so do `max-words` for the limit and the Chinese keys `目标字数`, `字数上限`, `目标页数`, `每页字数` and `字数不计`. Thousands separators (`1,500`) are ignored. Hover over the count to see where the goal comes from and what was left out. With text selected, the count is still the selection's.
