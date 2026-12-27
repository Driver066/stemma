## Search

- Click the search field in the middle of the title bar (or press Cmd/Ctrl+P) to search files by name or by their text. Try `momentum`: matching file names and lines are both listed.
- Search for “Lab notes.md”. Use the paths beside the two matching names to distinguish Homework from Class. Open the one in Class and check its first line.
- Cmd/Ctrl+Shift+F opens the same box for the text of the files only.
- Below the field you can keep to one kind of file: notes, PDFs, pictures or code. "Leave out folders…" keeps folders out of the search.
- Pick the last filter, Folders, and type `templates`: folders are listed, and Enter opens the file sidebar down to the Templates folder and selects it. Any other filter searches files only again.
- Before you type, it lists the files you opened last.
- Cmd/Ctrl+F in a note finds and replaces in that file only.
- Searching the text alone, the `Aa`, `ab` and `.*` buttons beside the field match case, whole words and a regular expression.

## Replace in files

Cmd/Ctrl+Shift+H (File > Replace in Files…) adds a Replace with field below the search box, to change many files at once. The two notes in the Replace practice folder both misspell “acceleration” by leaving out the i.

> [!example] Try it
> 1. Press Cmd/Ctrl+Shift+H, search for “acceleration” without the i and replace it with `acceleration`. The list is grouped by file; red is what goes, green what comes.
> 2. Hold Cmd/Ctrl and hover over each match in [[Dynamics]]. Check the line number on the left and the surrounding text in the preview. Click × on the match under “Leave this one”. Settings > General > Preview links also lets you preview on hover alone or turn previews off.
> 3. Click Replace All. The box says how many were replaced; click Undo to put them all back, then replace again.
> 4. Turn on `.*` (regular expression), search for `\\vec\{(\w)\}` and replace with `\mathbf{$1}`: each line shows `\vec{a}` turning into `\mathbf{a}`. This time click the Replace button of one line only, to replace just that match, or the button on a file's row to replace in that file alone.
> 5. Close the box and press Cmd/Ctrl+Shift+H again: what you typed is still there.

## Outline

View > Outline lists the headings of the note in front in the left sidebar; click one to go there. Math, bold, italic and struck-through text in a heading show as they do in the note.

> [!example] Try it
> 1. Open [[Long note]] and show the outline: the formulas after "1.2 Acceleration" and "3.2 The work-energy theorem" are typeset, "Newton's" in 2.1 is bold, and "4.2 Collisions" has struck-through and italic words.
> 2. Hold Cmd/Ctrl with the mouse on "3. Energy": a preview of that section shows on the right.
> 3. Scroll to the end of the note, then click "1.1 Displacement and velocity" in the outline with Opt/Alt held: a new view opens on the right at that section, while the left one stays at the end. Type a few words on the right and they show on the left too.
> 4. Click the pin at the right of the outline's title, then open this folder's guide: the outline still shows Long note. Close both of Long note's tabs and the pin lets go.
> 5. Scroll down Long note slowly: a heading path shows at the top of the editor, such as "3. Energy › 3.2 The work-energy theorem", with its formula typeset. Click "3. Energy" to go back to the start of that section. Settings > Editor can turn the strip off.

Notebooks and PDFs have an outline too: a notebook's headings and code cells (folder 09), and a PDF's bookmarks (folder 12).

## The same file side by side

Besides opening it from the outline, you can right-click a tab and choose Open Another View on the Right, or press Cmd/Ctrl+Opt/Alt+S. The two views scroll on their own and have their own cursors; both can be edited and the file is saved once. Close either one and the other goes on saving.

## Links panel

View > Links lists linked mentions, outgoing links and unlinked mentions; see the guide in folder 04.

## Templates

Edit > Insert Template… puts a template in at the cursor, with `{{title}}`, `{{date}}`, `{{time}}` and `{{folder}}` filled in with the note's name, the date, the time and its folder, and the template's properties merged into the note's.

> [!example] Try it
> 1. Make a new note (Cmd/Ctrl+N), then choose Edit > Insert Template… and pick "Homework template".
> 2. A homework and a lecture template come with the app, and are in the list too.

The templates folder is set by the Templates folder setting under Settings > General > Files and links. Left empty, it follows the vault's Templates plugin (`.obsidian/templates.json`), which in this sandbox points to `13 Organizing notes/Templates`.

## Saving

Files are not saved by themselves at first: a file with unsaved changes shows a dot on its tab. Cmd/Ctrl+S saves the file in front, and File > Save All saves every open file. To save as you write, turn on Save automatically under Settings > General > Saving.

> [!example] Try it
> 1. Open [[Long note]] and type a few words at the end: the tab’s × turns into a dot, and the status bar says Unsaved changes.
> 2. Click the dot on the tab to close it: you are asked whether to save. Choose Cancel first, and the tab stays; close it again and choose Don’t Save, then open it again: the words are gone.
> 3. Type a few words again and press Cmd/Ctrl+S: the dot goes.
> 4. Turn on Save automatically and type: the note is saved a moment after you stop. Turn it off again afterwards if you like.

## File history

Stemma takes snapshots of changes on save, normally one every 5 minutes. It keeps up to 100 snapshots per file for up to 14 days. Text longer than 2,097,152 UTF-16 code units is skipped. Only notes have a history at first; tick code, notebooks, drawings and the rest under Settings > General > Saving > Keep history of.

> [!example] Try it
> 1. Open [[Long note]], delete a large part and save.
> 2. Choose File > File History…, pick an older version, compare it with the note as it is now, and put it back.
> 3. In notes and other plain text files, choose **Restore this change** beside a group of changed lines to bring back just that part. The file opens in the editor. Undo with Cmd/Ctrl+Z. **Put this version back** still restores the whole file.
> 4. Deleted files can be found again in the file history too.

The sandbox's file history is deleted with it when you leave.

## Keep both edits

Practise with Save automatically off. Restore your previous setting afterwards if you changed it.

1. Add “Include measurements” to the end of [[Long note]] without saving. Right-click the tab and choose Move to Trash. Check the unsaved file name and choose Cancel. Your last line is still there. When you select a folder, the same prompt also lists unsaved drawings, chemical structures and annotated PDFs inside it.
2. In another text editor, add “Check units” at the start of the same Long note.md in the sandbox and save it. In Stemma press Cmd/Ctrl+S. Dismiss the message and click Changed on disk in the status bar to reopen it.
3. Choose Compare changes, find the two edits and choose Save my copy. The original starts with “Check units”. Your copy ends with “Include measurements”.
