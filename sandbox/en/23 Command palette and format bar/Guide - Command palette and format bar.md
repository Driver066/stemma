When you cannot remember which menu has a command or what its keys are, find it by name in the command palette; the buttons you use most can be arranged on the format bar.

## The command palette

On Windows and Linux, look for View in the title bar. If it does not fit, open **…**. On macOS, look at the top of the screen.

Press Cmd/Ctrl+Shift+P (or View > Command Palette…). It finds every command of the menu bar that can be chosen now, the pages of the settings and every section of the manual; each row shows the menus it is under and its keys. Arrow keys choose, Return runs, Esc closes.

Try it:

1. Open [[Command palette practice]] and put the cursor in the first formula, `$2 \cdot 3 + 4 =$`.
2. Press Cmd/Ctrl+Shift+P and type `wkout`, the first letters of the words of Work Out Result. The first row is Work Out Result, under Edit, with ⇧⌘E (Ctrl+Shift+E on Windows and Linux). Press Return: 10 appears after the equals sign.
3. Open the palette again and type nothing: Recently used at the top has Work Out Result.
4. Type `symbolic simp` (with a space): each word has to match, and "symbolic" matches the menu above, Symbolic Math, so the first row is Simplify. Put the cursor in the second formula of the practice note and choose Simplify.
5. Type `appearance`: one row says Settings; Return opens that page of the settings. Scroll down to Fonts, switch to the practice note, then return to the Settings tab. Fonts should still be in view.
6. Type `keyboard`: besides the settings page, there is the Keyboard shortcuts chapter of the manual, which opens in a tab.
7. Open [[cmd_demo.py]], then the palette, and type `python`: with a Python file in front, the commands of the Python menu (Run File, the interpreter, documentation…) are found too.

With the interface in Chinese, Chinese names also match the first letters of their pinyin (`scjg` finds 算出结果) or the whole syllables.

Among equally good matches, commands come before settings pages, and those before manual sections.

## Prefixes: tags, lines, a file at a line

A character typed first makes the palette find something else:

1. Open the palette and type `#`: it lists the tags of all the notes in this folder, with how often each is used. Type `phys` to narrow it to `#physics/waves`; Return lists where it is used (tags under `#physics/…` included), and Return again goes there. After the tag, a space and some text narrow the list by file.
2. Open [[Command palette practice]], then the palette, and type `:9`: the editor scrolls to line 9 at once and selects it. Return stays there; Esc goes back to where you were. `:9:3` goes to line 9, column 3.
3. Press Cmd/Ctrl+P to find a file and type `cmd_demo:3`: the first row says line 3 on its right, and Return opens the file at line 3.
4. Typed first in the Cmd/Ctrl+P box, `>`, `#` or `:` switch to the command palette's way of finding; in the palette, `>` is the same as nothing, commands.

## Searching the settings

The command palette finds the pages of the settings; to find one setting, use the Search settings box at the top left of the settings, which searches every section at once.

1. Press Cmd/Ctrl+, to open the settings and type `save` in Search settings: the whole Saving group of General shows (Save automatically, spaces and formatting when pressing Save, file history), and Build again on save from LaTeX too. The words found are marked in yellow.
2. Turn on Format code when pressing Save right there in the results, without opening a section. (Turn it off again afterwards: the settings are not part of the sandbox.)
3. Type `dark pdf` (with a space): every word has to match, and Invert PDFs in the dark look is left.
4. Press Open this page beside Appearance to go to the whole page, or press Escape to clear the search and go back to the page you were on.

## Customizing the format bar

Which buttons the format bar beside notes and `.tex` files has, and in which order, is up to you.

1. Open [[Format bar practice]]. Right-click the format bar on the right (a button or an empty part) and choose Customize the Format Bar…: the settings open at Format bar buttons on the Editor page.
2. In Available buttons, search for alpha and click + beside α. A row for α appears at the end. Press its up arrow until it is at the top (or drag it there).
3. Back in [[Format bar practice]], α is at the top of the bar. Put the cursor in the formula of the practice note and press α: `\alpha` goes in.
4. Clear the search and try Heading 2 under Paragraphs, Red under Colors and ≤ under Symbols.
5. Right-click the Underline button of the bar and choose Remove “Underline” from the Format Bar: the button is gone.
6. Add a divider line puts a line at the end; drag it where you want a group to end.
7. Switch Notes / LaTeX at the top to arrange the bar of `.tex` files, which is set on its own.
8. Choose Restore my layout to return to your personal arrangement. Restore the default buttons uses the factory order.
