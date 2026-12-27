Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## The command palette

> [!exercise] Open the command palette %%did command-palette%%
> On Windows and Linux, press F10, move right to View and choose Command Palette… with Enter. On a Mac, choose View > Command Palette… from the top of the screen. Cmd/Ctrl+Shift+P works too. The arrow keys choose, Return runs, and Esc closes it.

> [!exercise] Find a command by its first letters %%re /2 \\cdot 3 \+ 4 = 10/%% %%did evaluate-math%%
> Put the cursor in the formula below, open the command palette, type `wkout` (the first letters of the words of Work Out Result) and press Return: 10 appears after the equals sign.

$2 \cdot 3 + 4 =$

> [!exercise] Two words at once %%re /\(x - 1\)\^2 = 4 ?x/%% %%did symbolic-simplify%%
> Put the cursor at the end of the formula below, open the command palette, type `symbolic simp` (with a space) and press Return. This needs SymPy.

$(x + 1)^2 - (x - 1)^2$

> [!exercise] Open a page of the settings %%event palette:setting%%
> Open the command palette and type `appearance`: choose the row that says Settings, to open that page of the settings.

> [!exercise] Open a chapter of the manual %%event palette:manual%%
> Open the command palette and type `keyboard`: choose the Keyboard shortcuts chapter of the manual, which opens in a tab.

> [!exercise] The menu of the file's language %%did command-palette in cmd_demo.py%%
> Open [[cmd_demo.py]], then the command palette, and type `python`: the commands of the Python menu (Run File, the interpreter, documentation…) are found too.

> [!exercise] Find notes by a tag %%event palette:tag%%
> Open the command palette and type `#phys`. Return lists where `#physics/waves` is used; Return again goes there.

> [!exercise] Go to a line %%event palette:line%%
> Open [[Command palette practice]], then the command palette, and type `:9`. Return: the cursor goes to line 9.

> [!exercise] Read the last search result %%event manual:last-result%%
> Open the manual and search for “formula”. Press ↑ once to select the last result and Enter to read it. Press Esc to clear the search and highlights, then click this exercise tab to return.

## Customizing the format bar

> [!exercise] α on the format bar %%setting-has formatBarLayout alpha%%
> Right-click the format bar on the right > Customize the Format Bar…, search for alpha in Available buttons, click + beside α, and move its row to the top.

> [!exercise] Insert from the format bar %%re /\\quad \\alpha/%%
> Put the cursor in the empty place after `\quad` in the formula below, and press α at the top of the format bar.

$$
\omega = 2\pi f, \quad  = \omega t
$$

> [!exercise] Get your own buttons back %%event format-bar:restore%%
> In Settings > Editor > Format bar buttons, move a button, then press Restore my layout. Check that your own order is back. Sidebar and format bar layouts are temporary here. Only confirm Apply to my settings… if you want to keep this layout in all windows.
