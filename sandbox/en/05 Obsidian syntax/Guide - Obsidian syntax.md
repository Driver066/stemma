Stemma reads what notes in an Obsidian vault commonly use, the same way in the editor and in exported PDF and LaTeX. Open [[Syntax samples]] beside this guide.

| Written | What it does |
| --- | --- |
| `==highlight==` | ==highlight== |
| `%%comment%%` | Seen only while editing; left out of exports |
| `[^1]` | Click the raised number to jump to the footnote |
| `^[inline note]` | Write the text inside the brackets. Hold Cmd/Ctrl and hover over the raised number to read it |
| `#tag` | A tag; typing `#` suggests the tags already in the vault |
| `^block-id` | A block id. Link to it with `[[#^block-id]]` in this note or `[[note#^block-id]]` from another note. |
| `<u>underline</u>`, `<br>`, `<sup>`, `<sub>` | Formatting HTML |
| `<span style="color: var(--color-red)">` | Colored text: see [[Color and centering]] |
| `<div align="center">` | Centering: see [[Color and centering]] |

> [!example] Try it
> 1. Hold Cmd/Ctrl and hover over the raised 1 after “Kepler’s third law” to see the formula. Hover over the 1 next to the formula to see the line about Kepler.
> 2. At the end of [[Syntax samples]], type `#` to see tags suggested.
> 3. Export [[Syntax samples]] with File > Export to PDF… and see the comments gone and the footnotes at the foot of the page.
