Drafts are shared across windows and survive a sandbox reset. Start with an empty draft. Use the save button beside the bin to keep a copy of existing work outside the sandbox.

## Plot a curve and insert it here

> [!exercise] Open the right sidebar %%did toggle-drafts%%
> Toggle the right sidebar with Cmd+Opt+\ (Ctrl+Alt+\ on Windows and Linux). Look for draft tabs past the divider or under **…**.

> [!exercise] Switch drafts with keys %%key draft-tab%%
> Open the Calculator draft with Ctrl+Opt+2 (Ctrl+Alt+Shift+2 on Windows and Linux). Numbers 1 through 6 select different drafts. Repeating the active tab’s shortcut hides the sidebar.

> [!exercise] Plot in a draft %%event panel:draft-plot%%
> In Plot Draft enter `y = a\sin x`, then `a = 1` on the next line. Drag the slider. What happens to the peaks?

> [!exercise] A plot into the note %%re /^```plot\n[^`]*\\sin x/m%%
> Place the cursor on the blank line below and click Insert into note in the plot draft. Move out of the new `plot` block and try its slider.

## Optional · Code and structures

> [!exercise] Run code in a draft %%event panel:draft-code%% %%optional%%
> Check Python and Jupyter under Help > Check Environment…. In the Code Draft’s Python notebook, enter `x = 6 * 7` and press Shift+Enter. Enter `x` in the next cell and press Shift+Enter to see 42.
>
> > [!tip]- Try this next
> > Change 6 to 7 and click Run all. The second result becomes 49. With a JDK installed, try Program > Java, run `System.out.println(42);` and save a copy to find the generated main method.
>
> > [!tip]- Can you format a draft before saving it to a file?
> > Python needs Ruff or Black. C++ needs clang-format.
> > Choose Program. In an empty draft, type `x=6*7` in Python or `int x=6*7;` in C++. Click **Format Code**. Where did spaces appear? Press Cmd/Ctrl+Z once to see the original text again.

> [!exercise] Draw a structure %%event panel:draft-chemistry%% %%optional%%
> Switch to the Structure Draft and draw a benzene ring (or any structure).

> [!exercise] A structure into the note %%re /^```smiles\n/m%% %%optional%%
> Click a blank line below and choose Insert into note in the scratchpad. This inserts a `smiles` block. Save a separate `.ket` file to keep arrows and lone pairs.

## Optional · Work beside the note in a Markdown draft

Problem: a block of mass $m = 2\,\mathrm{kg}$ slides from rest down a smooth slope of height $h = 5\,\mathrm{m}$. Take $g = 9.8\,\mathrm{m/s^2}$. Find its speed at the bottom.

> [!exercise] Copy to the Markdown draft %%did copy-to-draft%% %%optional%%
> Select the paragraph above that starts with "Problem", right-click and choose Copy to Markdown Draft: the scratchpad opens with the problem at the end of the Markdown draft.

> [!exercise] Rough work in the draft, back into the note %%re /v = \\sqrt\{2 ?g ?h\} = ?[\d.]+/%% %%optional%%
> Below the problem in the draft, enter `$v = \sqrt{2gh} =$` and press Cmd/Ctrl+Shift+E before the final `$`. Click the blank line below this exercise, select the result line in the draft and click Insert selection into note.

## Optional · Arrange the sidebar tabs

> [!exercise] Hide a tab %%event panel-hidden:functions%% %%optional%%
> Right-click the Functions tab of the right sidebar > Hide This Tab. Then press Ctrl+Cmd+7 (Windows and Linux: Ctrl+Shift+7): it comes back, in front, and the exercise is remembered.

> [!exercise] Restore your own sidebar layout %%event panels:restore%% %%optional%%
> In Settings > Appearance > Sidebar tabs, move Functions to the other side. Choose Restore my layout. The default layout is the factory order. Only confirming Apply to my settings… shares a practice layout with other windows. Draft contents are always shared.

> [!exercise] Choose a tab from the overflow list %%event panels:overflow%% %%optional%%
> Choose View > Formulas. If **…** is missing, drag the left edge of the right sidebar to the right to make the bar narrower. Click **…** and choose any tab in the list. Each tab remembers its width, so **…** may disappear when you switch.

> [!exercise] Read the help for a sidebar panel %%event panels:help%% %%optional%%
> Click **ⓘ** beside any panel title. For example, open To-Do to see how to capture a task from another app. Press Esc to close the popover.

> [!exercise] Make room for a plot %%event panels:expand%% %%optional%%
> Open the plot draft on the right. Narrow the window to see the sidebars make room for the note. Click the diagonal arrows at the top right and check that the left sidebar still works. Click Exit full screen, widen the window and check the draft is still there.
>
> > [!tip]- Try this next
> > Drag the sidebar edge to widen it and double-click to restore its width. Try inserting a graph or a structure into [[Scratchpad playground]].

> [!tip]- Try grouping notifications
> Only with an empty Calculator draft, enter 42, press Return and double-click the bin to clear that entry. Repeat before the notice fades to see “Draft cleared” show ×2. Repeat after it fades and click the status bar bell to find the three consecutive notices.
