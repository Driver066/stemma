# Links and pictures

## Wiki links

`[[note name]]` links to another note, as in Obsidian:

| Written | Means |
| --- | --- |
| `[[Newton's laws]]` | A link to the note |
| `[[Newton's laws#Second law]]` | A link to a section of it |
| `[[Newton's laws#^block-id]]` | A link to a block (block ids are in [Obsidian syntax](06-obsidian-syntax.md)) |
| `[[Newton's laws\|shown text]]` | Other text to show |
| `[[A note not yet written]]` | Following it makes the note |

- Typing `[[` offers files, and `#` then offers their sections.
- With a Chinese input method, `【【` becomes `[[`, and `】】` leaves the link.
- Markdown links such as `[text](path.md)` can be followed too.
- When a note is renamed or moved (in the file tree, or by changing the title above it), the links to it are updated. Turn off Update links when a file moves under Settings > Editor if you do not want that.

## Previews on hover

Hold Cmd/Ctrl and rest the mouse on a link to see the note, or the section, it leads to. Preview links under Settings > Editor can show it when the mouse rests there, or never.

- Click text in the preview to edit it there; changes are saved to that note. The preview then stays until you click outside it or press Esc.
- Links in a preview can be previewed too, one over the other.
- Footnote numbers preview the same way.

A link to a file that is not a note previews the file itself:

| Link to | The preview shows |
| --- | --- |
| A PDF | A page. `[[slides.pdf#page=3]]` is page 3, and without `#page`, page 1; a click on the title opens the PDF at that page |
| A structure file (.cdxml, .cdx, .mol, .ket and others) | The structure, drawn |
| A code file (.py, .c, .cpp, .tex, .txt, .json and others) | The code, colored and with line numbers; a click edits it there. `[[hw.py#area]]` shows only the function `area` (a method is `Class.method`), and `[[hw.py#L10-L20]]` only lines 10 to 20; the title opens the file there |
| A Jupyter notebook | The cells and their outputs, plots too. `#cell=3` shows only the third cell, and `#name` the cell that defines that function |
| A picture | The picture |

Other files, such as archives and videos, show only their name; the title opens them.

## Web links

`[text](https://...)` and addresses written out show as links. In Live Preview a click opens them; in the other modes Cmd/Ctrl+click. They open in the built-in [browser](17-browser.md), or in the system's browser if Open web links in Stemma is off under Settings > Browser.

## Pictures

| Written | Shows |
| --- | --- |
| `![[picture.png]]` | The picture in the note |
| `![[picture.png\|300]]` | 300 pixels wide |
| `![caption\|300](attachments/picture.png)` | The Markdown way, with a width too |
| `![](https://...)` | A picture from the web |

- Paste a screenshot (Cmd/Ctrl+V): the picture is saved in the attachment folder and linked.
- Drag a picture from the file tree or from Finder or the file manager into a note to link it.
- Where attachments go is set in `.obsidian/app.json`, the setting Obsidian reads; without it they go at the top of the folder, as in Obsidian.
- Click a picture in the file tree to open it in a tab of its own.

## The links panel

The Links view of the sidebar (or View > Links) lists, for the note in front:

- **Linked mentions** (backlinks): the notes that link to it;
- **Outgoing links**: the files it links to;
- **Unlinked mentions**: notes that name it without a link.
