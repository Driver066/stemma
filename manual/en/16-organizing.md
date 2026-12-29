# Organizing notes

## Search

Click the search box in the middle of the title bar or press Cmd/Ctrl+P. On Windows and Linux, look for a magnifying glass if there isn't room for the box.

- File names and what files say are searched together: file names first, then the lines that match.
- Below the box you can keep to one kind: notes, PDFs, pictures or code. These all search files only.
- The last one, Folders, searches folder names alone (empty folders too). Choosing one opens nothing: the folder is opened and selected in the file sidebar on the left. The box opens searching files again next time. Tab also steps through these.
- Leave out folders… keeps folders out of search (also Leave out of search under Settings > General > Files and links).
- Before you type, it lists the files you opened last.

Cmd/Ctrl+Shift+F (File > Search in Files…) opens the same box for the text of the files only, without file names. The `Aa`, `ab` and `.*` buttons beside the field match case, whole words and a regular expression.

## Replace in files

Cmd/Ctrl+Shift+H (File > Replace in Files…), or the small arrow at the left of the box that searches the text of the files, adds a Replace with field below it:

- Results are grouped by file. The number beside the file name counts matches. The label on the left gives the line in that file. Several matches on one line each have their own row with the same line number. Red shows what goes and green shows what replaces it.
- Hold Cmd (Ctrl on Windows and Linux) and hover over a result to see that change with up to three lines of the original text on either side. Move into the preview to scroll through long lines. Under Settings > General > Preview links, you can also choose to preview on hover alone or turn previews off.
- With the mouse over a line (or the line picked with the arrow keys), Replace on its right replaces just that match, and × takes it off the list so that it stays as it is. The two buttons on a file's row do the same for the whole file.
- Replace All replaces every match still listed. Cmd/Ctrl+Enter replaces the match picked, Cmd/Ctrl+Shift+Enter all of them.
- Check the file count on Replace All. Tab through the fields, matching options, replacement actions and Undo when available. Press Enter or Space on a button to activate it. A mouse click only commits when you release the primary button on the button you pressed. Right-click the matched text to open the file menu.
- Afterwards the box says how many were replaced; Undo there puts every file of that replacement back (a file changed since is left alone and named). Files open in an editor are changed there, so Cmd/Ctrl+Z in that file takes the change back too.
- With the regular expression on, Replace with can use `$1`, `$2` and `$<name>` for what the groups matched, `$&` for the whole match and `$$` for a `$`. Replacing `\\vec\{(\w)\}` with `\mathbf{$1}` turns every `\vec{v}` into `\mathbf{v}`.
- Matches are found within a line. Notebooks (`.ipynb`) are searched but not replaced in here: open one and change its cells.
- Closed and opened again with Cmd/Ctrl+Shift+H, the box still has what you searched for, the replacement and the options, so you can look at a file and come back.

To find in the file in front, use Cmd/Ctrl+F, see [Editing notes](02-editing.md#find-and-replace).

## Outline

In a Markdown note, choose Paragraph summaries at the top of Outline. Click any summary to jump to the text. A paragraph shows its first sentence. The small `h1` through `h6` before a heading tells you its level. A callout shows its type and title, or the first sentence of its body if it has no title.

Lists show the number of top-level items and the first item. Task lists show progress and the first unfinished task, if any. Tables show column headings and the number of data rows and columns. The row count excludes the header and separator. Code blocks show the language, line count and first nonblank line. Hover or tab to a code summary to read a few lines.

Use the pencil to write a summary. Heading levels, block types and counts stay visible. Clear the text or choose Use default summary to reset it. Custom summaries stay on this device under the workspace and file path. They are left out of Markdown and exports.

Choose Reorder paragraphs to try a different order. Click multiple rows or Shift-click a range. Drag the selection together, or use Move up and Move down. Lists, tables, callouts and code blocks move as whole blocks. Apply order commits the sequence in one undoable edit. If the move would turn a divider into file properties or pull later text into a code block, adjust the order first. Stemma asks for confirmation if adjacent lists will merge. For a small move, use the handle beside the text.

The Outline view of the left sidebar (View > Outline) lists the headings of the note or LaTeX file in front; click one to go there. It also lists the headings and code cells of a notebook, and the bookmarks of a PDF (see below). The section the cursor is in is highlighted, and the small triangle before a heading hides the headings under it.

- Math in a heading is typeset, and bold, italic, struck-through, highlighted text and inline code show as such; links show their text. So do LaTeX's `\textbf`, `\emph` and the like.
- Hold Cmd (Ctrl on Windows and Linux) with the mouse on a heading to see a preview of its section beside the outline. As with the [preview of a link](05-links.md#previews-on-hover), you can click into it to edit. With link previews turned off in the settings, none shows here either.
- Click a heading with Opt held (Alt), or right-click it and choose Open Beside, to open that section in the view on the right, see [The same file side by side](01-getting-started.md#the-same-file-side-by-side). The menu also has Copy Link to Heading, which copies `[[note#heading]]`.
- Click the pin at the right of the outline's title to keep the outline on this file: while you edit other files it stays, and clicking one of its headings brings its tab back. Click the pin again to let it follow the file in front; it also lets go once the pinned file is closed.

### Notebooks and PDFs

- For a notebook, the outline lists the headings of its Markdown cells, and under each heading its code cells, named by their first line with their run count in brackets. Clicking one selects that cell and scrolls to it, without starting to edit it. The cell selected in the notebook is highlighted. The button with the code icon in the outline's title hides or shows the code cells, which leaves only the headings.
- For a PDF that has bookmarks (its own table of contents, as most books and lecture slides exported from LaTeX have), the outline lists them with the page each leads to. Clicking one goes to its page, and the bookmark of the page you are reading is highlighted. Bookmarks that the PDF keeps closed start folded. A PDF without bookmarks says so.
- Hold Cmd (Ctrl on Windows and Linux) with the mouse on an entry for a preview beside the outline. For example, a notebook's heading shows the cells under it, up to the next heading at its level or above; a code cell shows that cell with its output; a PDF preview starts at the bookmark and lets you scroll through the whole file. Click the preview's title to go there.
- Pinning works for both, as for notes.

### Editing a PDF's bookmarks

Click the pencil in the outline's title while a PDF is in front (or right-click a bookmark and choose Edit Bookmarks) to change its bookmarks; a PDF without any can be given some the same way. The outline stays on that PDF while you edit.

- **Add a bookmark here** (the bookmark with a plus) adds one after the selected bookmark, leading to the page you are reading and the place on it, and lets you type its title. Right-click a bookmark for Add Bookmark Under This One.
- Double-click a title (or press Enter or F2) to rename it.
- Tab and Shift+Tab, or the two indent buttons, move the selected bookmark in or out a level; Opt/Alt+↑ and ↓, or the arrow buttons, move it up and down. The bookmarks under it go with it.
- Type another number in a bookmark's page field to send it to that page, or right-click it and choose Lead to the Current Place.
- Delete or Backspace, or the bin, deletes the selected bookmark and those under it. Cmd/Ctrl+Z undoes the last change.
- Clicking a bookmark shows its page, so you can check where it leads.

Nothing is written until **Save to PDF**, which writes all the bookmarks into the file at once; marks you made on the PDF are kept, and the PDF opens again where you were. **Cancel** leaves the file as it was (with changes, press it twice). Bookmarks you did not give another page keep their exact place on the page and their color. An encrypted PDF cannot have its bookmarks changed.

## The links panel

The Links view of the left sidebar lists linked mentions, outgoing links and unlinked mentions, see [Links and pictures](05-links.md#the-links-panel).

## Templates

Edit > Insert Template… inserts a template at the cursor:

- `{{title}}`, `{{date}}`, `{{time}}` and `{{folder}}` become the note's name, the date, the time and its folder;
- the template's properties are merged into the note's;
- Stemma comes with two templates, for homework and for lecture notes.

The templates folder is set under Templates folder in Settings > General > Files and links; without it, the setting of Obsidian's Templates plugin (`.obsidian/templates.json`) is read.

## File history

Right-click a tab or a single file in the tree and choose File History… to compare versions without switching away from what you are writing. Check the name and the changes before restoring. Restore changes the file you picked.

If snapshots are off, you can enable them here for this type of file. Turning them off leaves earlier snapshots available until they expire.

Stemma takes snapshots of changes on save, normally one every 5 minutes. It keeps up to 100 snapshots per file for up to 14 days. Text longer than 2,097,152 UTF-16 code units is skipped.

- File > File History… shows an earlier version beside the current one, line by line, and can bring it back. Brought back into an open file, it is an edit that Cmd/Ctrl+Z takes back.
- In notes and other plain text files, choose **Restore this change** beside a group of changed lines to bring back just that part. The file opens in the editor. Undo with Cmd/Ctrl+Z. **Put this version back** still restores the whole file.
- Deleted files can be brought back from the file history too.
- Only notes (Markdown) have a history unless you pick more under Settings > General > History > Keep history of: LaTeX, code, notebooks, drawings, structures (.ket, .mol, .cdxml and so on) and other text files. Files that are not text, such as PDFs, pictures and .cdx files, have none.
- File history can be turned off there too.

## Save conflicts

- When another program changes a file while you have unsaved edits, Stemma pauses saving. Choose Compare changes to see the file on disk (−) and your edits (+). If you dismiss the message, click Changed on disk in the status bar to bring it back.
- Save my copy keeps both versions. For example, Motion.md shows the disk version and Motion-2.md opens beside it with your edits. If the name is taken, the number increases.
- Reload from disk keeps the disk version. To replace it with yours, choose Overwrite… in the comparison and confirm. If the file changes again, review the new version first.
- If the file moved or disappeared, choose Recreate here or Save my copy. Recreating the file leaves any file that has returned to that location untouched.
- Before moving unsaved files to the Trash, choose Save and Move to Trash to keep your edits. If a save fails or conflicts, the whole selection stays in place.
