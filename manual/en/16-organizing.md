# Organizing notes

## Search

Click the search box in the middle of the title bar, or press Cmd/Ctrl+P:

- File names and what files say are searched together: file names first, then the lines that match.
- Below the box you can keep to one kind: notes, PDFs, pictures or code. These all search files only.
- The last one, Folders, searches folder names alone (empty folders too). Choosing one opens nothing: the folder is opened and selected in the file sidebar on the left. The box opens searching files again next time. Tab also steps through these.
- Leave out folders… keeps folders out of search (also Leave out of search under Settings > Editor).
- Before you type, it lists the files you opened last.

Cmd/Ctrl+Shift+F (File > Search in Files…) opens the same box for the text of the files only, without file names.

To find in the file in front, use Cmd/Ctrl+F, see [Editing notes](02-editing.md#find-and-replace).

## Outline

The Outline view of the sidebar (View > Outline) lists the headings of the note in front; click one to go there.

## The links panel

The Links view of the sidebar lists linked mentions, outgoing links and unlinked mentions, see [Links and pictures](05-links.md#the-links-panel).

## Templates

Edit > Insert Template… inserts a template at the cursor:

- `{{title}}`, `{{date}}`, `{{time}}` and `{{folder}}` become the note's name, the date, the time and its folder;
- the template's properties are merged into the note's;
- Stemma comes with two templates, for homework and for lecture notes.

The templates folder is set under Templates folder in Settings > Editor; without it, the setting of Obsidian's Templates plugin (`.obsidian/templates.json`) is read.

## File history

Each time a file is saved, Stemma keeps a copy of it for 14 days.

- File > File History… shows an earlier version beside the current one, line by line, and can bring it back.
- Deleted files can be brought back from the file history too.
- File history can be turned off under Settings > Editor.
