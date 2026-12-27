Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Search

> [!exercise] Find by name and text %%did quick-open%%
> Press Cmd+P (or click the search box in the middle of the title bar) and search for "energy": file names and lines in files are listed. Try the filters by kind below, then the last one, Folders: type "Templates" and press Enter, and the file tree opens at the Templates folder.

> [!exercise] Search only the text %%did search-contents%%
> Press Cmd+Shift+F and search for `\vec`; then turn on `.*` (regular expression) at the right of the box and search for `\\vec\{\w\}`.

> [!exercise] Find in the file in front %%key find in Long note.md%%
> Open [[Long note]] and press Cmd+F to find "energy" in this file only.

## Replace in files

> [!exercise] Change several files at once %%did replace-in-files%% %%file Replace practice/Kinematics.md re /^(?![\s\S]*accelerat[o]n)/%%
> Press Cmd+Shift+H, search for “acceleration” without the i and replace with "acceleration". Hold Cmd and hover over the matches in [[Dynamics]] to read the surrounding lines. Click × to leave out the deliberate typo in the callout. Check that Replace All shows 2 files, then click it. Tab to Undo and press Space. Verify that both notes are restored, then apply the replacement again.

> [!exercise] The match left on purpose %%file Replace practice/Dynamics.md has the acceleration grows%% %%file Replace practice/Dynamics.md re /"accelerat[o]n" here/%%
> Open [[Dynamics]]: the text is fixed, and the callout still has the typo. If it was replaced too, press Undo in the replace box and try again.

> [!exercise] Replace with a regular expression %%file Replace practice/Kinematics.md has \mathbf{%%
> Turn on `.*`, search for `\\vec\{(\w)\}` and replace with `\mathbf{$1}`, pressing only the button on the row of [[Kinematics]], so that only that file changes.

## The outline

> [!exercise] The outline %%event panel:outline%% %%opened Long note.md%%
> Open [[Long note]] and switch to the outline in the left sidebar: math, bold and strikethrough in headings show as they do in the note. Click a heading to go there. Hold Cmd and point at "3. Energy" to see a preview of that section.

> [!exercise] One file side by side %%did open-view in Long note.md%%
> In Long note press Cmd+Opt+S (or right-click the tab > Open Another View on the Right): a second view opens on the right; each scrolls by itself, and what you type in one shows in the other.

## Templates

> [!exercise] Insert a template %%did insert-template%% %%note-re /\[!problem\] Problem 1/%% %%note-re /^type: homework$/m%%
> Put the cursor on the empty line below and choose Edit > Insert Template… > "Homework template": it goes in at the cursor, and its properties are merged into those at the top of this note.

## Saving and file history

> [!exercise] Save %%did save in Long note.md%%
> Type a few words at the end of [[Long note]]: the × on its tab turns into a dot. Press Cmd+S to save, and the dot goes.

> [!exercise] Save automatically %%setting autoSave = true%%
> Turn on Save automatically under Settings > General > Saving, then type: it is saved after a pause. You may turn it off afterwards: the exercise is remembered.

> [!exercise] File history %%did file-history in Long note.md%%
> In Long note delete a paragraph and save, then right-click its tab and choose File History… (also in the File menu). Pick an older version, compare it with the text now, and restore it.
> Change two paragraphs in Long note, leaving unchanged lines between them. Save and compare with the earlier snapshot. Choose **Restore this change** beside the second edit, check that the first survives, then undo.
