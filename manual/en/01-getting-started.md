# Getting started

Use Stemma for STEM notes, homework and lab reports. Write LaTeX math in Markdown, check a derivation, draw a molecule, [run a virtual experiment](26-labs.md) or open code beside your notes. Your files stay in ordinary folders, so you can open an existing Obsidian vault directly.

> [!tip] This manual
> Manual at the left end of the status bar opens this manual at any time, and so do Help > Stemma Manual and F1. The search box on the left searches every chapter. To try things out, use File > Open Sandbox: it has samples you can change and run for every feature.
> Type a word, then use ↑ or ↓ to cycle through the results and Enter to read the selected section. Esc clears the search and its highlights while keeping your place.

On Windows and Linux, the left sidebar button is at the far left of the title bar, followed by **File**, **Edit**, **View** and the other menus. If a menu is missing, look under **…** at the end of the row. Press F10 to open the first menu, use the arrow keys to move, Enter to choose and Esc to return to your work. On macOS, use the menu bar at the top of the screen.

## Opening a folder

Stemma works on a folder. On the welcome page, choose **Open Folder…** (Cmd/Ctrl+O) to see its files in the tree on the left. Stemma reopens your last folder at startup and restores the tabs and splits you used in it.

To explore first, choose **Sandbox** for the sandbox home page or **Learning Path** to pick an exercise. Select **Getting started** below these actions to expand the [welcome guide](23-exercises.md#the-welcome-guide).

- Recent folders: File > Open Recent lists them, and so does the welcome page while no folder is open; click one to open it. On a Mac, right-click Stemma in the Dock to open one in a new window. A folder that is gone is taken off the list when you click it; hover over a row and click its × to take it off, or empty the list with File > Open Recent > Clear Recently Opened.
- Several windows: File > New Window (Cmd/Ctrl+Shift+N) opens another window, and each window opens a folder of its own, such as math homework in one and physics notes in another. On the welcome page, Cmd/Ctrl-click a recent folder, or click the window icon at its right, to open it in a new window. A folder opens in one window only: if another window shows it already, that window comes to the front. The windows open when you quit open again at the next start.

- An Obsidian vault opens as it is: the attachment folder, the templates folder and the Callout Manager plugin's settings are read from `.obsidian/`.
- Click a file in the file tree to open it in the current tab, in place of the file there (as in Obsidian); Cmd/Ctrl-click it, click it with the middle button, or right-click > Open in New Tab to open it in a new tab. A file already open in another tab is brought to the front.
- Hold Cmd/Ctrl and hover over a file in the tree to [preview its contents](05-links.md#previews-on-hover) beside the file name. Keep the key down and move between files to preview each in turn. Clicking the preview title opens the file just like clicking its name.
- To select a range, click the first file or folder, then Shift-click the last. Only visible rows count. Shift-click another row or press Shift+↑/↓ to adjust the range from the same starting point. Esc keeps just the focused row.
- Drag the selection to a folder in the tree to move it, or right-click a selected row to copy paths (one per line) or move the selection to the Trash. A selected folder takes its contents with it. If the selection contains only files, you can also open them in separate tabs.
- Move to Trash checks for unsaved edits in the selected files and folders, including drawings, chemical structures and PDF annotations. Cancel is the default. Choose Save and Move to Trash to keep the latest edits. If you discard changes, only the last saved version can be recovered from the Trash.
- New file: Cmd/Ctrl+N, or right-click in the file tree. A name without an extension makes a note (`.md`).
- The icon before each file tells its type: notes, LaTeX, Python, Java, C/C++, notebooks, Mathematica notebooks, chemical structures, data, pictures and so on. A gray TeX icon is a file a LaTeX build leaves beside the `.tex` file (`.aux`, `.toc`, `.synctex.gz`…).
- Drag a file from the file tree to the center of a pane. When the whole pane lights up, drop it to open a tab there. Move toward the top, bottom, left or right edge to highlight just that half. Drop there to split only that pane and open the file on the highlighted side.
- If the file already has a tab in that pane, dropping it in the center brings the tab forward. Drop the same note or code file at an edge to see two places at once. Edits appear in both views.
- To insert links by dragging, turn off **Drag files to open tabs and splits** under Settings > General > Files and links. Drop a file from the tree into the text of a note to link it. Pictures and other embeddable files appear in the note.
- With either setting, drop a file on the tab bar to choose its place in the row. If the file is already open, its tab moves there.
- In the file tree you can drag files and folders, and right-click to rename, delete, reveal them in Finder (on Windows and Linux, the file manager) or copy their path. When a note moves or is renamed, the links to it change with it (see [Links and pictures](05-links.md)).

## The window

| Where | What |
| --- | --- |
| Title bar | The left sidebar button, the search box showing the folder name in the middle (Cmd/Ctrl+P), the right sidebar button, the palette and the settings button |
| Left sidebar | The tabs for finding your way: Files, Outline and Links. Cmd/Ctrl+\\ shows or hides it; drag its right edge to widen it |
| Tabs | Notes, code, PDFs, pictures, web pages and the settings open in tabs. Drag a tab to one side to see two side by side |
| Right sidebar | Formulas, Constants, Chemistry, Functions, Variables and Assumptions, [Problems](08-checking.md#the-problems-panel), [Timer](24-timer.md) (stopwatch, countdown, pomodoro), [To-Do](25-tasks.md), [Web Page](17-browser.md#the-web-panel-of-the-side-bars) and [Samples](11-running-code.md#check-an-assignment-with-samples) for checking programs. Use [Tablet Board](22-drawing.md#draw-with-an-ipad) for sketches from an iPad. The [scratchpad](21-scratchpad.md) tabs after them keep plots, calculations, structures, code and Markdown across restarts. Cmd/Ctrl+Opt/Alt+\\ shows or hides the sidebar. Drag its left edge to widen it |
| Output panel | Program output, sample comparisons, terminals and LaTeX messages. Cmd/Ctrl+J shows or hides it |
| Status bar | On the left, Manual and whether the file is saved; on the right, what there is to know about the file in front: errors and warnings, the word count, the cursor's place, the kind of file and more, depending on the kind of file (see [The status bar](#the-status-bar) below) |

Click the kind of file at the right of the status bar (such as Python or Markdown) for that language's menu, the same as the one in the menu bar.

## The status bar

The strip at the bottom of the window. On the left, Manual, the running or paused [timers](24-timer.md#they-keep-running) and whether the file is saved; on the right, what there is to know about the tab in front. When the window is too narrow for all of it, the items on the left go first.

- **Notes, code, LaTeX and plain text**: the errors and warnings (only when there are any; click to open the problems panel), the word count (notes and plain text), and the line and column of the cursor. With text selected, the position says "(120 selected)", or "(120 selected, 3 lines)" over several lines; with several cursors, "3 cursors" appears. **Click the position to go to a line**: type its number, or line:column (such as `42:7`), and press Return. Hovering over the position shows how many lines the file has.
  - The line ending: `LF` (as on macOS and Linux) or `CRLF` (a file from Windows), kept as it is when saving.
  - A LaTeX file also shows the engine it is built with (pdfLaTeX, XeLaTeX or LuaLaTeX): the one `% !TeX program = …` at its top asks for, or else the one in the settings. With Tectonic chosen in the settings it shows Tectonic, which uses its own XeTeX. A part of a larger document, with `% !TeX root = main.tex` at its top, shows "Main file: main.tex".
  - Just before the bell, the kind of file; click it for that language's menu.
- **Jupyter notebooks**: see [the status bar of a notebook](12-notebooks.md#the-status-bar), with the cell you are in, edit or command mode, the kernel and more.
- **PDFs**: the zoom and "Page 3 of 12"; click the page to type one to go to.
- **Pictures**: width × height in pixels.

## Text and configuration files

Text and source views show line numbers. A paragraph that wraps still has one number. The line number setting for notes only affects Markdown. JSON, YAML, TOML, INI, scripts and logs use a fixed-width font. The status bar names the format. Changing the file extension updates the layout and highlighting. Highlighting a language does not add a way to run it.

### Navigate and format JSON

Place the cursor in a field in a `.json` or `.jsonc` file. The path `JSON › cases › [1] › name` points to `name` in the second sample. Indices start at zero. Hover over an index to see the item number. Click any key or index in the path to jump to it. Use the arrows beside line numbers to fold objects and arrays. In a wide editor, use [code navigation](19-settings.md#color-themes-note-colors-and-fonts) on the right to jump to nearby multiline objects and arrays.

Syntax errors appear in the source and in the Problems panel. Click a problem to go to it. JSONC also accepts comments and trailing commas. **Format** indents by two spaces, preserving numeric spellings and comments. Undo it in one step. Fix syntax errors before formatting. Ordinary saves keep the layout. Files written by the [Samples panel](11-running-code.md#check-an-assignment-with-samples) use indentation unless it would take the file over 2 MiB.

### Edit CSV and TSV

These files open in **Table**. CSV uses commas and TSV uses tabs. Click a cell to edit it. Tab and Shift+Tab move between cells, Enter moves down and Shift+Enter starts a new line in the cell. Pasting inserts text into one cell. The editor quotes separators, double quotes and line breaks as needed. Use the buttons below the table to add a row or column.

Switch to **Source** to check the file. Both views share saves and undo history. A multiline field can span several source lines, so table and source numbers may differ. If quotes are malformed, the rectangular grid exceeds 5,000 cells or the text exceeds 500,000 UTF-16 code units, the file opens in Source.

### Preview HTML

Open an `.html` or `.htm` file. Choose **Preview** to see the current page, then **Source** to edit it. For example, `<link rel="stylesheet" href="theme.css">` loads a stylesheet beside the page. The static preview uses inline styles and relative links to CSS and `img` images within the workspace, including unsaved edits to open stylesheets. To keep the preview open, Cmd/Ctrl-click the CSS file in the file tree and edit it in a new tab. Scripts, form submission, navigation and external resources are disabled. CSS `@import` and local `url()` references do not load.

Try the examples in the sandbox under **D Code and notebooks > 08 Running code**. No compiler is needed.

## Notifications

Click the bell at the right end of the status bar to review the last 30 notifications in this window, including hints beside formulas. A dot marks new messages. The list lasts until you switch folders or close the window.

- Confirmations at the bottom right stay for three seconds and reminders for five. Rest the pointer on one to read it. Moving away starts the full time again. A repeat while the card is visible adds one to its count and restarts the timer. Once the card disappears, the next one starts at one with no count shown.
- Only adjacent matching entries combine in the list. If “Draft cleared” appears twice, then five more times after the card disappears, the list shows ×7 unless another message came between them. Each row shows the latest occurrence in local time, with the date for earlier days.
- Click × on a row to remove that entry alone. Clear history keeps alerts that still need attention.
- Press Esc while writing to dismiss a message. A completion list or dialog gets Esc first. A hint beside a formula also disappears when you type or move the cursor.
- If saving fails or the file changes on disk, the message stays in its editor. After dismissing it with ×, click the red save status to bring the actions back. Dismissing it preserves your edits.

## The command palette

When you cannot remember which menu has a command or what its keys are, press Cmd/Ctrl+Shift+P (or View > Command Palette…) and type its name.

- You can search for menu commands, settings pages and sections of this manual. Commands include those in the current file's Python, Java, C, C++, Jupyter, Markdown or LaTeX menu, as well as recent folders, sidebar tabs and drafts.
- How it searches: best first, a name equal to what you typed, then one that starts with it, one with a word that starts with it, and one that contains it. You can type just the first letters of the words (`wkout` finds Work Out Result). With the interface in Chinese, names also match the first letters of their pinyin, or the whole syllables. With words separated by spaces, each has to match, either the name or the menus above it: `symbolic simp` finds Edit > Symbolic Math > Simplify.
- Each row shows the menus it is under and, if it has some, its keys, so you pick them up as you go.
- Arrow keys choose, Return runs, Esc closes. With nothing typed, the commands you used last come first.
- Among equally good matches, commands come before settings pages, and those before manual sections.
- A character typed first makes it find something else:
  - `>` or nothing: commands.
  - `#`: the tags of all the notes in the folder (`#tag` in the text and `tags` in the properties), each with how often it is used. Return lists where a tag is used (tags under it, as `#tag/sub`, included), and Return again goes there; after the tag, a space and some text narrow the list by file. Folders left out of search under Settings > General are left out here too.
  - `:`: a line of the file in front, `:42` for line 42 and `:42:5` for its fifth column. The editor scrolls there and selects the line as you type; Return stays, Esc goes back to where you were.
- In Cmd/Ctrl+P, which finds files, `name:line` (as `notes:42`) opens the file at that line, and `>`, `#` or `:` typed first switch to the command palette.

## Arranging the sidebar tabs

Click **ⓘ** beside a panel title for help, even when the panel already has content. Press Esc, click outside the popover or use its close button to dismiss it.

Each icon at the top of a sidebar is a tab. In View, Ctrl+Cmd+1–9 (Ctrl+Shift+1–9 on Windows and Linux) open Files, Outline, Links, Formulas, Constants, Chemistry, Functions, Variables and Assumptions, and Problems on whichever side they are on. Open Timer, To-Do, Web Page, Samples and Tablet Board from the View menu.

Both sidebars keep their icons on one line. When space runs out, click **…** at the end of the row to see the remaining tabs in order. Choosing one keeps the order. If it is still in the list, **…** lights up and hovering over it shows the tab's name. Widen the sidebar to bring more icons back. Tabs you hide stay out of this list.

- **Reorder** by dragging a tab along its row. A blue line shows where it will go. Drop a tab on **…** to send it to the end. You can also drag a tab straight from the list onto either row, or right-click it in the list.
- **Move to the other side:** drag the tab onto the other sidebar's row of icons, or right-click it and choose Move to Right Sidebar or Move to Left Sidebar.
- **Hide:** right-click the tab and choose Hide This Tab. Right-click any tab, or the empty part of a row, for the Tabs submenu: it lists every tab, checked when it shows; click one to show or hide it. Opening a hidden tab with its keys shows it again.
- **Start over:** Restore Default Layout in the same menu, or Settings > Appearance > Sidebar tabs, where you can also choose each tab's side and whether it shows.
- The arrangement is the same in every window and stays after a restart. A thin line separates tabs of different kinds (finding your way, resources, drafts).

## Tabs

Hold Cmd (Ctrl on Windows and Linux) and hover over a file tab at the top to [preview the file](05-links.md#previews-on-hover). Keep the key down and move along the tabs to preview each file in turn. Click the preview title to switch to that tab. Turning off link previews also turns off tab previews.

Right-click a tab:

- Close, Close Other Tabs, Close Tabs to the Right and Close All Tabs act on the tabs of that one split.
- Split Right moves the tab into a new split on the right (when its split has more than one tab).
- Open Another View on the Right shows the same file again in a new split on the right, see [The same file side by side](#the-same-file-side-by-side) below.
- A file's tab also has Rename… (type the new name in the tab itself, Enter to keep it, Esc to give up; links to the file change with it), Show in File Sidebar (opens the sidebar and the folders above the file, and selects it), Reveal in Finder, Copy Path, Copy Relative Path and Move to Trash.
- Right-click a file tab or a single file in the tree to see its [history](16-organizing.md#file-history), copy a wiki link (an embed link for pictures, drawings, structures and PDFs), or choose Duplicate Saved File. The copy goes beside the original. Stemma adds a number if the name is taken. Choose Save first to include pending edits.
- Export a note as PDF, LaTeX, LaTeX with a PDF build, or a Mathematica notebook. Run or check a program, run it in a terminal, build a LaTeX file, view build messages or export a notebook as a Python or JShell script.
- Open a PDF or supported picture in the PDF toolbox, or recognize text and math in a local picture.
- Right-click a web page's tab to reload, mute, clip the page to a note or copy its address.

Right-click empty space on the tab bar or the empty workspace after closing the last tab to create a file, open a browser tab or reopen a closed file or page. Right-click a folder in the file tree to search that folder and its subfolders or start a terminal there.

A middle click on a tab closes it too.

## The same file side by side

When you are reading the end of a file and want to look at a place near its start, open a second view of the same file on the right:

- Right-click its tab and choose Open Another View on the Right, or choose View > Open Another View on the Right (Cmd+Opt+S). The new view starts where the tab was; each view scrolls on its own and has a cursor of its own.
- In the [outline](16-organizing.md#outline), click a heading with Opt held (Alt on Windows and Linux), or right-click it and choose Open Beside: the view beside goes straight to that section. If a view of the file is already beside, that one is used rather than a new one.

Both views can be edited. What you type in one shows in the other at once, and the file is saved once. Close either one and the other goes on editing and saving. Notes, code and LaTeX files can be opened twice like this; PDFs, pictures and notebooks cannot.

## The sandbox

**File > Open Sandbox** opens a temporary folder. Start with “01 A library flashcard” in **00 Worked examples**. Each of the 12 examples shows a finished note, how to make it from scratch and a variation to try.

To practise a single skill, open the [learning path](23-exercises.md). Its six groups (A–F) match the file tree. You can move on after the basics. Optional exercises have a separate count. To reproduce the launch in the README, try the first exercise in **C Chemistry and labs > 33 Motion, fields and waves** and compare 30° with 60°.

To keep the files, choose **File > Save a Copy of the Sandbox…** and pick a folder outside the sandbox. Look for Sandbox and Leave just to the left of the right sidebar button in the title bar. When space is tight, a flask icon replaces the Sandbox label. Leave stays visible. Clicking Leave in the title bar, opening another folder or quitting Stemma deletes the practice files and their history. Your progress remains. Sidebar and format bar layouts are temporary in this window. Other settings, drafts and tasks are shared with your regular workspace.

## Finding the version and build commit

Choose **Help > About Stemma** on Windows and Linux, or **Stemma > About Stemma** on macOS. You can also press Cmd/Ctrl+Shift+P and search for **About Stemma** in the command palette.

Test builds can share a version number. Click the short commit ID to see the commit on GitHub. To report a problem, click **Copy version info** and paste the version, operating system and full commit ID into your report.

If you built Stemma with uncommitted changes, **Local changes** appears beside the commit and in the copied text. If Git information was unavailable at build time, the commit reads **Unknown**.

## Checking what is installed

Click the language in the status bar and choose **Check Environment…**. Check the compiler or interpreter, language tools, formatter and notebook kernel separately. A course JDK can compile code even when it is too old for the Java notebook (17+) or JDT LS runtime (25+). A missing formatter does not block Run.

On the welcome page, choose **Environment** at the top right. Under **Check tools**, expand a task such as **Run code** to see the tools it needs and how to install them. Select **Show each program** for the full list. Only install what your task needs.

Notes, math, plots and PDF export need nothing else installed. Running code, notebooks, symbolic math and building LaTeX use programs on your computer, and Stemma does not take for granted that they are there. Help > Check Environment… (the same as Settings > General > Environment) checks each one:

| Item | Used for |
| --- | --- |
| Python | Running Python files and code blocks; the three items below are installed into this Python |
| Jupyter kernel (ipykernel) | Python notebooks |
| SymPy | [Symbolic math](09-symbolic.md), and Work Out Result for what numbers cannot do |
| Matplotlib and NumPy | Pictures in notebooks and Python code (optional) |
| JDK | Compiling and running Java assignments, JShell and Java notebooks (JDK 17+) |
| C++ compiler, C compiler | Running C++ and C (clang on a Mac, gcc on Windows and Linux) |
| LaTeX | Building `.tex` files to PDF (with latexmk or Tectonic, as chosen under Settings > LaTeX) |
| clangd | Completions and errors as you type in C and C++ (optional) |

- What is found shows its version or path; what is not is red. Open How to install for the steps on this computer (macOS, Windows or Linux): commands have a copy button, and web pages open in the system's browser.
- The **Matplotlib and NumPy** row lists a version for each package. If only one is available, you can still see its version and the missing package appears in red. The Jupyter row works the same way for `ipykernel` and `jupyter_client`.
- Commands that install Python packages name the full path of the Python chosen under Settings > Run, so that the packages go where Stemma looks. If pip says the environment is externally managed (Homebrew's Python, or a recent Linux's own), make a virtual environment as shown, and choose it in the settings.
- Press Check Again once something is installed. A newly installed compiler or LaTeX is sometimes found only after quitting and opening Stemma again.
- Which Python and compilers are used is chosen under Settings > Run; see [Running code](11-running-code.md).

## Language and appearance

- Choose the interface language under Settings > General (follow the system, 中文 or English); it changes at once. This manual, the sandbox and the offline documentation follow the interface language.
- With a folder open, click the palette to the left of the gear in the title bar to choose System, Light or Dark and pick a color theme. Settings > Appearance also has the text size and note width.
- Every setting is in [Settings](19-settings.md), and the keys are in [Keyboard shortcuts](20-shortcuts.md).
