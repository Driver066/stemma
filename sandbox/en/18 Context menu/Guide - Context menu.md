Right-click in the editor and the menu offers what fits the place you clicked, much like Obsidian's: first what belongs to the spot (a link, math, a code block, a table, a name in code), then formatting, then Cut, Copy and Paste.

A right-click outside the selection first moves the cursor to where you clicked, so the menu acts there; a right-click inside the selection keeps it.

## In a note

1. Open [[Context menu practice]], select "these words" and right-click: Bold, Italic, Strikethrough, Highlight, Inline Code, Inline Math, Comment and Clear Formatting are right there. Choose Bold.
2. The selection stays. Right-click again: the first item is now Remove Bold.
3. Select the line with "mixed formatting", right-click > Clear Formatting: the `**`, `*`, `==` and `` ` `` marks go, and the `*` in the math stays.
4. Right-click a line > Paragraph turns it into a heading, list, task or quote; Insert has links, footnotes, tables, callouts, a divider, code and math blocks, and templates.
5. Right-click a formula: Work Out Result, Significant Figures in This Note, Symbolic Math and Plot Math appear, the same as in Markdown > Math, acting on that formula.
6. Right-click a cell of the table: a Table submenu inserts, deletes and moves rows and columns, or aligns them.
7. Click `linspace` in the Python code block. **Python** appears beside **Markdown**. Right-click the name and look for **Run Code Block** and **Look Up "np.linspace"**. Compare the menu with a right-click in a paragraph.
8. Right-click a wiki link: Open Link.

## Beside the text

With the text width at Readable, there is space on both sides of the text. Right-click there to switch between Readable Line Length and the other width (the percentage you last used, or Full Width), to change the editing mode, and to show line numbers or the format bar.

At full width there is no space beside the text; the same choices are under View at the bottom of the text's menu.

## In code files

Open [[menu_demo.py]] and right-click `linspace` in `np.linspace`:

- Look Up "np.linspace" opens the offline documentation straight away, without going through the Python menu. Aliases become the real module name (`np` → `numpy`). You can also select a name first and right-click it.
- Run Line in Python (Run Selection in Python with a selection) sends the code to Python in the terminal.
- Run File, Toggle Comment and Format File are there too; C++ files also have Switch Header/Source.

In a LaTeX file the menu has texdoc, Build PDF, Show Line in PDF, text formatting and Toggle Comment.

## Tabs

Right-click a formula in [[Context menu practice]] and send it to the calculator. Right-click menu_demo.py in the file tree and explore Run. On this guide’s tab try File History… or export a PDF. Close a file tab, then right-click the empty part of the tab bar and choose Reopen Closed Tab.

1. Right-click the tab of this guide: there is closing (others, to the right, all), Split Right, Rename…, Show in File Sidebar, Reveal in Finder, copying the path and Move to Trash.
2. Open [[menu_demo.py]], then right-click its tab > Rename…: the name is typed in the tab itself. Make it `menu_demo2.py` and press Enter, and the file tree follows; then change it back. Esc leaves the name as it was.
3. Hide the left sidebar (Cmd/Ctrl+\\), then right-click a tab > Show in File Sidebar: the left sidebar comes back, opened down to this folder, with the file selected.
