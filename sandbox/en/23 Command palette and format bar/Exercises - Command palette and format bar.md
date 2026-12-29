## Find a command, setting or manual entry

Look to the right of a result for its menu or shortcut.

> [!exercise] Open the command palette %%did command-palette%%
> Press Cmd/Ctrl+Shift+P or choose View > Command Palette…. Use the arrows to move, Return to run and Esc to close. On Windows and Linux, press F10 and move right to View. In a narrow window, look under **…** for any menus that don’t fit.

> [!exercise] Find a command by its first letters %%re /2 \\cdot 3 \+ 4 = 10/%% %%did evaluate-math%%
> Put the cursor in the formula below, open the command palette, type `wkout` (the first letters of the words of Work Out Result) and press Return: 10 appears after the equals sign.
>
> > [!tip]- Try this next
> > Open the palette again and look under Recently used. In the Chinese interface, try `scjg` or `suanchu` to find 算出结果.

$2 \cdot 3 + 4 =$

> [!exercise] Open a page of the settings %%event palette:setting%%
> Open the command palette and type `appearance`. Select the row marked Settings and press Enter to open Appearance.
> > [!tip]- Does Settings remember your place?
> > Use **Jump to group** to go to Fonts. Switch to Editor and back to Appearance, then switch to this note and back to Settings. Check that Fonts stays in view both times.
>
> > [!tip]- Find a single setting
> > Search settings for `note width`. Choose Show in context next to Appearance › Text. Check that Note width is focused, then return to the results. Press Esc in the search field to clear it.

> [!exercise] Open a chapter of the manual %%event palette:manual%%
> Open the command palette and type `keyboard`: choose the Keyboard shortcuts chapter of the manual, which opens in a tab.

## Optional · Search and jump

> [!exercise] Read the last search result %%event manual:last-result%% %%optional%%
> Open the manual and search for “formula”. Press ↑ once to select the last result and Enter to read it. Press Esc to clear the search and highlights, then click this exercise tab to return.

> [!exercise] The menu of the file's language %%did command-palette in cmd_demo.py%% %%optional%%
> Open [[cmd_demo.py]], then the command palette, and type `python`: the commands of the Python menu (Run File, the interpreter, documentation…) are found too.

> [!exercise] Find notes by a tag %%event palette:tag%% %%optional%%
> Open the command palette and type `#phys`. Return lists where `#physics/waves` is used; Return again goes there.
>
> > [!tip]- Try this next
> > Type just `#` to list tags and counts. Add a space and a file name after a tag to narrow the results.

> [!exercise] Go to a line %%event palette:line%% %%optional%%
> Open [[Command palette practice]], then the command palette, and type `:9`. Return: the cursor goes to line 9.
>
> > [!tip]- Try this next
> > Try `:9:3` for line 9, column 3, then press Esc to go back. Cmd/Ctrl+P with `cmd_demo:3` opens another file at line 3.

> [!exercise] Two words at once %%re /\(x - 1\)\^2 = 4 ?x/%% %%did symbolic-simplify%% %%optional%%
> This needs SymPy. Return here, put the cursor at the end of the formula below and open the palette. Enter `symbolic simp` and press Return. The two words match the menu and its command.

$(x + 1)^2 - (x - 1)^2$

## Optional · Customize the format bar

The practice layout stays in this window unless you confirm Apply to my settings….

> [!exercise] α on the format bar %%setting-has formatBarLayout alpha%% %%optional%%
> Right-click the format bar on the right > Customize the Format Bar…, search for alpha in Available buttons, click + beside α, and move its row to the top.

> [!exercise] Insert from the format bar %%re /\\quad \\alpha/%% %%optional%%
> Put the cursor in the empty place after `\quad` in the formula below, and press α at the top of the format bar.
>
> > [!tip]- Try this next
> > Try other buttons in [[Format bar practice]]. Drag a divider to group buttons or switch to LaTeX to arrange the bar for `.tex` files separately.

$$
\omega = 2\pi f, \quad  = \omega t
$$

> [!exercise] Get your own buttons back %%event format-bar:restore%% %%optional%%
> Move a button under Settings > Editor > Format bar buttons, then choose Restore my layout. Check that your own order returns. Restore the default buttons gives you the factory order.
