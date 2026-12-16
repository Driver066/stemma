Stemma reads what notes in an Obsidian vault commonly use, the same way in the editor and in exported PDF and LaTeX. Open [[Syntax samples]] beside this guide.

| Written | What it does |
| --- | --- |
| `==highlight==` | ==highlight== |
| `%%comment%%` | Seen only while editing; left out of exports |
| `[^1]` | Click the raised number to jump to the footnote |
| `^[inline note]` | Write the note inside the brackets. It appears as a raised number |
| `#tag` | A tag; typing `#` suggests the tags already in the vault |
| `^block-id` | A block id: `[[note#^block-id]]` links to that block |
| `<u>underline</u>`, `<br>`, `<sup>`, `<sub>` | Formatting HTML |
| `<span style="color: var(--color-red)">` | Colored text: see [[Color and centering]] |
| `<div align="center">` | Centering: see [[Color and centering]] |

> [!example] Try it
> 1. Hold Cmd/Ctrl and hover over each of the two footnote numbers to see its text. Click the text in the preview to edit it.
> 2. At the end of [[Syntax samples]], type `#` to see tags suggested.
> 3. Export [[Syntax samples]] with File > Export to PDF… and see the comments gone and the footnotes at the foot of the page.
