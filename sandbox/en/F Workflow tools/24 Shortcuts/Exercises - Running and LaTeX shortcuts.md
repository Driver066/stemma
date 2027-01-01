Use the file named in each question. Shortcuts count even without Python or LaTeX. To run or build the files, check Help > Check Environment… first. On Mac, Cmd means ⌘ and Opt means ⌥. On Windows and Linux use Ctrl for Cmd and Alt for Opt unless a question gives other keys.

## Optional · Running

> [!exercise] Run a file %%key run in keys_demo.py%% %%optional%%
> Open [[keys_demo.py]] and press Cmd+Enter (or F5) to run it. The output shows in the output panel below.

> [!exercise] Check without running %%key check in keys_demo.py%% %%optional%%
> In keys_demo.py press Cmd+Shift+Enter (or F6) to only check the syntax.

> [!exercise] Pause at the cursor %%key debug-line in keys_demo.py%% %%optional%%
> In [[keys_demo.py]], place the cursor on `return width * height` in `area` and press F9. When Python pauses, check the local variables. The width should be 3 and the height 4. Stop the session.
> > [!tip]- Same line, same values next time?
> > Open [[messy_format.py]]. Press F9 on the `return` line in `kinetic_energy`. Inspect `m` and `v` under **Local variables** and look at the **Call stack**. Click **Continue**, compare the next pair and stop debugging.

> [!exercise] Stop at two functions %%key toggle-breakpoint in keys_demo.py%% %%optional%%
> When breakpoints are set, F9 uses them. In [[keys_demo.py]], press Shift+F9 on the `return` lines in `area` and `perimeter`. Look for a dot beside each line number.
> Press F9, inspect the variables at the first pause, then choose **Continue**. Did the second pause land in `perimeter`? Stop debugging.
> > [!tip]- Do the marks survive closing the file?
> > Close and reopen `keys_demo.py`. Look for both dots. Clear the breakpoints for this file from the Python menu, then reopen it to check that both are gone.
> > Stemma remembers breakpoints by workspace and file. In your own folder they survive restarting Stemma. The sandbox is temporary, so just reopen the file here.

> [!exercise] Stop %%key stop-run%% %%optional%%
> Press Shift+F5 to stop a running program (pressing it when nothing runs is fine too).

> [!exercise] The output panel %%key toggle-output%% %%optional%%
> Press Cmd+J to hide the output panel, and again to show it.

> [!exercise] The terminal %%key toggle-terminal%% %%optional%%
> Press Ctrl+\` (Ctrl on a Mac too) to show the terminal, and again to hide it.

> [!exercise] A new terminal %%key new-terminal%% %%optional%%
> Press Ctrl+Shift+\` to open one more terminal.

> [!exercise] Go to the definition %%key go-to-definition in keys_demo.py%% %%optional%%
> In the last lines of keys_demo.py, put the cursor inside `area` in `area(3, 4)` and press F12 (or hold Cmd and click it) to jump to the `def area` line.

> [!exercise] Parameter hints %%key signature-help in keys_demo.py%% %%optional%%
> In keys_demo.py put the cursor between the brackets of `perimeter(3, 4)` and press Cmd+Shift+Space to see which parameters it takes.

## Optional · LaTeX

> [!exercise] Compile %%key tex-build in keys_demo.tex%% %%optional%%
> Open [[keys_demo.tex]] and press Cmd+Enter to compile it. The PDF shows on the right.

> [!exercise] Find the cursor in the PDF %%key tex-sync in keys_demo.tex%% %%optional%%
> Once it has compiled, put the cursor on the `Then put the cursor` line and press Cmd+Opt+J: the PDF highlights where that line is.

> [!exercise] Back from the PDF to the source %%key tex-source%% %%optional%%
> In the PDF on the right, hold Cmd and click a line of text to jump back to that place in the source.
