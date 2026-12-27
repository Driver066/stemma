Each exercise starts with "To do" beside its title and changes to "✓ Done" once you finish it. Drafts are in the right sidebar by default. Look under **…** for tabs that do not fit. The keys are a Mac's. On Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Opening and switching

> [!exercise] Open the right sidebar %%did toggle-drafts%%
> Press Cmd+Opt+\ (Windows and Linux: Ctrl+Alt+\): the right sidebar comes out; press it again to close it.

> [!exercise] Switch drafts with keys %%key draft-tab%%
> Press Ctrl+Opt+1 to 6 (Windows and Linux: Ctrl+Alt+Shift+1 to 6) to switch between the draft tabs. Pressing the key of the tab in front closes the sidebar.

## The plot draft

> [!exercise] Plot in a draft %%event panel:draft-plot%%
> Switch to the Plot Draft, type `y = a\sin x`, and `a = 1` on the next line: the picture shows below, with a slider for a.

> [!exercise] A plot into the note %%re /^```plot\n[^`]*\\sin x/m%%
> Put the cursor on the empty line below and press Insert into note in the plot draft: the picture goes in as a plot code block.

## The code draft

> [!exercise] Run code in a draft %%event panel:draft-code%%
> Switch to the Code Draft, type `x = 6 * 7` in its notebook and press Shift+Enter; then type `x` in the next cell and press Shift+Enter to see `42`.

## The structure draft

> [!exercise] Draw a structure %%event panel:draft-chemistry%%
> Switch to the Structure Draft and draw a benzene ring (or any structure).

> [!exercise] A structure into the note %%re /^```smiles\n/m%%
> Put the cursor on the empty line below and press Insert into note in the scratchpad: the structure goes in as a smiles code block.

## The Markdown draft

Problem: a block of mass $m = 2\,\mathrm{kg}$ slides from rest down a smooth slope of height $h = 5\,\mathrm{m}$. Take $g = 9.8\,\mathrm{m/s^2}$. Find its speed at the bottom.

> [!exercise] Copy to the Markdown draft %%did copy-to-draft%%
> Select the paragraph above that starts with "Problem", right-click and choose Copy to Markdown Draft: the scratchpad opens with the problem at the end of the Markdown draft.

> [!exercise] Rough work in the draft, back into the note %%re /v = \\sqrt\{2 ?g ?h\} = ?[\d.]+/%%
> Make sure the problem above is in the Markdown draft. On a new line of the draft type `$v = \sqrt{2gh} =$`, put the cursor before the last `$` and press Cmd+Shift+E: the result is written in the draft. Select that line and press Insert selection into note: it goes onto the empty line below (put the note's cursor there first).

## Arranging the sidebar tabs

> [!exercise] Hide a tab %%event panel-hidden:functions%%
> Right-click the Functions tab of the right sidebar > Hide This Tab. Then press Ctrl+Cmd+7 (Windows and Linux: Ctrl+Shift+7): it comes back, in front, and the exercise is remembered.

> [!exercise] Restore your own sidebar layout %%event panels:restore%%
> In Settings > Appearance > Sidebar tabs, move Functions to the other side. Choose Restore my layout. The default layout is the factory order. Only confirming Apply to my settings… shares a practice layout with other windows. Draft contents are always shared.

> [!exercise] Choose a tab from the overflow list %%event panels:overflow%%
> Choose View > Formulas. If **…** is missing, drag the left edge of the right sidebar to the right to make the bar narrower. Click **…** and choose any tab in the list. Each tab remembers its width, so **…** may disappear when you switch.

> [!exercise] Read the help for a sidebar panel %%event panels:help%%
> Click **ⓘ** beside any panel title. For example, open To-Do to see how to capture a task from another app. Press Esc to close the popover.

> [!exercise] Make room for a plot %%event panels:expand%%
> Open the plot draft on the right. Narrow the window to see the sidebars make room for the note. Click the diagonal arrows at the top right and check that the left sidebar still works. Click Exit full screen, widen the window and check the draft is still there.
