When you cannot remember which menu has a command or what its keys are, find it by name in the command palette.

## The command palette

Press Cmd/Ctrl+Shift+P (or View > Command Palette…). It finds every command of the menu bar that can be chosen now, the pages of the settings and every section of the manual; each row shows the menus it is under and its keys. Arrow keys choose, Return runs, Esc closes.

Try it:

1. Open [[Command palette practice]] and put the cursor in the first formula, `$2 \cdot 3 + 4 =$`.
2. Press Cmd/Ctrl+Shift+P and type `wkout`, the first letters of the words of Work Out Result. The first row is Work Out Result, under Edit, with ⇧⌘E (Ctrl+Shift+E on Windows and Linux). Press Return: 10 appears after the equals sign.
3. Open the palette again and type nothing: Recently used at the top has Work Out Result.
4. Type `symbolic simp` (with a space): each word has to match, and "symbolic" matches the menu above, Symbolic Math, so the first row is Simplify. Put the cursor in the second formula of the practice note and choose Simplify.
5. Type `appearance`: one row says Settings; Return opens that page of the settings.
6. Type `keyboard`: besides the settings page, there is the Keyboard shortcuts chapter of the manual, which opens in a tab.
7. Open [[cmd_demo.py]], then the palette, and type `python`: with a Python file in front, the commands of the Python menu (Run File, the interpreter, documentation…) are found too.

With the interface in Chinese, Chinese names also match the first letters of their pinyin (`scjg` finds 算出结果) or the whole syllables.

Among equally good matches, commands come before settings pages, and those before manual sections.
