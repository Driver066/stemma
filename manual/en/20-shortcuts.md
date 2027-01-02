# Keyboard shortcuts

On Windows and Linux, read Ctrl for Cmd and Alt for Opt; where they use other keys, the table says so. Settings > Keyboard shortcuts lists them as your system writes them. Type a command name or key combination in Search settings to look it up.

## Files and the window

| Keys | Do |
| --- | --- |
| F10 (Windows and Linux) | Open the menu bar. Use the arrows to move, Enter to choose and Esc to close. |
| Cmd+N | New file |
| Shift+click or Shift+↑/↓ in the file tree | Select a range of visible files and folders. Esc keeps only the focused row. |
| Cmd+Shift+N | New window |
| Cmd+Opt+Shift+T (Windows and Linux: Ctrl+Alt+Shift+T) | [Quick capture](25-tasks.md#quick-capture) of a task, from any app; the key can be changed in Settings > General |
| Cmd+O | Open a folder |
| Cmd+Shift+P | [Command palette](01-getting-started.md#the-command-palette): find any command, settings page or manual section by name |
| Cmd+P | Go to a file, search names and text |
| Cmd+Shift+F | Search the text of all files |
| Cmd+Shift+H | [Replace in files](16-organizing.md#replace-in-files) |
| Cmd+S | Save |
| Cmd+, | Settings |
| Cmd+\\ | Show or hide the left sidebar |
| Ctrl+Cmd+1–9 (Windows and Linux: Ctrl+Shift+1–9) | Open Files, Outline, Links, Formulas, Constants, Chemistry, Functions, Variables or Problems on either side. Use the View menu for [Timer](24-timer.md), [To-Do](25-tasks.md), [Web Page](17-browser.md#the-web-panel-of-the-side-bars), [Samples](11-running-code.md#check-an-assignment-with-samples) and [Tablet Board](22-drawing.md#draw-with-an-ipad) |
| Cmd+Opt+\\ | Show or hide the right sidebar |
| Cmd+Opt+S | Open another view of the file on the right, to [see the same file side by side](01-getting-started.md#the-same-file-side-by-side) |
| Ctrl+Opt+1–6 (Windows and Linux: Ctrl+Alt+Shift+1–6) | [Drafts](21-scratchpad.md): plot, calculator, structure, code, Markdown, drawing board; again to hide it |
| Cmd+Shift+M | Search the formula library |
| Cmd+Shift+D | Offline documentation |
| Cmd+T | New browser tab |
| F1 | This manual |
| Cmd+Shift+Backspace (Ctrl+Shift+Backspace on Windows and Linux) | [Go to Last Edit](05-links.md#go-to-last-edit). Press again for earlier edits. |
| Cmd+Opt+Left / Cmd+Opt+Right | [Back / forward](05-links.md#following-links-back-and-forward): to where you were before a link or a jump to a definition |

## Editing

| Keys | Do |
| --- | --- |
| Cmd+F | Find and replace in the file in front |
| Cmd+Z / Cmd+Shift+Z | Undo / redo |
| Cmd+B / Cmd+I | Bold / italic, in notes and in LaTeX |
| Cmd+Opt+1–6 | Heading 1 to 6 in a note |
| Cmd+Shift+C | Center paragraphs or a picture in a note; again to undo |
| Cmd+/ | Comment or uncomment, in code and LaTeX |
| Cmd+Opt+F | [Focus mode](02-editing.md#focus-mode): on or off, dimming the rest of the text |
| Cmd+Opt+Shift+F | Next focus unit: line, block, section |
| Opt+Shift+F | [Format](11-running-code.md#formatting-code) a Python, Java, C or C++ file, the current code block in a note or the current code cell in a notebook |
| Opt+drag | [Select a column](02-editing.md#several-cursors-and-column-selection): a cursor on each line, as for one column of a matrix |
| Cmd+Opt+Up / Cmd+Opt+Down | Add a cursor on the line above / below |
| Ctrl+Cmd+D (Windows and Linux: Alt+Shift+D) | [Look up](02-editing.md#dictionary-and-synonyms): the macOS dictionary on a Mac, a WordNet card elsewhere |
| Ctrl+Cmd+T (Windows and Linux: Alt+Shift+T) | [Synonyms](02-editing.md#dictionary-and-synonyms): meanings and synonyms of the word at the cursor; click one to swap it in |
| Ctrl+Cmd+R (Windows and Linux: Alt+Shift+R) | [Read aloud](02-editing.md#reading-aloud-to-proofread): from the cursor, or the selection; again to stop |
| Cmd+Opt+[ (Windows and Linux: Ctrl+Shift+[) | Fold code |
| Tab / Shift+Tab | Next / previous blank of a snippet or a formula; next / previous table cell |
| Enter / Shift+Enter / Esc in a table cell | [The cell below](02-editing.md#tables), a new row after the last / a line break in the cell / leave the table |

## Math

| Keys | Do |
| --- | --- |
| Cmd+Shift+E | Work Out Result: the math before the cursor |
| Cmd+Opt+E | Simplify (symbolic math) |
| Cmd+Opt+P | Plot math |
| Cmd+Opt+O | Recognize text or math in a screenshot |
| Esc | Skip the remaining symbols and move past the formula inserted from the library |
| Tab / Enter / Shift+Enter in a matrix | Out of a bracket or into an empty `{}` first, else the next cell / new row / out of the environment |
| `U` `O` `B` `C` `S` over a selection in math | Wrap it: brace under, brace over, text under, cancel, square root |

## Running

| Keys | Do |
| --- | --- |
| Cmd+Enter or F5 | Run the file or code block |
| Cmd+Shift+Enter or F6 | Only check, without running |
| Shift+F9 | Toggle a breakpoint on the current line |
| F9 | Debug at breakpoints or the cursor line |
| Shift+F5 | Stop |
| Cmd+J | Show or hide the output panel |
| Ctrl+\` | Show or hide the terminal |
| Ctrl+Shift+\` | New terminal |
| F12 or Cmd+click | Go to where a name in code is defined |
| Cmd+Shift+Space | Show the parameters of the call being typed |

The Run menu follows the current file. For Python, F5 and F6 are Run File and Check Syntax. For Java, they are Compile and Run and Compile Only. For C and C++, they are Compile and Run and Check for Errors. F5 runs the current block in a note and builds a PDF in LaTeX.

In the [output panel](11-running-code.md#giving-a-program-input), Shift+Enter starts a new line, Enter sends the text and Ctrl+D ends the input.

## LaTeX

| Keys | Do |
| --- | --- |
| Cmd+Enter | Build |
| Cmd+Opt+J | Show the cursor's place in the PDF |
| Cmd+click in the PDF | Go back to the source |

## Notebooks

In a [Markdown cell](12-notebooks.md#editing-markdown-cells), Enter with a modifier renders the cell and controls where you go next, even in tables. A visible completion list takes priority. Esc first dismisses suggestions, closes Find or leaves a table. Press it again to return to command mode.

| Keys | Do |
| --- | --- |
| Enter | Start editing from command mode |
| Cmd+B / Cmd+I | Apply bold or italics in a Markdown cell |
| Cmd+F | [Find](12-notebooks.md#find-in-a-notebook) in the current cell, with options to search the whole notebook and include outputs |
| Enter / Shift+Enter in Find | Go to the next / previous match without running a cell |
| Cmd+V | Paste a screenshot into a Markdown cell and keep it with the cell |
| Tab / Shift+Tab | Move to the next or previous table cell in Live Preview |
| Shift+Enter | Run and move to the next cell |
| Cmd+Enter | Run and stay |
| Opt+Enter | Run and add a cell below |
| Esc, then `A` / `B` / `M` / `Y` / `R` / `DD` | Command mode: cell above / cell below / Markdown / code / raw / delete |
| Cmd+Z / Cmd+Shift+Z | Undo / redo adding an empty cell |
| Esc, then `Z` / `Shift+M` | Command mode: undo a deletion / merge with the cell below |
| Esc, then `II` / `00` | Command mode: interrupt / restart the kernel |
| Ctrl+Shift+- | Split the cell at the cursor (Ctrl on a Mac too) |
| F5 / Shift+F5 | Run the selected cell / interrupt the kernel |

Everything else (run up to this cell, run this cell and below, restart and run all, clear outputs, export as .py and more) is in the **Jupyter** menu of the menu bar: see [Notebooks](12-notebooks.md#the-jupyter-menu).

## Browser

| Keys | Do |
| --- | --- |
| Cmd+L | Address bar |
| Cmd+F | Find in the page |
| Cmd+R | Reload |
| Cmd+[ / Cmd+] (Windows and Linux also Alt+Left / Alt+Right) | Back / forward |

## Structure editor

With the pointer on an atom or a bond, ChemDraw's hotkeys draw: `o` OH, `n` NH₂, `1` a bond, `2` C=O, `3` a phenyl, `w` a wedge, and more. See [Chemistry](18-chemistry.md#chemdraws-hotkeys) for the whole table.
