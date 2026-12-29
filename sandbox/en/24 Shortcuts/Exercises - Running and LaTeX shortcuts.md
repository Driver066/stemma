Press the right keys and the exercise turns green. To really run and compile you need Python (for running) and LaTeX (for compiling); see Help > Check Environment…. Without them, pressing the right keys still counts. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Running

> [!exercise] Run a file %%key run in keys_demo.py%%
> Open [[keys_demo.py]] and press Cmd+Enter (or F5) to run it. The output shows in the output panel below.

> [!exercise] Check without running %%key check in keys_demo.py%%
> In keys_demo.py press Cmd+Shift+Enter (or F6) to only check the syntax.

> [!exercise] Pause at the cursor %%key debug-line in keys_demo.py%%
> In [[keys_demo.py]], place the cursor on `return width * height` in `area` and press F9. When Python pauses, check the local variables. The width should be 3 and the height 4. Stop the session.

> [!exercise] Stop at two functions %%key toggle-breakpoint in keys_demo.py%%
> In [[keys_demo.py]], press Shift+F9 on the return statement in `area` and again on the return statement in `perimeter`. Press F9, inspect the first pause, then choose **Continue**. Verify that the second pause is in `perimeter`. Stop, close the file and reopen it. Both dots should return, even after restarting Stemma. Clear them from the Python menu and reopen the file to check that they stay cleared.

> [!exercise] Stop %%key stop-run%%
> Press Shift+F5 to stop a running program (pressing it when nothing runs is fine too).

> [!exercise] The output panel %%key toggle-output%%
> Press Cmd+J to hide the output panel, and again to show it.

> [!exercise] The terminal %%key toggle-terminal%%
> Press Ctrl+\` (Ctrl on a Mac too) to show the terminal, and again to hide it.

> [!exercise] A new terminal %%key new-terminal%%
> Press Ctrl+Shift+\` to open one more terminal.

> [!exercise] Go to the definition %%key go-to-definition in keys_demo.py%%
> In the last lines of keys_demo.py, put the cursor inside `area` in `area(3, 4)` and press F12 (or hold Cmd and click it) to jump to the `def area` line.

> [!exercise] Parameter hints %%key signature-help in keys_demo.py%%
> In keys_demo.py put the cursor between the brackets of `perimeter(3, 4)` and press Cmd+Shift+Space to see which parameters it takes.

## LaTeX

> [!exercise] Compile %%key tex-build in keys_demo.tex%%
> Open [[keys_demo.tex]] and press Cmd+Enter to compile it. The PDF shows on the right.

> [!exercise] Find the cursor in the PDF %%key tex-sync in keys_demo.tex%%
> Once it has compiled, put the cursor on the `Then put the cursor` line and press Cmd+Opt+J: the PDF highlights where that line is.

> [!exercise] Back from the PDF to the source %%key tex-source%%
> In the PDF on the right, hold Cmd and click a line of text to jump back to that place in the source.
