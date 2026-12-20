# Writing and the workspace

[简体中文](../zh-CN/writing.md) · [Back to the README](../../README.md)

What every note gets, whatever you study: an editor that reads like the finished page, works with your Obsidian vault as it is, and keeps the things you reach for (search, an outline, links, a scratchpad, PDFs, a browser) beside the note instead of in other apps.

- [Writing](#writing)
- [Focus](#focus)
- [Timing your work](#timing-your-work)
- [Finding your way](#finding-your-way)
- [At home in your Obsidian vault](#at-home-in-your-obsidian-vault)
- [Checks in one place](#checks-in-one-place)
- [The scratchpad and drawing](#the-scratchpad-and-drawing)
- [PDFs: reading, marking and handing in](#pdfs-reading-marking-and-handing-in)
- [The window, your way](#the-window-your-way)
- [Learning Stemma](#learning-stemma)

What Stemma does for each subject is in [math](math.md), [physics](physics.md), [chemistry](chemistry.md) and [programming](programming.md).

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
- **File history** keeps snapshots of the kinds of file you choose, and can bring back deleted files.

## Focus

![Focus mode: the paragraph being written stays clear and the rest of the note is dimmed](../images/en/focus-mode.png)

- **Focus mode** (⌥⌘F, or Ctrl+Alt+F) leaves the part you are writing as it is and dims the rest: the line, the block (a paragraph, formula, list item, or in code the function you are in), or the whole section under the heading.
- **Typewriter scrolling** keeps the line you are typing in the middle of the editor.
- A **heading path** at the top of the editor shows which section you are in once you scroll, with math typeset, and takes you back up with a click.

## Timing your work

![A pomodoro under way in the Timer tab of the right sidebar, with a stopwatch and the pomodoro both showing in the status bar](../images/en/timer.png)

The **Timer** tab of the right sidebar (View > Timer) has three timers that can run at once:

- A **stopwatch** with laps, newest first, the fastest green and the slowest red: handy for how long each problem took.
- A **countdown** from a preset (1 minute to 90 minutes) or a length you type, as `25`, `1:30` or `1h 20m`, with +1 for one more minute.
- A **pomodoro** timer: 25 minutes of focus, 5-minute breaks and a 15-minute break after every fourth, all adjustable, with the focus sessions you finished today counted.
- Stemma keeps the time, not the window: timers go on when you switch tabs, hide the sidebar or close the window, and the stopwatch even through a restart. The **status bar** shows each one that runs; click it to come back.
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
- **English spelling and grammar** are checked on your computer with Harper, nothing sent anywhere. Stemma recognizes about 1,750 scientific terms and checks spelling in Python and C/C++ code comments. It skips formulas, inline code, links and Chinese.
- **Export to PDF** says so before you hand in a note that still has errors.

## The scratchpad and drawing

![The calculator in the scratchpad works out the speed of a falling stone and the gravity at the Earth's surface from physical constants, and a result goes into the note](../images/en/calculator.gif)

A bar on the right (⌥⌘\\, or Ctrl+Alt+\\) holds drafts for what you only need for a moment. They keep through a restart until you clear them, and any of them can be saved as a document or put into the note:

- a **calculator** that knows the physical constants, a **plot** draft, a **structure** draft, a **code** draft (Python cells or a short program), a **Markdown** draft, and a **drawing board**.

**Drawing** with Excalidraw is built in: `.excalidraw` files open as a whiteboard, show as pictures in the notes that embed them and in their PDFs, can hold typeset formulas, and Obsidian's `.excalidraw.md` drawings open and save as they are.

## PDFs: reading, marking and handing in

![The Export to PDF dialog with paper, margin and font settings beside a preview of the pages](../images/en/pdf-export.png)

- **Read PDFs** in a tab beside your notes: search, go to a page, follow links, and invert the colors for reading in the dark.
- **Mark them** with a highlighter and a pen; the marks are saved in the PDF, so other readers show them too. Edit a PDF's bookmarks and save them into it.
- **Export a note to PDF** as it reads, with paper size, margins, fonts, header and footer, page breaks and bookmarks, and a live preview of the pages.
- **Or export it to LaTeX** with rules you set (document class, preamble, how each callout becomes an environment), and build it with latexmk or Tectonic. `.tex` files can be edited and built directly, with the PDF beside them and SyncTeX both ways.

## The window, your way

- Panes you can split and arrange freely; tabs with a right-click menu that narrow as they fill the strip.
- Sidebar pages you can drag between the left and right sidebars, hide or show.
- Several folders, each in a window of its own, and recent ones under File > Open Recent.
- A **web browser** in tabs, with an ad blocker and Chrome extensions, so references and course pages open next to your notes.
- A status bar that fits the file in front: words and the selection in a note, the cell and kernel in a notebook, the page and zoom in a PDF.
- Light and dark looks, an interface in English and Simplified Chinese, and settings you can search.

## Learning Stemma

![Two exercises in a note: one done and green, the other still to do](../images/en/exercises.png)

- The **sandbox** (File > Open Sandbox) is a folder of samples for every feature, thrown away when you leave, so you can try anything.
- **Exercises that check themselves** in every sandbox folder turn green once you have done what they ask, and a **learning path** orders them in five stages. You can write your own exercises in any note.
- The **manual** (F1, or Manual at the left of the status bar) explains every feature and lists the shortcuts, with nothing to download. You can also read it [here](../../manual/en/01-getting-started.md).
