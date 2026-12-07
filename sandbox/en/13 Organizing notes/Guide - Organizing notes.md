## Search

- Click the search field in the middle of the title bar (or press Cmd/Ctrl+P) to search files by name or by their text. Try `momentum`: matching file names and lines are both listed.
- Cmd/Ctrl+Shift+F opens the same box for the text of the files only.
- Below the field you can keep to one kind of file: notes, PDFs, pictures or code. "Leave out folders…" keeps folders out of the search.
- Pick the last filter, Folders, and type `templates`: folders are listed, and Enter opens the file sidebar down to the Templates folder and selects it. Any other filter searches files only again.
- Before you type, it lists the files you opened last.
- Cmd/Ctrl+F in a note finds and replaces in that file only.

## Outline

View > Outline lists the headings of the note in front in the sidebar; click one to go there. Try it on [[Long note]].

## Links panel

View > Links lists linked mentions, outgoing links and unlinked mentions; see the guide in folder 04.

## Templates

Edit > Insert Template… puts a template in at the cursor, with `{{title}}`, `{{date}}`, `{{time}}` and `{{folder}}` filled in with the note's name, the date, the time and its folder, and the template's properties merged into the note's.

> [!example] Try it
> 1. Make a new note (Cmd/Ctrl+N), then choose Edit > Insert Template… and pick "Homework template".
> 2. A homework and a lecture template come with the app, and are in the list too.

The templates folder is set by the Templates folder setting under Settings > Editor. Left empty, it follows the vault's Templates plugin (`.obsidian/templates.json`), which in this sandbox points to `13 Organizing notes/Templates`.

## File history

Each time a file is saved, Stemma keeps a snapshot of it for 14 days.

> [!example] Try it
> 1. Open [[Long note]], delete a large part and save.
> 2. Choose File > File History…, pick an older version, compare it with the note as it is now, and put it back.
> 3. Deleted files can be found again in the file history too.

The sandbox's file history is deleted with it when you leave.
