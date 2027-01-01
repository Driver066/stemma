Use [[Shortcut practice.ipynb]] for these keys. The check looks for the shortcut. Running cells needs Python and a Jupyter kernel, listed under Help > Check Environment…. On Mac, Cmd means ⌘ and Opt means ⌥. On Windows and Linux use Ctrl for Cmd and Alt for Opt unless a question gives other keys.

A cell has two states: **edit mode** (the cursor is in the cell and you type) and **command mode** (the cell is selected but you are not typing, with a coloured bar on its left). Press Esc in edit mode for command mode, and Enter to go back to edit mode. The single keys below (A, B, M and so on) only work in command mode.

## Optional · Running

> [!exercise] Run and go to the next cell %%key cell-run-next in Shortcut practice.ipynb%% %%optional%%
> Put the cursor in the first code cell and press Shift+Enter.

> [!exercise] Run and stay in the cell %%key cell-run in Shortcut practice.ipynb%% %%optional%%
> Put the cursor in the second code cell and press Cmd+Enter.

> [!exercise] Run and add a cell below %%key cell-run-insert in Shortcut practice.ipynb%% %%optional%%
> Press Opt+Enter: it runs the cell, then adds an empty one below.

## Optional · Command mode

> [!exercise] Command mode %%key cell-command in Shortcut practice.ipynb%% %%optional%%
> With the cursor in a cell, press Esc.

> [!exercise] A cell above and a cell below %%key cell-above in Shortcut practice.ipynb%% %%key undo in Shortcut practice.ipynb%% %%key cell-below in Shortcut practice.ipynb%% %%optional%%
> In command mode press A to add a cell above. Press Cmd+Z right away and check that the original cell is selected again. Press B to add a cell below.

> [!exercise] Make it Markdown, then code again %%key cell-markdown in Shortcut practice.ipynb%% %%key cell-code in Shortcut practice.ipynb%% %%optional%%
> Select an empty cell, press M in command mode to make it Markdown, then Y to make it code again.

> [!exercise] Make it raw %%key cell-raw in Shortcut practice.ipynb%% %%optional%%
> In command mode press R to make an empty cell a raw cell.

> [!exercise] Delete and undo the delete %%key cell-delete in Shortcut practice.ipynb%% %%key cell-undo-delete in Shortcut practice.ipynb%% %%optional%%
> Select the "this cell may be deleted" cell, press D twice in command mode to delete it, then press Z to bring it back.

> [!exercise] Merge with the next cell %%key cell-merge in Shortcut practice.ipynb%% %%optional%%
> Select a cell and press Shift+M in command mode to merge it with the cell below.

> [!exercise] Interrupt the kernel %%key cell-interrupt in Shortcut practice.ipynb%% %%optional%%
> Run the last cell, the one with `time.sleep(30)`, and press I twice in command mode to interrupt it.

> [!exercise] Restart the kernel %%key cell-restart in Shortcut practice.ipynb%% %%optional%%
> In command mode press 0 (zero) twice to restart the kernel.

## Optional · Splitting

> [!exercise] Split at the cursor %%key cell-split in Shortcut practice.ipynb%% %%optional%%
> Put the cursor at the start of the `second = 2` line and press Ctrl+Shift+- (Ctrl on a Mac too): the cell splits in two at the cursor.
