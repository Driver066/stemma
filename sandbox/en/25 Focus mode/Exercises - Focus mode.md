Do what each exercise says and it turns green. Cmd/Ctrl-click [[Focus practice]] to open it in a new tab, then right-click its tab and choose Split Right to see both notes side by side. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

> [!exercise] Turn focus mode on %%key focus-mode%% %%setting focusMode = true%%
> Click in [[Focus practice]] and press Cmd+Opt+F. The status bar says Focus: Block and everything but the paragraph of the cursor dims. Move through the math, the callout and the list with the arrow keys.

> [!exercise] Focus on a section %%key focus-unit%% %%setting focusUnit = "section"%%
> Press Cmd+Opt+Shift+F until the status bar says Focus: Section: everything under the cursor's heading stays bright, the smaller headings below it too.

> [!exercise] Focus on a line, from the menu %%setting focusUnit = "line"%%
> Right-click Focus in the status bar and choose Line. You can also press Shift+F10 on the button or choose View > Focus On > Line. In [[Focus practice]], select both lines of the first paragraph and check that both stay bright.

> [!exercise] See the whole text briefly %%event focus:peek%%
> Hold Focus in the status bar until the equation and other paragraphs light up. Let go and check that your selection and focus unit are intact. You can also hold Space with the button focused.

> [!exercise] Typewriter scrolling %%setting typewriterScroll = true%%
> Turn on View > Typewriter Scrolling, then press Enter a few times at the end of [[Focus practice]] and type: the line you type on stays in the middle.

> [!exercise] Focus on a notebook section %%key focus-unit in sample.ipynb%% %%setting focusMode = true%% %%setting focusUnit = "section"%%
> Open [[sample.ipynb]], click the code cell under Input and press Cmd+Opt+Shift+F until you reach Section. Check that Input and its code stay bright while Math output dims. No need to run the code.

> [!exercise] A method in Python %%opened focus_demo.py%% %%setting focusUnit = "block"%%
> Go back to Block (Cmd+Opt+Shift+F, or the status bar), open [[focus_demo.py]] and put the cursor in the method `grow`: only that method stays bright.

> [!exercise] LaTeX, then off %%opened focus_demo.tex%% %%setting focusMode = false%%
> Open [[focus_demo.tex]] and put the cursor in the `equation` environment: the paragraph and the whole environment light together. Then press Cmd+Opt+F to turn focus mode off.
