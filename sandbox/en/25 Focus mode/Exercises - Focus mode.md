## Three ways to focus on one note

Cmd/Ctrl-click [[Focus practice]], then right-click the new tab and choose Split Right. Focus and typewriter scrolling apply to all windows. Note your settings and restore them when done. Use Ctrl+Alt for Cmd+Opt on Windows and Linux.

> [!exercise] Turn focus mode on %%key focus-mode%% %%setting focusMode = true%%
> Press Cmd+Opt+F in the sample to enable focus, then choose View > Focus On > Block. Use the arrow keys to move from the first list item into a nested item. Which lines stay bright?
>
> > [!tip]- Try this next
> > Move into a formula, a callout or a code block to highlight the whole block.

> [!exercise] Focus on a section %%key focus-unit%% %%setting focusUnit = "section"%%
> Press Cmd+Opt+Shift+F until the status bar says “Focus: Section”. The current heading and all its subsections stay bright.

> [!exercise] Focus on a line, from the menu %%setting focusUnit = "line"%%
> Right-click Focus in the status bar and choose Line. In the first paragraph of [[Focus practice]], move down one line, then select both lines. Which lines stay bright? If you stop here, restore your original settings now.
> > [!tip]- Prefer the keyboard?
> > Press Shift+F10 on the Focus button or use View > Focus On > Line.

## Optional · See the whole note briefly

> [!exercise] See the whole text briefly %%event focus:peek%% %%optional%%
> Keep both lines selected. Hold Focus in the status bar until the equation and the other paragraphs in this pane light up. Let go. Did the selection and focus unit stay the same?
> > [!tip]- Try it with the keyboard
> > Hold Space with the button focused. Release it, click in the text to clear the selection, then click Focus once to switch from Line back to Block.

## Optional · Typewriter scrolling and other files

> [!exercise] Typewriter scrolling %%setting typewriterScroll = true%% %%optional%%
> Turn on View > Typewriter Scrolling and type a few new lines at the end of [[Focus practice]]. Watch the current line stay centered. Restore the previous setting.

> [!exercise] Focus on a notebook section %%key focus-unit in sample.ipynb%% %%setting focusMode = true%% %%setting focusUnit = "section"%% %%optional%%
> Open [[sample.ipynb]], click the code cell under Input and press Cmd+Opt+Shift+F until you reach Section. Check that Input and its code stay bright while Math output dims. No need to run the code.
>
> > [!tip]- Try this next
> > Press Esc and use ↑ and ↓ to change cells. Switch to Block. Does the output stay bright with the cell?

> [!exercise] A method in Python %%opened focus_demo.py%% %%setting focusUnit = "block"%% %%optional%%
> Go back to Block (Cmd+Opt+Shift+F, or the status bar), open [[focus_demo.py]] and put the cursor in the method `grow`: only that method stays bright.
>
> > [!tip]- Try this next
> > Switch to Section to see the whole `Shape` class, then compare it with Block.

> [!exercise] LaTeX, then off %%opened focus_demo.tex%% %%setting focusMode = false%% %%optional%%
> In Block mode, open [[focus_demo.tex]] and put the cursor in the `equation` environment. Watch the whole paragraph light up. Press Cmd+Opt+F to turn focus off, then restore your original settings.
