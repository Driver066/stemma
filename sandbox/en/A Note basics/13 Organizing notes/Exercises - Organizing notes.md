## Find one passage in a folder of notes

> [!exercise] Find by name and text %%did quick-open%%
> Click the magnifying glass in the middle of the title bar or press Cmd/Ctrl+P. Search for “Lab notes.md”. Two files share that name. Use the paths to open the one in Class. Does the first line confirm your choice?
> > [!tip]- Find by content or kind
> > Try “momentum” to find both names and text. Filter by Folders, type “Templates” and press Enter to reveal the folder in the tree. Switch back to notes afterwards.

> [!exercise] Find in the file in front %%key find in Long note.md%%
> Open [[Long note]]. Press Cmd/Ctrl+F to search just this file for “energy”. Which section mentions it?

> [!exercise] The outline %%event panel:outline%% %%opened Long note.md%%
> In Long note, open View > Outline. Hold Cmd/Ctrl and hover over “3. Energy” for a preview. Click the heading to go there. Find the formula in the heading of section 3.2.
> > [!tip]- Keep your place
> > Scroll down, then click the heading path at the top to return to the start of the section. Pin the outline and return to this exercise. Which note do the headings belong to?

## Optional · Find a typo across files

> [!exercise] Search only the text %%did search-contents%% %%optional%%
> Press Cmd/Ctrl+Shift+F and search for `\vec`; then turn on `.*` (regular expression) at the right of the box and search for `\\vec\{\w\}`.
> Use `Aa` to match case or `ab` for whole words.

> [!exercise] Change several files at once %%did replace-in-files%% %%file Replace practice/Kinematics.md re /^(?![\s\S]*accelerat[o]n)/%% %%optional%%
> Press Cmd/Ctrl+Shift+H. Search for “acceleration” without the i and replace it with “acceleration”. Compare the red and green previews. Hold Cmd/Ctrl and hover over the matches in [[Dynamics]]. Click × beside the typo under “Leave this one”. Check that Replace All shows 2 files before clicking it.
> > [!tip]- Try undoing a replacement
> > Tab to Undo and press Space. Check that both notes have their original text, then repeat the replacement with the same exception.

> [!exercise] The match left on purpose %%file Replace practice/Dynamics.md has the acceleration grows%% %%file Replace practice/Dynamics.md re /"accelerat[o]n" here/%% %%optional%%
> Open [[Dynamics]]: the text is fixed, and the callout still has the typo. If it was replaced too, press Undo in the replace box and try again.

> [!exercise] Replace with a regular expression %%file Replace practice/Kinematics.md has \mathbf{%% %%optional%%
> Turn on `.*`, search for `\\vec\{(\w)\}` and replace with `\mathbf{$1}`, pressing only the button on the row of [[Kinematics]], so that only that file changes.

## Optional · Write side by side and try a template

> [!exercise] One file side by side %%did open-view in Long note.md%% %%optional%%
> Right-click the [[Long note]] tab and choose Open Another View on the Right, or press Cmd+Opt+S (Ctrl+Alt+S on Windows and Linux). Scroll each view independently. What happens in one when you type in the other?
> > [!tip]- Open another section from the outline
> > At the end of Long note, hold Opt/Alt and click “1.1 Displacement and velocity” in the outline. The right pane opens at that section while the left stays at the end.

> [!exercise] Insert a template %%did insert-template%% %%note-re /\[!problem\] Problem 1/%% %%note-re /^type: homework$/m%% %%optional%%
> Put the cursor on the empty line below and choose Edit > Insert Template… > "Homework template": it goes in at the cursor, and its properties are merged into those at the top of this note.
> > [!tip]- Where are the templates?
> > The sandbox sets the templates folder in `.obsidian/templates.json`. Compare `{{title}}` and `{{date}}` in the homework template with the inserted text. Built-in homework and lecture templates are also available.

## Optional · Save and recover changes

> [!exercise] Save %%did save in Long note.md%% %%optional%%
> Add a few words at the end of [[Long note]]. With automatic saving off, try closing the tab while its dot is visible. Choose Cancel to stay in the note. Press Cmd/Ctrl+S to save. Check that the dot disappears.

> [!exercise] Save automatically %%setting autoSave = true%% %%optional%%
> Turn on Save automatically under Settings > General > Saving, then type: it is saved after a pause. You may turn it off afterwards: the exercise is remembered.

> [!exercise] File history %%did file-history in Long note.md%% %%optional%%
> In Long note delete a paragraph and save, then right-click its tab and choose File History… (also in the File menu). Pick an older version, compare it with the text now, and restore it.
> Change two paragraphs in Long note, leaving unchanged lines between them. Save and compare with the earlier snapshot. Choose **Restore this change** beside the second edit, check that the first survives, then undo.
> > [!tip]- No earlier version?
> > Stemma normally takes a snapshot every five minutes. Wait a little, then make another edit and save. Leaving the sandbox clears its file history.

## Optional · Keep both edits

Explore without a progress check. Practise with Save automatically off. Restore your previous setting afterwards if you changed it.

1. Add “Include measurements” to the end of [[Long note]] without saving. Right-click the tab and choose Move to Trash. Check the unsaved file name and choose Cancel. Your last line is still there. When you select a folder, the same prompt also lists unsaved drawings, chemical structures and annotated PDFs inside it.
2. In another text editor, add “Check units” at the start of the same Long note.md in the sandbox and save it. In Stemma press Cmd/Ctrl+S. Dismiss the message and click Changed on disk in the status bar to reopen it.
3. Choose Compare changes, find the two edits and choose Save my copy. The original starts with “Check units”. Your copy ends with “Include measurements”.
