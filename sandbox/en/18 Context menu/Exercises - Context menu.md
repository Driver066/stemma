## Right-click in different places

The menu depends on where you click. Right-click inside a selection to keep it, or outside to move the cursor first.

> [!exercise] Bold from the menu %%has **these words**%%
> Select "these words" below and right-click > Bold. With the selection still there, right-click again: the first item is now Remove Bold.

Make these words bold.

> [!exercise] Work out math %%re /2 \\cdot 3 \+ 4 = 10/%% %%did evaluate-math%%
> Right-click the math below > Work Out Result.
> Look for the plotting command in the same menu.

$2 \cdot 3 + 4 =$

> [!exercise] A row in a table %%re /^(\|[^\n]*\|[ \t]*\n){4}/m%%
> Right-click a cell of the table below > Table > Insert Row Below.
> Which other actions appear only inside a table?

| Quantity | Symbol |
| --- | --- |
| Mass | $m$ |

## Optional · Paragraphs and formatting

> [!exercise] Clear formatting %%re /^All mixed: bold, italic, highlight and code\.$/m%% %%optional%%
> Select the whole line below and right-click > Clear Formatting to remove the `**`, `*`, `==` and backticks.
> Try this on the mixed formatting line in [[Context menu practice]] too. Why does the `*` in the formula stay?

All mixed: **bold**, *italic*, ==highlight== and `code`.

> [!exercise] Make it a heading %%note-re /^#{1,6} Make this line a heading$/m%% %%optional%%
> Right-click the line below > Paragraph > a heading of level 1.

Make this line a heading

> [!exercise] Insert a callout %%re /^> \[!\w+\]/m%% %%optional%%
> Right-click the middle of the three blank lines below and choose Insert > a callout.
> > [!tip]- Try the page margins
> > Right-click a margin to change the text width, editing mode, line numbers or format bar. At full width, look under View at the bottom of the menu.



## Optional · Code blocks and files

Click inside the code block below and look for **Python** beside **Markdown**. Select a Python interpreter before running code.

> [!exercise] Run a code block %%did run in Exercises - Context menu.md%% %%optional%%
> Right-click a line of the code block below > Run Code Block.

```python
print("run from the right-click menu")
```

> [!exercise] Comment out just one line %%re /^#\s*print\(6 \* 7\)\r?$/m%% %%re /^print\(42\)\r?$/m%% %%optional%%
> Right-click the first line of code below and choose **Toggle Comment**. Only the first line should start with `#`. Compare the menu with the one you get by right-clicking the paragraph above the block.

```python
print(6 * 7)
print(42)
```

> [!exercise] Look up documentation %%did docs-lookup in menu_demo.py%% %%optional%%
> Open [[menu_demo.py]] and right-click `linspace` in `np.linspace` > Look Up “np.linspace”. Stemma resolves the alias `np` to `numpy` and opens the offline documentation.
> > [!tip]- Look up the same name in a note
> > Right-click `linspace` in the Python code block in [[Context menu practice]]. Can you find both **Run Code Block** and **Look Up “np.linspace”**?

> [!exercise] Run a line %%did lang:run-selection in menu_demo.py%% %%optional%%
> In menu_demo.py right-click a line > Run Line in Python: the code goes to Python in a terminal.
> Try selecting a few lines first to run just the selection.

> [!exercise] Toggle a comment %%did lang:toggle-comment in menu_demo.py%% %%optional%%
> Right-click a line > Toggle Comment, then again to undo it.
> > [!tip]- Other file types
> > Compare the header and source switch in a C++ file with the option to show the current line in the PDF for a LaTeX file. Right-click a formula in [[Context menu practice]] to send it to the calculator.

## Optional · Tabs

> [!exercise] Check history without switching tabs %%did file-history in Context menu practice.md%% %%optional%%
> Cmd/Ctrl-click [[Context menu practice]] and return to these exercises. Right-click the other tab and choose File History… Check that the dialog names Context menu practice.md. You can finish even without snapshots.

> [!exercise] Rename on the tab %%file menu_demo2.py%% %%optional%%
> Right-click the tab of menu_demo.py > Rename…, change it to `menu_demo2.py` and press Enter: the name in the file tree changes with it. You may rename it back afterwards: the exercise is remembered.

> [!exercise] Show in the file sidebar %%event tab:show-in-tree%% %%optional%%
> Press Cmd/Ctrl+\ to close the left sidebar, then right-click a tab > Show in File Sidebar: the sidebar opens at that file.
> Close a file tab and right-click the empty part of the tab bar to reopen it.
