For long writing, focus mode leaves the part you are writing as it is and dims the rest of the file. It has three units: line, block (the default) and section; and typewriter scrolling keeps the line you are typing on in the middle of the editor.

## Turning it on and switching

| How | Does |
| --- | --- |
| Cmd/Ctrl+Opt/Alt+F, or View > Focus Mode | Turns focus mode on or off |
| Cmd/Ctrl+Opt/Alt+Shift+F | Line → block → section → line (turns it on first if it is off) |
| Clicking Focus: Block in the status bar | The same: the next unit |
| Right-click Focus, press Shift+F10 on the button or choose View > Focus On | Picks line, block or section |
| Hold Focus, or hold Space with the button focused | Reveals the whole text in this pane until you let go |
| View > Typewriter Scrolling | Keeps the line you type on in the middle |

They are in Settings > Editor > Focus mode too, and every window and tab shares them.

## Try it

1. Open [[Focus practice]], put the cursor in the first paragraph and press Cmd/Ctrl+Opt/Alt+F. That paragraph stays as it is and the rest dims; the status bar says Focus: Block.
2. Move down with the arrow keys: in the block of math the whole `$$ … $$` is bright; in the callout the whole callout is, the list in it too.
3. Go to the List section: on the first item, it and the two items indented under it are bright; on an inner item, only that one.
4. Go into the code block: the whole block is bright.
5. Press Cmd/Ctrl+Opt/Alt+Shift+F for Section: everything under the cursor's heading is bright, the smaller headings below it too. Move to the Energy section and the bright part follows.
6. Right-click Focus in the status bar and choose Line. Select both lines of the first paragraph. Both stay bright. Hold Focus to see the whole text, then release it. The selection stays bright. Click in the text to clear the selection, then click Focus once to return to Block.
7. Turn on View > Typewriter Scrolling and type a few lines at the end of the practice note, pressing Enter each time: the line you type on stays in the middle of the editor. Clicking somewhere does not make the text jump.
8. Open [[focus_demo.py]] and, by Block, put the cursor in the method `grow`: only that method is bright; by Section, the whole class `Shape` is. On the `print` lines at the end, Block lights those lines without a blank line between them.
9. Open [[focus_demo.tex]]: a paragraph is a block, and in the `equation` environment the paragraphs joined to it and the whole environment light together; sections follow `\section` and `\subsection`.
10. Open [[sample.ipynb]] and click the code cell under Input. Block keeps the whole cell and its output bright. Section includes the Input heading and dims the next section, Math output. Line highlights the line you are editing. Press Esc and use ↑ and ↓ to move between cells. You can try this without running any code.
11. Press Cmd/Ctrl+Opt/Alt+F to turn it off when done.

Link previews and the scratchpad stay at full brightness.

Then open [[Exercises - Focus mode]]: each exercise checks itself.
