# Writing and the workspace

[简体中文](../zh-CN/writing.md) · [Back to the README](../../README.md)

Turn a passage from a paper into a note, rearrange a draft and check the file you will hand in. The [theme gallery](#theme-gallery) shows the same report in every light and dark theme.

- [Reading and collecting sources](#reading-and-collecting-sources)
- [Writing](#writing)
- [Revising a draft](#revising-a-draft)
- [Focus](#focus)
- [Tasks and timers](#tasks-and-timers)
- [Finding your way](#finding-your-way)
- [At home in your Obsidian vault](#at-home-in-your-obsidian-vault)
- [Checks in one place](#checks-in-one-place)
- [The scratchpad and drawing](#the-scratchpad-and-drawing)
- [Handing in your work](#handing-in-your-work)
- [The window, your way](#the-window-your-way)
- [Learning Stemma](#learning-stemma)
- [Theme gallery](#theme-gallery)

What Stemma does for each subject is in [math](math.md), [physics](physics.md), [chemistry](chemistry.md) and [programming](programming.md).

## Reading and collecting sources

- Open a PDF beside a note. Search, follow a link, edit bookmarks or invert the page colors for reading at night. The pen and highlighter save marks in the PDF, so other readers can show them too.
- Click **Read selection** in the PDF toolbar and draw a box around one formula or paragraph. **Math only** returns LaTeX. **Text and math** returns Markdown. **Text only** reads printed words with RapidOCR. Review line order and formula boundaries before inserting. The [local recognizer](../../manual/en/03-math.md#recognizing-text-and-math-in-pictures) also accepts screenshots, images and the clipboard. Install a model first.
- In the built-in browser, click the scissors to [clip the article](../../manual/en/17-browser.md#clipping-pages), or select the part you need and right-click. The note keeps the source URL, available author and publication details, downloaded images and recognizable math as LaTeX. Try the examples in sandbox folder **E Reading and writing > 28 Formula recognition and clipping**.

## Writing

![A table edited right in one of its cells, the rest of the table still typeset](../images/en/table-editing.png)

- **Four ways to edit a note**, from a live preview that hides Markdown marks until the cursor reaches them to plain source. **Reading View** keeps the same formatting as Live Preview. You can also read the source with or without syntax highlighting.
- **Tables edited in their cells**, as in Obsidian: click a cell and type, with Tab and Enter to move on and new rows added at the end. Formulas, links and snippets work in cells, and the table lines up as you type.
- **Drag blocks to move them**: a handle appears beside a paragraph, list item, formula, code block or table, and a blue line shows where it will go. List items take the items under them, and numbered lists are renumbered.
- **Resize pictures by dragging** their corner; the width is written as Obsidian writes it.
- **Text color** in eight colors that suit both looks, **centering**, and **pasting a web address over text** to make a link.
- A **format bar** above the editor with the buttons you choose, and a **context menu** that offers what fits where you click: formatting, Work Out Result on a formula, documentation for a name in code.
- **Spaces between Chinese and English** added with one command, or when you press Cmd/Ctrl+S. Autosave leaves the spacing alone.
- **Saving when you say so:** edits wait for ⌘S (Ctrl+S), and closing asks about unsaved files. Turn on saving as you type in the settings if you prefer.

## Revising a draft

1. Select **Paragraph summaries** in [Outline](../../manual/en/16-organizing.md#outline). Each first sentence gives you a quick way to find a passage. Replace it with your own summary if you like. Custom summaries stay on this computer and out of the manuscript.
2. Choose **Reorder paragraphs**. Drag the conclusion above a table and see if the argument reads better. Lists, tables, callouts and code blocks move together with their contents. **Apply order** commits the changes in one edit you can undo.
3. To recover just the old conclusion, open [File History](../../manual/en/16-organizing.md#file-history), compare a snapshot and click **Restore this change** next to the lines you want. If another app edited the file while you were writing, compare both versions first. **Save my copy** keeps both.
4. Use **Edit > Read Aloud** to listen to a selection or continue from the cursor. Set `word-goal: 1000-1200` or `page-goal: 4` in the note properties. The [status bar](../../manual/en/02-editing.md#word-goals) tracks progress. Its page count is an estimate, so check the PDF preview for the final layout.

Try these tools in sandbox folder **E Reading and writing > 29 Writing tools**.

## Focus

![Focus mode: the paragraph being written stays clear and the rest of the note is dimmed](../images/en/focus-mode.png)

- **Focus mode** (⌥⌘F, or Ctrl+Alt+F) leaves the part you are writing as it is and dims the rest: the line, the block (a paragraph, formula, list item, or in code the function you are in), or the whole section under the heading.
- **Typewriter scrolling** keeps the line you are typing in the middle of the editor.
- A **heading path** at the top of the editor shows which section you are in once you scroll, with math typeset, and takes you back up with a click.

## Tasks and timers

![A pomodoro under way in the Timer tab of the right sidebar, with a stopwatch and the pomodoro both showing in the status bar](../images/en/timer.png)

Open **View > To-Do**. Make a group called `physics` and type `Check the flight times #physics @fri`. The task goes to that group with a Friday deadline. The badge counts tasks due today or overdue. Your list follows you across windows and folders. [Quick capture and groups](../../manual/en/25-tasks.md).

In **View > Timer**, you can run all three timers together.

- A **stopwatch** with laps, newest first, the fastest green and the slowest red: handy for how long each problem took.
- A **countdown** from a preset (1 minute to 90 minutes) or a length you type, as `25`, `1:30` or `1h 20m`, with +1 for one more minute.
- A **pomodoro** timer: 25 minutes of focus, 5-minute breaks and a 15-minute break after every fourth, all adjustable, with the focus sessions you finished today counted.
- Switch tabs or hide the sidebar and the timers keep going. Click a running timer in the status bar to see the controls.
- A soft **chime** and a system **notification** tell you when time is up, each of which you can turn off.

## Finding your way

![The command palette found Work Out Result from the letters wkout, with its menus and its keys](../images/en/command-palette.png)

- The **command palette** (⇧⌘P, or Ctrl+Shift+P) finds every command, every page of the settings and every section of the manual. Type the first letters of the words (`wkout` for Work Out Result), or pinyin initials in Chinese (`scjg` for 算出结果).
- **Search** the names and the text of every file, with filters for folders; **replace in files** with a preview of every change, regular expressions, and one Undo for all of it.
- An **outline** of headings with math typeset, which can stay pinned on one file, preview a section when you hold ⌘ (Ctrl) over it, and open it in a second view of the file. Notebooks list their cells, and PDFs their bookmarks, which you can edit and save into the PDF.
- **Back and forward** in every tab (⌘⌥← and ⌘⌥→, or Ctrl+Alt+← and →), across links, definitions and search results.
- **The same file side by side** in two views, edited in both at once.

## At home in your Obsidian vault

![A note whose link to projectile.py#projectile_range shows a preview of that function's code](../images/en/link-preview.png)

- Open your vault as it is. `[[links]]` are clickable, complete as you type, and follow a note when you rename or move it; pictures show in place; callouts, footnotes, `==highlights==`, `%%comments%%`, tags and properties all work, and so do drawings from Obsidian's Excalidraw plugin.
- **Hold ⌘ (Ctrl) over a link** to preview what it points to: a note or a heading in it, a page of a PDF, a structure, a notebook, or a function or lines of a code file. Previews can be edited in place.
- A **links panel** with backlinks and unlinked mentions, each shown in context with math typeset, searchable and foldable by note.
- What popular plugins add comes built in: templates, tables that line up as you type, your own callout kinds, and LaTeX Suite's snippets.

## Checks in one place

![The Problems panel listing a step that is wrong, a misspelled word, a unit mismatch and an unbalanced equation in a homework note](../images/en/problems.png)

- The **Problems** panel lists what every check has found, in the file in front or in every open file: wrong steps and units, unbalanced equations, English spelling and grammar, what the Python and C++ language servers find, and LaTeX build errors. Click one to go there.
- **Spelling and grammar** run locally with Harper. In mixed Chinese and English text, short English phrases get spelling checks and complete English sentences can get grammar checks. Look up a word or find a synonym from the context menu.
- The PDF and Word export dialogs list source issues before you save a copy.

## The scratchpad and drawing

![The calculator in the scratchpad works out the speed of a falling stone and the gravity at the Earth's surface from physical constants, and a result goes into the note](../images/en/calculator.gif)

The [scratchpad](../../manual/en/21-scratchpad.md) keeps six drafts across folders, windows and restarts. Continue a calculation from another window or save a draft as a document. Sandbox windows share the same contents.

- Choose **Plot**, **Calculator**, **Structure**, **Code**, **Markdown** or **Drawing board**. Use the diagonal arrows on a plot, structure, Markdown draft or drawing board in the right sidebar to expand it across the editor. Exit full screen to return to your note.

**Drawing** with Excalidraw is built in: `.excalidraw` files open as a whiteboard, show as pictures in the notes that embed them and in their PDFs, can hold typeset formulas, and Obsidian's `.excalidraw.md` drawings open and save as they are.

## Handing in your work

### PDF for Gradescope

![The Export to PDF dialog with paper, margin and font settings beside a preview of the pages](../images/en/pdf-export.png)

Adjust paper, margins, fonts, headers, footers and bookmarks while watching the preview. Turn on [Homework mode](../../manual/en/15-pdf.md#handing-in-homework) to start each problem on a fresh page. Choose headings or problem callouts as boundaries. After uploading the PDF to Gradescope, use the page list to select the correct pages for each question.

For scanned work, the [PDF toolbox](../../manual/en/15-pdf.md#the-pdf-toolbox) turns photos into pages. Merge files, split out a range, reorder sheets and rotate sideways pages before submission.

### Word for editing

Open `Word sample.md` in sandbox folder **E Reading and writing > 12 PDF**. Choose **File > Export Word document (.docx)…**. The dialog separates errors in the source from items that need a different representation in Word.

![Word export shows a source error on line 9 and an equation that will stay as LaTeX on line 11](../images/en/word-export.png)

- **Line 7** contains a fraction and a matrix. Word can edit both equations. Tables and footnotes remain editable too.
- **Line 9** says `3+5=9`. Click the warning to go back, correct the sum and open the dialog again.
- **Line 11** uses `\overbrace`. This formula stays as LaTeX text. The [Word export guide](../../manual/en/15-pdf.md#exporting-a-word-document) also explains when an image becomes a description.

### LaTeX for source files

Choose a document class, preamble and environments for callouts. Export the `.tex` file, or edit an existing one and build it with latexmk or Tectonic. Use [SyncTeX](../../manual/en/14-latex.md#synctex-both-ways) to jump from a line to the PDF, or Cmd/Ctrl-click the PDF to return to the source.

## The window, your way

- Drag a file from the tree to the edge of an editor to split the pane. Cmd/Ctrl-click a file to open it in a new tab.
- Sidebar pages you can drag between the left and right sidebars, hide or show.
- Several folders, each in a window of its own, and recent ones under File > Open Recent.
- A **web browser** in tabs, with an ad blocker and Chrome extensions, so references and course pages open next to your notes.
- A status bar that fits the file in front: words and the selection in a note, the cell and kernel in a notebook, the page and zoom in a PDF.
- Choose English or Simplified Chinese. Search settings by name or use the [theme gallery](#theme-gallery) to choose a look.

## Learning Stemma

![Two exercises in a note: one done and green, the other still to do](../images/en/exercises.png)

- Choose **File > Open Sandbox**. In **00 Worked examples**, try “03 A campus column in PDF” to set a word limit, add a footnote and preview the page. It’s one of 12 step-by-step projects.
- To keep your work, choose **File > Save a Copy of the Sandbox…** before you leave. Exiting deletes practice files and their history while keeping exercise progress. Drafts and personal tasks are shared with your regular workspace.
- The [learning path](../../manual/en/23-exercises.md) groups exercises by topic (A–F), just like the file tree. A completed exercise turns green. To try the projectile experiment, start with **C Chemistry and labs > 33 Motion, fields and waves**.
- Press **F1** to search the [manual](../../manual/en/01-getting-started.md) and look up shortcuts offline.

## Theme gallery

With a folder open, click the palette in the title bar. Hover over a tile or use the arrow keys to preview the theme on the current note. Click a tile or press **Enter** to apply it. **Esc** cancels the preview. The System, Light and Dark controls take effect immediately.

![The palette showing theme previews over the current note](../images/en/palette.png)

In **Settings > Appearance**, choose separate themes for light and dark. For example, use Graph paper by day and Blueprint at night. The palette then changes only the current look.

[Appearance settings](../../manual/en/19-settings.md#color-themes-note-colors-and-fonts) let you adjust fonts, headings, math and code colors. You can hide paper patterns or heading decorations, or keep illustrations still by switching off their motion. Illustrations stay out of the file and the exported PDF.

Compare all 11 themes on the same projectile report. Click an image for a closer look. The last two pairs are Christmas and New Year 2027.

| Light | Dark |
| --- | --- |
| **Stemma**<br>![Projectile report in Stemma (light)](../images/en/theme-stemma-light.png) | **Stemma**<br>![Projectile report in Stemma (dark)](../images/en/theme-stemma-dark.png) |
| **Glacier**<br>![Projectile report in Glacier (light)](../images/en/theme-glacier-light.png) | **Nebula**<br>![Projectile report in Nebula (dark)](../images/en/theme-glacier-dark.png) |
| **Paper**<br>![Projectile report in Paper (light)](../images/en/theme-paper-light.png) | **Ink**<br>![Projectile report in Ink (dark)](../images/en/theme-paper-dark.png) |
| **Catppuccin Latte**<br>![Projectile report in Catppuccin Latte (light)](../images/en/theme-catppuccin-light.png) | **Catppuccin Mocha**<br>![Projectile report in Catppuccin Mocha (dark)](../images/en/theme-catppuccin-dark.png) |
| **Rosé Pine Dawn**<br>![Projectile report in Rosé Pine Dawn (light)](../images/en/theme-rose-pine-light.png) | **Rosé Pine Moon**<br>![Projectile report in Rosé Pine Moon (dark)](../images/en/theme-rose-pine-dark.png) |
| **Graph paper**<br>![Projectile report in Graph paper (light)](../images/en/theme-graph-light.png) | **Chalkboard**<br>![Projectile report in Chalkboard (dark)](../images/en/theme-graph-dark.png) |
| **Tracing Paper**<br>![Projectile report in Tracing Paper (light)](../images/en/theme-blueprint-light.png) | **Blueprint**<br>![Projectile report in Blueprint (dark)](../images/en/theme-blueprint-dark.png) |
| **Porcelain**<br>![Projectile report in Porcelain (light)](../images/en/theme-porcelain-light.png) | **Amber Glass**<br>![Projectile report in Amber Glass (dark)](../images/en/theme-porcelain-dark.png) |
| **Orchard**<br>![Projectile report in Orchard (light)](../images/en/theme-orchard-light.png) | **Fireflies**<br>![Projectile report in Fireflies (dark)](../images/en/theme-orchard-dark.png) |
| **First Snow**<br>![Projectile report in First Snow (light)](../images/en/theme-christmas-light.png) | **Pine Night**<br>![Projectile report in Pine Night (dark)](../images/en/theme-christmas-dark.png) |
| **Daybreak**<br>![Projectile report in Daybreak (light)](../images/en/theme-new-year-2027-light.png) | **Midnight**<br>![Projectile report in Midnight (dark)](../images/en/theme-new-year-2027-dark.png) |
