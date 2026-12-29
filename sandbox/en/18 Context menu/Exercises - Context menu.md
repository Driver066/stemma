Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". Do these with the right-click menu. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## In a note

> [!exercise] Bold from the menu %%has **these words**%%
> Select "these words" below and right-click > Bold. With the selection still there, right-click again: the first item is now Remove Bold.

Make these words bold.

> [!exercise] Clear formatting %%re /^All mixed: bold, italic, highlight and code\.$/m%%
> Select the whole line below and right-click > Clear Formatting: the `**`, `*`, `==` and backtick marks all go.

All mixed: **bold**, *italic*, ==highlight== and `code`.

> [!exercise] Make it a heading %%note-re /^#{1,6} Make this line a heading$/m%%
> Right-click the line below > Paragraph > a heading of level 1.

Make this line a heading

> [!exercise] Insert a callout %%re /^> \[!\w+\]/m%%
> Right-click the middle of the three blank lines below and choose Insert > a callout.



> [!exercise] Work out math %%re /2 \\cdot 3 \+ 4 = 10/%% %%did evaluate-math%%
> Right-click the math below > Work Out Result.

$2 \cdot 3 + 4 =$

> [!exercise] A row in a table %%re /^(\|[^\n]*\|[ \t]*\n){4}/m%%
> Right-click a cell of the table below > Table > Insert Row Below.

| Quantity | Symbol |
| --- | --- |
| Mass | $m$ |

> [!exercise] Run a code block %%did run in Exercises - Context menu.md%%
> Right-click a line of the code block below > Run Code Block.

```python
print("run from the right-click menu")
```

> [!exercise] Comment out just one line %%re /^#\s*print\(6 \* 7\)\r?$/m%% %%re /^print\(42\)\r?$/m%%
> Right-click the first line of code below and choose **Toggle Comment**. Only the first line should start with `#`. Compare the menu with the one you get by right-clicking the paragraph above the block.

```python
print(6 * 7)
print(42)
```

## In code files

> [!exercise] Look up documentation %%did docs-lookup in menu_demo.py%%
> Open [[menu_demo.py]] and right-click `linspace` in `np.linspace` > Look Up “np.linspace”.

> [!exercise] Run a line %%did lang:run-selection in menu_demo.py%%
> In menu_demo.py right-click a line > Run Line in Python: the code goes to Python in a terminal.

> [!exercise] Toggle a comment %%did lang:toggle-comment in menu_demo.py%%
> Right-click a line > Toggle Comment, then again to undo it.

## Tabs

> [!exercise] Check history without switching tabs %%did file-history in Context menu practice.md%%
> Cmd-click [[Context menu practice]] and return to these exercises. Right-click the other tab and choose File History… Check that the dialog names Context menu practice.md. You can finish even without snapshots.

> [!exercise] Rename on the tab %%file menu_demo2.py%%
> Right-click the tab of menu_demo.py > Rename…, change it to `menu_demo2.py` and press Enter: the name in the file tree changes with it. You may rename it back afterwards: the exercise is remembered.

> [!exercise] Show in the file sidebar %%event tab:show-in-tree%%
> Press Cmd+\ to close the left sidebar, then right-click a tab > Show in File Sidebar: the sidebar opens at that file.
