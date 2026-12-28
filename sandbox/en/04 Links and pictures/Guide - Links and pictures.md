## Wiki links

`[[Note name]]` links to another note, as in Obsidian:

- A link: [[Newton's laws]]
- To a section: [[Newton's laws#Second law]]
- With other words shown: [[Newton's laws|words shown instead]]
- To a note that does not exist yet: [[A new note]] (clicking it makes the note)

In live preview, click a link to follow it; in the other modes, Cmd/Ctrl+click.

> [!example] Try it
> 1. Type `[[` on an empty line below to see files. After a note name, type `#` for sections or `#^` for block ids. Try `[[Newton's laws#^`, select `^third-law` and press Enter.
> 2. Hold Cmd/Ctrl with the mouse over a link above: a preview of the note, or of the section, shows. The Preview links setting can show it whenever the mouse rests on a link.
>    - Click the text in a preview to edit it there; what you type is saved to that note. The preview then stays until you click outside it or press Esc.
>    - Links in a preview have previews too: in the preview of [[Newton's laws#Second law]], rest on "Momentum" and another box opens on top, and so on, as deep as you like.
> 3. Rename [[Newton's laws]] in the file tree (right-click > Rename), then come back: the links here have followed.
> 4. With a Chinese input method, `【【` becomes `[[` and `】】` steps out of the link.

## Back and forward

As in Obsidian: a click on a link opens it in **the same tab** (in place of this guide), and Cmd/Ctrl+click opens it in **a new tab**. In a source mode, where a click places the cursor, Cmd/Ctrl+click is the same tab and Cmd+Opt+click (Ctrl+Alt+click) a new tab. A click with the middle mouse button opens a new tab too.

> [!example] Try it
> 1. Scroll this guide down a little, then click [[Newton's laws#Third law]]: this tab now shows the third law of that note.
> 2. Press Cmd+Opt+Left (Ctrl+Alt+Left on Windows and Linux), or click the ‹ at the left end of the tab bar: you are back in this guide, with the cursor and the scroll where they were. Cmd+Opt+Right goes forward again.
> 3. Now Cmd/Ctrl+click [[Momentum]]: it opens in a new tab and this guide stays. Go back from Momentum and this tab comes to the front again.
> 4. Hold Cmd/Ctrl and hover over the Momentum tab at the top. The note appears below the tab while this guide stays in front. Move away or press Esc to dismiss the preview, or click its title to switch to Momentum.
> 5. Right-click a link: the menu has Open Link and Open Link in New Tab.
> 6. Footnotes[^1] count as jumps too: click the number to go to the footnote at the end, then go back.

To go straight back to where you typed, press Cmd+Shift+Backspace (Ctrl+Shift+Backspace on Windows and Linux) or right-click the Back arrow ‹ and choose Go to Last Edit. Press the shortcut again for earlier edits. Reading notes and PDFs or working in a draft leaves this list unchanged.

## Previews of other files

In the file tree, expand “04 Links and pictures” and its “attachments” folder. Hold Cmd/Ctrl and move from “Momentum.md” to “projectile.png” to see the preview change from a note to a picture. This guide stays in front.

Links can lead to more than notes. Rest the mouse on the links below (holding Cmd/Ctrl, or with previews on hover) and the preview shows the file itself:

- [[sample.pdf]] starts on page 1. Move the pointer into the preview and scroll through the whole PDF.
  - [[sample.pdf#page=2]] starts on page 2. Try scrolling up to page 1 and down to page 4. Click the title to open the PDF at page 2.
  - [[sample.pdf#pages=2-3]] shows only pages 2 and 3. You can also write `#page=2-3`. For page 2 alone, use [[sample.pdf#pages=2-2]].
- A structure file, drawn: [[Caffeine.cdxml]], [[Aspirin.mol]]
- A code file, colored and with line numbers: [[geometry.py]]
  - `#name` shows only that function: [[geometry.py#triangle_area]], and methods too: [[geometry.py#Polygon.area]]
  - `#L6-L7` shows only those lines: [[geometry.py#L6-L7]]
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
> - In Settings > General > Files and links, turn off “Drag files to open tabs and splits”. Drag a picture from the file tree into this note to embed it. Turn the switch back on when you finish.
> - Click `projectile.png` in the file tree: it opens in a tab of its own.
> - Point at the picture above: a blue corner shows at its bottom right. Drag it to make the picture wider or narrower; the width shows beside it. When you let go, the width is written into the source, as `![[projectile.png|240]]`, the way Obsidian writes it. For the Markdown picture, the `|300` changes. Click another paragraph and press Cmd/Ctrl+Shift+Backspace to return to the picture you resized. Cmd/Ctrl+Z undoes the resize.

Where pasted pictures go is set by `.obsidian/app.json` at the root of the sandbox (`./attachments` is an `attachments` folder beside the note), the setting Obsidian reads.

## Backlinks

View > Links opens the links panel in the left sidebar:

- **Linked mentions**: the notes that link to this one;
- **Outgoing links**: the files this note links to;
- **Unlinked mentions**: notes that write this note's name without linking it.

Open [[Newton's laws]] and look at the links panel: this guide and [[Momentum]] link to it.

Hold Cmd/Ctrl over the file name “Momentum” under Linked mentions to see the formulas for momentum and impulse beside the panel. Click the preview title to open the note. You can also preview file names under Outgoing links and Unlinked mentions.

Each place in the links panel reads as the note does: math typeset, and the link to the note in front marked in blue.

> [!example] Try it
> 1. With Newton's laws open as above, look at the place from [[Momentum]] under Linked mentions: the formula $\vec{p} = m\vec{v}$ on that line is typeset, and the link shows as its text, "Newton's second law", marked in blue.
> 2. Click the quote button at the top right, Show more context: each place shows its whole paragraph, and the one from [[Momentum]] comes with the display formula below it. Click it again for single lines.
> 3. Type `a block` in the search box at the top of the panel: under Linked mentions only the link from [[Momentum]] to a block stays, the words found marked in orange. Esc clears it.
> 4. Click the arrow left of a note's name to fold it; the double arrow at the top right folds or unfolds them all.
> 5. [[Momentum]] is under Unlinked mentions too: it links to Newton's laws, yet its last line names them without a link.
> 6. Click any place to open that note with the link selected.

[^1]: This is a footnote. Press Cmd+Opt+Left to go back to the text.
