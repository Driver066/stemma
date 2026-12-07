## Wiki links

`[[Note name]]` links to another note, as in Obsidian:

- A link: [[Newton's laws]]
- To a section: [[Newton's laws#Second law]]
- With other words shown: [[Newton's laws|words shown instead]]
- To a note that does not exist yet: [[A new note]] (clicking it makes the note)

In live preview, click a link to follow it; in the other modes, Cmd/Ctrl+click.

> [!example] Try it
> 1. Type `[[` on an empty line below: files are suggested, and after `#`, sections.
> 2. Hold Cmd/Ctrl with the mouse over a link above: a preview of the note, or of the section, shows. The Preview links setting can show it whenever the mouse rests on a link.
>    - Click the text in a preview to edit it there; what you type is saved to that note. The preview then stays until you click outside it or press Esc.
>    - Links in a preview have previews too: in the preview of [[Newton's laws#Second law]], rest on "Momentum" and another box opens on top, and so on, as deep as you like.
> 3. Rename [[Newton's laws]] in the file tree (right-click > Rename), then come back: the links here have followed.
> 4. With a Chinese input method, `【【` becomes `[[` and `】】` steps out of the link.

## Previews of other files

Links can lead to more than notes. Rest the mouse on the links below (holding Cmd/Ctrl, or with previews on hover) and the preview shows the file itself:

- A page of a PDF: [[sample.pdf#page=2]]. `#page=N` previews page N, and a click on the title opens the PDF at that page; without it, page 1: [[sample.pdf]]
- A structure file, drawn: [[Caffeine.cdxml]], [[Aspirin.mol]]
- A code file, colored and with line numbers: [[geometry.py]]
  - `#name` shows only that function: [[geometry.py#triangle_area]], and methods too: [[geometry.py#Polygon.area]]
  - `#L5-L20` shows only those lines: [[geometry.py#L1-L4]]
  - As with notes, a click in the preview edits the code there, and it is saved; the title opens the file at the function
- A Jupyter notebook, its cells and their outputs (plots too): [[sample.ipynb]]; `#cell=3` shows only the third cell: [[sample.ipynb#cell=3]], and `#name` the cell that defines that function

## Pictures

`![[picture name]]` shows a picture in the note:

![[projectile.png]]

The Markdown way works too, with a width:

![Projectile|300](attachments/projectile.png)

Pictures from the web show as well: `![](https://...)`.

> [!example] Try it
> - Take a screenshot and paste it (Cmd/Ctrl+V) into this note: it is saved in this folder's `attachments` and linked.
> - Drag a picture from the file tree into a note: a link is written.
> - Click `projectile.png` in the file tree: it opens in a tab of its own.

Where pasted pictures go is set by `.obsidian/app.json` at the root of the sandbox (`./attachments` is an `attachments` folder beside the note), the setting Obsidian reads.

## Backlinks

View > Links opens the links panel in the sidebar:

- **Linked mentions**: the notes that link to this one;
- **Outgoing links**: the files this note links to;
- **Unlinked mentions**: notes that write this note's name without linking it.

Open [[Newton's laws]] and look at the links panel: this guide and [[Momentum]] link to it.
