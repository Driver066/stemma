# Obsidian syntax

Stemma reads what Obsidian vaults commonly use, the same way in the editor and in exported PDF and LaTeX.

| Written | Does |
| --- | --- |
| `==highlight==` | A highlight |
| `%%comment%%` | Seen only while editing, left out of exports |
| `[^1]` and below it `[^1]: text` | Click the raised number to go to the footnote. Click the number beside the footnote to return to its first reference. Hold Cmd/Ctrl and hover over either number to preview the destination |
| `^[inline footnote]` | A footnote written in the text |
| `#tag` | A tag; typing `#` offers the tags already in the vault |
| `^block-id` | Write a block id after a space at the end of a paragraph or on its own line. Type `[[#^` to complete ids in this note or `[[note#^` for another note. |
| `- [ ] to do`, `- [x] done` | Task lists |
| `<u>underline</u>`, `<br>`, `<sup>`, `<sub>`, `<span style>` | The usual formatting HTML |
| `<span style="color: var(--color-red)">` | Colored text: see [Editing notes](02-editing.md#text-color) |
| `<div align="center">` and `</div>` on lines of their own | Centering: see [Editing notes](02-editing.md#centering) |
| `【【` | Two `【` typed with a Chinese input method become `[[` |

Hold Cmd/Ctrl and hover over the raised number of an inline footnote to [preview its text](05-links.md#previews-on-hover). Click the text in the preview to edit it.

## Page breaks

Exported to PDF, a line with only `\newpage` always starts a new page, and the export dialog can also break pages at `---` rules. See [PDF](15-pdf.md#exporting-a-note-to-pdf).

## Where Stemma differs from Obsidian

- In a table, the bar in `$|x|$` and in `[[note|alias]]` does not split the cell (Obsidian gets this wrong).
- There are more kinds of callout, see [Callouts](04-callouts.md#kinds).
