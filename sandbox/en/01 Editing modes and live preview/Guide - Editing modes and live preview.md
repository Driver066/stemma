## Editing and reading modes

The tab bar of a note has a mode button that switches the note in front to another editing mode for now. Which mode notes open in is chosen under Settings > Editor.

1. **Live Preview**: formatted as you type; markers such as `**` hide when the cursor is elsewhere.
2. **Live Preview with Markers**: formatted as you type, with the markers always visible.
3. **Source with Highlighting**: the raw text in a fixed-width font, with syntax colors.
4. **Plain Source**: the raw text with no styling.

**Reading View** keeps the Live Preview layout even when you select text. **Read-Only Source with Highlighting** and **Read-Only Plain Source** show the original Markdown. A lock on the mode button means this tab is read-only.

> [!example] Try it
> 1. Open [[Markdown practice]] and move the cursor into some bold text: the `**` show up, and hide again when you move away.
> 2. Switch to Reading View and select the same word. Compare the two read-only source modes, then return to Live Preview.
> 3. Change the `tags` in the properties (the block between the `---` lines at the top), then look at the raw text in a source mode.

## The file name and the heading

Open [[Matching title]]. Its first line, `# Matching title`, already names the note, so you see the title once by default. Editing this heading leaves the file name alone. In [[Two titles]], the file name appears above “Length and period”. To rename either file, right-click the tab and choose Rename….

## Dragging blocks

In both live modes, point at a paragraph, a heading or an item of a list: a handle of six dots shows to its left. Drag the handle up or down; a blue line shows where the block will go, and letting go moves it there.

- Paragraphs, headings, whole lists, quotes and callouts, code blocks, formulas and tables move as one block, with blank lines kept around them.
- An item of a list moves with the items indented under it, before or after another item. Over a sublist, where the pointer is from left to right picks the depth it goes in at.
- Numbered lists (1. 2. 3.) are numbered again after a move.
- Escape stops a drag; Cmd/Ctrl+Z undoes a move in one step.

> [!example] Try it
> Open [[Markdown practice]], scroll to "Dragging practice" at the end, put the three steps in order, then drag the "Extra" paragraph to the top.

## The format bar

The narrow strip on the right of a note has buttons for common syntax, formulas, Greek letters, symbols and matrices.

- Select some words in [[Markdown practice]] and press the bold button.
- Put the cursor in a formula and press a Greek letter or a matrix.
- Settings > Editor > Show the format bar turns it off.

## Spaces between Chinese and English

Edit > Add Spaces Between Chinese and English puts spaces between Chinese and Latin letters or digits. Code, math, links and tags are left alone, and spaces go outside bold and other marks.

**Reading View** keeps the Live Preview layout even when you select text. **Read-Only Source with Highlighting** and **Read-Only Plain Source** show the original Markdown. A lock on the mode button means this tab is read-only.

> [!example] Try it
> 1. Open [[Markdown practice]] and scroll to the section Spaces between Chinese and English at the end.
> 2. Use Edit > Add Spaces Between Chinese and English: 用Python算了3次 becomes 用 Python 算了 3 次, while `print(1)` and $x$ stay as they are. Press Cmd/Ctrl+Z to take it back.
> 3. Select one line only, right-click it and choose Add Spaces Between Chinese and English: only that line changes.
> 4. To have it done each time you press Cmd/Ctrl+S, turn on Space Chinese and English when pressing Save in Settings > General > Saving.

## The Markdown menu

While a note is in front, the menu bar has a Markdown menu, which also opens from the language name in the status bar. It has headings, lists, callouts, tables, math and the editing modes.

## Looks and counts

- The width of notes (a readable column, the full width, or a percentage) and the text size are under Settings > Appearance, and line numbers in notes under Settings > Editor; they change at once.
- Click the palette next to the gear in the title bar. Try Light, Dark and System. Hover over a picture to preview its colors, move away to restore yours and click to apply. Appearance settings opens the full picker.
- At the top of Settings > Appearance you can pick a color theme (Stemma, Glacier and Nebula, Paper and Ink, Catppuccin, Rosé Pine, Graph and Chalk, Tracing Paper and Blueprint, Porcelain and Amber Glass, Orchard and Fireflies, Christmas, New Year 2027), each with a light and a dark look. **Turn on Different themes for light and dark to pick each look from its own theme**, such as Porcelain in light and Blueprint in dark, then switch Light or dark to see both. Below it, Note colors sets the color of headings, **bold**, *italic*, math and links on its own, kept separately for the light and the dark look, and Fonts picks the Chinese, Latin, heading and code fonts. The fonts ship with the app, so no download is needed.
- Under Appearance > Fonts, choose LXGW WenKai for Chinese text. Drag the LXGW WenKai bold stroke slider and compare **角动量 L** with 角动量 L. Set it to 0 for the original bold, then click Reset to return to 0.025 em. You can also pick WenKai for headings alone.
- The status bar shows the word count, with Chinese counted by character; with text selected, it counts the selection.
- Next to it is the cursor's line and column, with "(120 selected)" after it when text is selected, and the number of lines when it spans several. **Click the position, type `5` or `5:3` and press Return to go to line 5 (column 3).** Press Cmd/Ctrl+Option/Alt+Down twice for two more cursors below: the status bar says "3 cursors".
- Further right, `LF` or `CRLF` is the file's line ending (a file from Windows has CRLF, kept when saving). A `.tex` file also shows the engine it is built with (see 11 LaTeX).
- The interface language can be switched in the settings without a restart.
