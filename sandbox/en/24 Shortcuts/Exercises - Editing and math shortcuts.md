Use the shortcuts on the text or formulas below each question. Some exercises check both your keys and the edited text. On Mac, Cmd means ⌘ and Opt means ⌥. On Windows and Linux use Ctrl for Cmd and Alt for Opt unless a question gives other keys.

## Optional · Editing

> [!exercise] Find %%key find%% %%optional%%
> In this note, press Cmd+F, find "shortcut", press Enter for the next one, and Esc to close.

> [!exercise] Undo and redo %%key undo%% %%key redo%% %%optional%%
> Type a few letters at the end of the line below, press Cmd+Z to undo, then Cmd+Shift+Z to redo.

Type here:

> [!exercise] Bold %%key bold%% %%has **bold**%% %%optional%%
> Select "bold" below and press Cmd+B.

This word should be bold.

> [!exercise] Italic %%key italic%% %%re /(?<!\*)\*italic\*(?!\*)/%% %%optional%%
> Select "italic" below and press Cmd+I.

This word should be italic.

> [!exercise] Heading %%key heading%% %%note-re /^## This line is a level 2 heading$/m%% %%optional%%
> Put the cursor on the line below and press Cmd+Opt+2.

This line is a level 2 heading

> [!exercise] Center %%key center%% %%re /^<div align="center">$/m%% %%optional%%
> Put the cursor on the line below and press Cmd+Shift+C; pressing it again takes it back (do that after this exercise is done if you like).

Center this line.

> [!exercise] Focus mode %%key focus-mode%% %%key focus-unit%% %%optional%%
> Press Cmd+Opt+F to turn focus mode on, Cmd+Opt+Shift+F to go from block to section to line, and Cmd+Opt+F again to turn it off.

> [!exercise] Comment %%key toggle-comment in Exercises - Editing and math shortcuts.md%% %%key toggle-comment in keys_demo.py%% %%optional%%
> First put the cursor on the line below and press Cmd+/; then open [[keys_demo.py]] and press Cmd+/ on any line to comment it, and again to take it back.

This line becomes a comment.

> [!exercise] Select a column %%key column-select%% %%re /^2x \+ 1\r?\n2x \+ 2\r?\n2x \+ 3$/mu%% %%optional%%
> Hold Opt (Alt on Windows and Linux) and drag from before the `x` of the first line below down to the third line: each of the three lines has a cursor at its start. Type `2`, and each `x` becomes `2x`.

x + 1
x + 2
x + 3

> [!exercise] Add a cursor on the next line %%key add-cursor%% %%re /^n_a\r?\nn_b\r?\nn_c$/mu%% %%optional%%
> Put the cursor before the `a` below and press Cmd+Opt+Down twice (Ctrl+Alt+Down on Windows and Linux). With a cursor on each line, type `n_`.

a
b
c

> [!exercise] Fold code %%key fold in keys_demo.py%% %%optional%%
> In [[keys_demo.py]], put the cursor in the function `area` and press Cmd+Opt+[ (Ctrl+Shift+[ on Windows and Linux) to fold it. Click the arrow beside the line number to open it.

> [!exercise] Format code %%key format-code%% %%optional%%
> In [[keys_demo.py]], press Opt+Shift+F: the spacing of the line with `perimeter` is tidied (this needs ruff or black, see Help > Check Environment…; the keys count all the same).

> [!exercise] Dictionary, synonyms, read aloud %%key look-up%% %%key synonyms%% %%key read-aloud%% %%optional%%
> Put the cursor in `quickly` below. Press Ctrl+Cmd+D (Windows and Linux: Alt+Shift+D) to look it up, Ctrl+Cmd+T (Windows and Linux: Alt+Shift+T) for synonyms, then Ctrl+Cmd+R (Windows and Linux: Alt+Shift+R) to read aloud and again to stop (a computer with no English voice counts all the same).

She answered quickly and left.

## Optional · Math

> [!exercise] Work out the result %%key evaluate-math%% %%re /\$6 \\cdot 7 =\s*42\s*\$/%% %%optional%%
> Put the cursor after the equals sign of the math below and press Cmd+Shift+E.

$6 \cdot 7 = $

> [!exercise] Simplify %%key symbolic-simplify%% %%optional%%
> Put the cursor in the math below and press Cmd+Opt+E to simplify it (this needs SymPy; the keys count all the same).

$(x+1)^2 - (x-1)^2$

> [!exercise] Plot %%key plot-math in Exercises - Editing and math shortcuts.md%% %%re /^```plot\ny = \\cos x\n```/m%% %%optional%%
> Put the cursor in the math below and press Cmd+Opt+P: a plot block of this function goes in below it.

$y = \cos x$

> [!exercise] Next and previous place of a snippet %%key next-stop%% %%key previous-stop%% %%optional%%
> In the math below, type `//`, press Tab to go to the denominator, then Shift+Tab to go back to the numerator.

$ $

> [!exercise] Cells, rows and leaving a matrix %%key next-cell%% %%key next-row%% %%key leave-environment%% %%re /\\begin\{bmatrix\}\s*a\s*&\s*b\s*\\\\\s*c\s*&\s*d\s*\\end\{bmatrix\}/%% %%optional%%
> In the display math below, type `bmat`, write a, Tab, write b, Enter, write c, Tab, write d, and press Shift+Enter to leave the matrix.

$$

$$

> [!exercise] Wrap a selection %%key wrap%% %%re /\\cancel\{\s*x\s*\}/%% %%optional%%
> Select an `x` in the math below and type a capital `C` (`U`, `O`, `B` and `S` give an underbrace, an overbrace, text under it and a square root).

$\frac{x}{x}$
