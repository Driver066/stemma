# Changelog

[中文](CHANGELOG.zh-CN.md)

All of these versions were made in December 2026. 0.1.0, 0.5.0, 0.6.0, 0.6.1, 0.6.2, 0.7.0, 0.8.0, 0.8.1, 0.8.2, 0.8.3, 0.9.0, 0.9.1, 0.10.0, 0.11.0, 0.11.1, 0.11.2, 0.12.0, 0.13.0, 0.13.1, 0.13.2, 0.13.3, 0.14.0, 0.14.1, 0.14.2, 0.14.3, 0.15.0, 0.16.0, 0.16.1, 0.16.2, 0.17.0, 0.17.1 and 0.17.2 were published as releases. 0.2, 0.3 and 0.4 were stages of work on main, and what they added is in 0.5.0.

## 0.17.2 — Fit a line to table data and return to a passage from a task

- Select two columns of readings in a Markdown table and choose **Fit line** to see the slope, intercept and R². Insert an editable scatter plot below the table. After correcting a reading, choose **Refresh from table** to update the plot.
- Edit CSV and TSV files in a table or switch to **Source**. Both views share undo history. Preview local HTML with unsaved changes to linked stylesheets. The preview blocks scripts and external resources.
- Text files now show line numbers. Click a key or array index in the JSON path to jump to it. Format JSON and JSONC and find syntax errors in **Problems**. Code themes and navigation also cover configuration files and web pages.
- Choose **File > Add Task at Current Location…** to link a task to a passage or PDF page. Click the location under the task to return to it in the original folder.
- Hover over the word count to see separate totals for the main text and footnotes, and how many words you have left or are over the limit. To exclude footnotes from just one essay, add `word-count-skip: [footnotes]` to its front matter.
- When you reopen a notebook, Stemma uses local run records to flag changed code and cells run out of order. It tells you when it has no matching record for an output.

## 0.17.1 — More precise clicks in notebook Markdown

- In Live Preview, click a line in a quote or code example to edit that line. Click a number in a table to place the cursor where you clicked. Switching cells preserves the horizontal scroll position of wide tables and keeps expanded callouts open.
- Click a plot to inspect a point or drag to pan. Choose **Edit** to change the plot source. When you edit a display equation, the preview appears below its source.
- Selections stay visible across the title and body of a themed callout. At zoom levels such as 150%, the editor and right sidebar tabs stay aligned when you jump to a location in a note.

## 0.17.0 — Breakpoints, Markdown in notebooks and full-page OCR

### Debugging and checking assignments

- Click beside a line number or press Shift+F9 to set breakpoints in a Python, Java, C or C++ source file. Press F9 to pause at those lines, inspect local variables and the call stack, then step through the program. Without breakpoints, F9 stops at the cursor. Stemma remembers breakpoints by folder and file. C and C++ need GDB or LLDB.
- Press Shift+F12 on a name to find its declaration and uses. In a source file, press F2 to preview a rename across the workspace. Renaming a public top-level Java class also renames its file. For a matching top-level name in Python, C or C++, you can opt to rename the file too.
- Check Java assignments against saved samples and rerun just the failures. Each sample starts a fresh JVM in its own folder. For a C++ assignment with several source files, save a named build profile for each set of files you want to compile together.
- Python selections run in a separate prompt for each script folder and interpreter. The environment check now lists compilers, language servers, formatters and notebook kernels separately. Turning off automatic suggestions keeps diagnostics and navigation available.

### Working in a notebook

- Click a paragraph to edit it in Live Preview. Move to another cell to see the formatted text. Paste pictures into a Markdown cell, edit tables and refer to an equation in an earlier cell. The seven views from notes now apply to the whole notebook.
- Press Cmd/Ctrl+F to search the current cell or the entire notebook. Select **Include outputs** to find printed results and errors. After you switch kernels, saved results show which kernel produced them until you clear or rerun the cell.
- Export C and C++ cells to a source file with `// %%` between cells and Markdown as comments. For Java, open the exported `.jsh` file and press F5 to run it in a fresh JShell.

### Reading and writing

- Zoom in on a PDF and choose **Read whole page** to capture the entire page. **Text only** uses RapidOCR offline for printed English and Chinese. Join wrapped lines when copying or inserting text while keeping your line breaks in the editor. **Include source link on insert** adds a link back to the PDF page.
- Right-click a local PNG or JPEG in a note and choose **Edit Image…**. Crop, rotate or apply **Scan look**, then save a copy for just this occurrence. To read a formula, select it and choose **Recognize math in selection** without saving a copy.
- Press Cmd/Ctrl+Shift+Backspace to return to the last edit across files, even after closing a tab. Press again for earlier edits. In Focus Mode, selected lines stay bright. Hold the Focus button to see the whole pane at full brightness.
- To copy a calculator result into a report, choose 3, 4 or 6 significant figures with units. The calculator keeps the full precision for later calculations.

### Settings and study time

- Search Settings for a command or shortcut. **Show in context** opens the matching setting on its page. **Back to results** restores your place. In **General**, automatic saving has its own switch. A separate group lists actions that run only when you press Save.
- Click **Due** in To-Do to see overdue tasks and those due today. Link a task to the stopwatch, countdown or Pomodoro timer to see your total time on it. Overlapping time counts once. Pause and resume from the status bar.
- The sandbox tracks optional practice separately. Complete the basics to finish a lesson, then try the same file-based assignment in Python, Java and C++.

## 0.16.2 — Editable Word equations, safer saves and tool selection

### Writing and exporting

- Matrices, piecewise functions, sums and vectors now export as editable Word equations. Before saving, select a conversion notice to jump to a formula that will stay in LaTeX or an image that will become text. Tables keep their column alignment and repeat their headings on the next page.
- If another program edits a file while you are working on it, choose **Compare changes**. **Save my copy** keeps both versions. When exporting LaTeX again, you can compare a hand-edited file and give the new export a different name.
- Moving a folder to the Trash now checks for unsaved drawings, structures and PDF annotations. If saving fails, the whole selection stays in place. **Replace All** shows how many files it affects and waits for a deliberate click or key press.

### Running code and using notebooks

- For standalone C and C++ files, clangd asks the compiler selected in **Settings > Run** where to find system headers. Project compilation databases take priority. New terminals search the selected Python, compiler and JDK folders first. Existing terminals keep their environment.
- Edit a program after running it and **Code changed · Previous output** appears above the old result. **Run again** runs the file named in Output, even if you have switched tabs.
- The welcome page groups setup steps by task. **Check Environment** lists individual Python package versions, and Run settings show which C/C++ kernels are available. If a notebook is missing Jupyter packages, you can switch Python or check again after installation without losing previous output.
- Focus mode in notebooks can highlight a line, a cell and its output, or a section under a Markdown heading. Typewriter scrolling keeps the line you are editing near the middle of the pane.

### Keeping the workspace readable

- The editor and PDF export can each merge a matching file name and opening heading. The sidebars leave room for the note in a narrow window. Expand a drawing, structure, plot, Markdown draft or web page with the diagonal arrows and keep the file tree in reach.
- Choose which theme decorations to show. Sidebar, note corner and footer illustrations have separate motion controls. Block drag handles stay below the tabs and heading path.
- Sandbox exercises track progress separately from personal folders. Save a copy before leaving to keep your files. Changes to the sidebar and format bar layouts stay in the sandbox unless you apply them to your settings.

## 0.16.1 — Theme previews, paragraph summaries and drawing fixes

### Finding your way around a note

- With a folder open, click the palette beside Settings in the title bar. Hover over any of the 11 themes or use the arrow keys to preview it on your note. Press Enter to apply or Esc to cancel the preview. System, Light and Dark take effect immediately. If you use separate themes for light and dark, the palette changes only the one on screen.
- The illustration beside the title can move after you pause for four seconds. In split view, only the active note’s illustration moves. Typing or dragging to select text stops the motion. To keep the picture still, turn off **Note corner motion** in **Settings > Appearance**.
- Click **ⓘ** beside a sidebar title for help, even when the panel is full. In **Problems**, a file icon means no file is open and a check mark means the checks found no problems. In **Plot Draft**, enter one equation per line above the plot.

### Revising a draft

- In **Outline > Paragraph summaries**, headings show their level, callouts show their title and task lists show progress and the first unfinished task. Find a table by its column headings or a code block by its language and first nonblank line. Counts and heading levels stay visible when you write your own summary.
- **Reorder paragraphs** now asks before combining lists and blocks moves that would turn a divider into file properties or make a code block swallow later text.

### Drawing and exporting

- Drawing tools show their shortcuts and wrap onto another row in narrow panes. When you open a large drawing beside a note, the view zooms out to fit it.
- Select a formula on a drawing and click **Σ**. The preview matches the picture on the board. A LaTeX error leaves the original intact. For a stretched, uncropped formula, choose **Restore proportions** to fix its width while keeping its height.
- Plots near the end of a long note now pick up values defined earlier in the note. This fixes a case where LaTeX export showed the plot code in place of the graph.

## 0.16.0 — Word export, paragraph editing and notebook run times

### Writing and sharing

- Choose **File > Export Word document (.docx)…** to hand in a Markdown note. Headings, lists, tables and footnotes stay editable in Word. So do common fractions, roots, subscripts and superscripts. Stemma keeps the LaTeX source of more complex formulas and reports how many images or formulas it left as text.
- PDF footnotes now appear at the foot of the page that cites them. A note cited twice on the same page appears there once. To keep the notes together, choose **Collect footnotes at the end of the document** under **Text**.
- In a paragraph that mixes Chinese and English, Stemma checks the grammar of English sentences that start with a capital letter and end in punctuation. Short phrases get spelling checks. It skips quotations, block quotes and reference lists. The word count is the same whether you put spaces between Chinese characters and English words or numbers.

### Revising a draft

- Choose **Paragraph summaries** in Outline to read the first sentence of each paragraph. Click the pencil to write your own summary. It stays on this device and out of your Markdown and exports.
- Choose **Reorder paragraphs**, select several rows and drag them together. Lists, tables and code blocks move as units. Choose **Apply order** to change the draft. One undo puts everything back.
- To recover a passage you cut, open **File > File History…**, pick an earlier draft and choose **Restore this change** beside the missing lines. Your other edits stay in place.

### Notebooks, code and appearance

- Each code cell in a notebook shows how long it ran, even if it printed nothing. Hover over the time in the status bar to compare the last successful full run, the sum of the latest cell times and the session total. Closing the tab clears the times and leaves the `.ipynb` file untouched.
- Turn on **Code navigation** under **Settings > Appearance**. In a wide Python, C, C++ or Java editor, hover over a number on the right to see a nearby function or comment, then click to jump there.
- If Stemma finds latexmk but cannot read its version, **Show version check output** now shows what went wrong.
- Try **Christmas** or **New Year 2027**. All eleven themes have light and dark illustrations beside note titles, below sidebar lists and at the end of notes. Title illustrations disappear in narrow panes and focus mode. The ticks in Tracing Paper and Blueprint now stay clear of callouts.
- Windows and Linux show the application menus in the title bar. Press F10, move with the arrow keys and press Enter to choose a command. Esc closes the menu and returns focus to the page, even if you press it as soon as the menu opens. Look under **…** for menus that do not fit.

## 0.15.0 — Java, C and C++ notebooks, and 16 new virtual labs

### Programming assignments and notebooks

- Choose your course JDK in **Settings > Run**. Press F5 to compile and run a Java assignment or F6 to compile it. Click a line in a stack trace to return to the source. Install the Java language tools for completion, diagnostics and navigation. You can also search offline Java documentation and look up your own methods by signature.
- Send a selection to JShell or open `Steps.ipynb` in **09 Notebooks** in the sandbox. The built-in Java kernel uses JDK 17 or later. Define a method in one cell, call it in another and export the cells as a `.jsh` script.
- Choose an installed C or C++ kernel in a notebook or the scratchpad. Try `BinarySearch.ipynb` with C++20 or `Memory.ipynb` with C11. With clangd, you can jump to a definition in an earlier cell. In a C++ cell, click **≪** to print the last expression with `std::cout`. You can also send selected source lines to a Jupyter Console.
- Open **Samples** beside Run in a Python, C or C++ file. Compare standard output and files with the expected answers, jump to the first difference and rerun just the failed samples. Try `sum_files.py` in section 08 of the sandbox.

### Experiments and math

- Twelve new physics labs cover collisions, friction, RC circuits, springs, diffraction and interference, gas expansion, projectiles, rolling, electric fields, induction, standing waves and the photoelectric effect. In sandbox sections 32 and 33, record two trials and restore either setup from the measurements. You can also titrate in either direction and reroute wires in a DC circuit.
- Four new math labs let you trace a point through a transformation, compare a sequence with its partial sums, approach a limit from both sides and watch multiplication by `i` rotate a phasor by a quarter turn.
- Analyze a rational function to find its domain, range, zeros, holes and asymptotes. For example, simplifying `(x² − 1)/(x − 1)` gives `x + 1` with `x ≠ 1`. When solving equations, state the interval first to restrict the solutions.
- Inspect intersections of surfaces in a 3D plot. With SymPy, Stemma can find exact points of contact even between grid samples.

### Reading and navigation

- Choose **Reading View** to select text without exposing Markdown markers and try plot sliders without saving the changes. Two read-only source modes show the raw text with or without highlighting.
- Drag sidebar tabs in and out of the **…** menu. Notification history shows when each message last appeared. You can adjust the weight of bold Chinese characters in LXGW WenKai under **Settings > Appearance**.
- Chemistry keeps the equation card in place as you expand molar masses. The 3D viewer stays usable when it cannot calculate a ring's shape.

## 0.14.3 — Virtual labs, the periodic table and calculator history

### Experiments in Markdown notes

- Choose **Markdown > Virtual Lab** in either live preview mode. Release two pendulums from different angles and compare their periods, or wire a DC circuit and measure the current through a resistor.
- In the acid–base titration, turn on **Judge by color** to hide the pH and curve. Add NaOH a drop at a time near the color change, then click **Mark endpoint** to see how close you came to equivalence.
- Each lab saves its setup and up to 100 measurements in the note. Restore a setup from any row or insert a copy of the readings as a Markdown table. PDF and LaTeX exports include the simulated data. Try all three experiments in **31 Virtual lab** in the sandbox.

### Chemistry

- In **Chemistry**, search for `Fe` or `26` and click **Open the Full Table**. Pin iron to compare its electron configuration with copper’s, or switch to **Electronegativity** to follow the trend across a period.
- Search for `CuSO4*5H2O` to highlight the four elements in the table. Select oxygen to see its share of the mass. Click **Molar mass** to insert the result for the whole hydrate, 249.677 g/mol, into your note.
- Hover over an unbalanced equation to see the balance preview and the **Molar masses** list in one card. Cards over wavy underlines now stay in place as they open.

### Calculator and appearance

- The calculator typesets your input and keeps the angle mode and value of `Ans` used for each entry. Try `1/3 + 1/6` to see the exact fraction and decimal together. Press Enter, then click **TeX** to copy the whole equation as LaTeX.
- Choose **Tracing Paper and Blueprint**, **Porcelain and Amber Glass** or **Orchard and Fireflies** in **Settings > Appearance**. Double-clicking a theme card in a short window now keeps the card in place.
- Watch a seed grow into a tree during a focus session. Longer sessions leave taller trees in your forest. In the **Fireflies** dark look, fireflies blink among the trees during long breaks.

## 0.14.2 — Checking exercises, spelling suggestions and dragging files into split panes

### Working through exercises

- Each exercise keeps its own values, units and assumptions. Put a **Given** before the first exercise in a section to share it. Inside a prompt, only conditions in a **Given** count toward calculations and checks.
- In simple algebra exercises that use `step`, you can expand `(b + c)^2` as either `b^2 + 2bc + c^2` or `b^2 + c^2 + 2bc`. Stemma checks each new step, including the ones before the final answer.
- Live Preview marks inline formulas in red for a mistake and orange for a missing condition. Hover to see an example with numbers. To check an ignored formula again, click its gray mark and choose **Resume checking**.
- For a chemical equation, preview the balanced equation with the new coefficients in green before clicking **Balance**. Expand **Molar masses** to see the values for each substance.

### Spelling and grammar

- English spelling checks now reach Python and C/C++ comments and Python docstrings in labeled code blocks in notes and notebook text cells. In `# Calculate the avergae using np.mean(x)`, only `avergae` gets an underline.
- Hover over a red spelling mark or a blue grammar mark to compare suggestions in context. Use ↑ or ↓ to select one and Enter to apply it. The card and the Problems panel explain grammar in the interface language.

### Files, notifications and web pages

- Drag a file from the tree to the center of a pane to open a tab, or to an edge to split that pane. To keep inserting links and embedding pictures by dragging, turn off **Drag files to open tabs and splits** under **Settings > General > Files and links**.
- Math hints appear beside the formula and leave the text in place. Click the status bar bell to review the last 30 notifications, including hints you dismissed. Click the red save status to reopen a save warning.
- Browser tabs and the Web Page panel share saved pages under **More > Kept here**. Turn on **Page Dark Mode** for a single tab. Pictures and videos change with the page, and clippings keep their original content.

## 0.14.1 — PDF split names, lasso selection and file previews

### PDF and page breaks

- In the PDF toolbox, choose **Split…** and click a thumbnail to check the pages before naming each file. **Suggest from PDF** looks for a bookmark, then a table of contents entry, then prominent text on the first page of each part. It works locally and keeps names you entered by hand.
- Use a naming rule to number files by page or in sequence, or paste one name per line. Blank lines leave names unchanged. Review duplicate names and number them before saving.
- With **Select** active, start on blank paper and draw a loop around several pen strokes. Drag the frame to move them together or press Delete to remove them. Highlights and strokes that cross the loop stay in place.
- In Live Preview, a line containing only `\newpage` or `\pagebreak` becomes a small **Page break** label when the cursor leaves it. Click the label to edit the command.

### Previews and right-click menus

- Hold Cmd (Ctrl on Windows and Linux) and hover over a file name in the file tree or the Links panel to preview it. Click the preview title to open the file.
- **Replace in Files** shows the original line number for each match. Hold Cmd/Ctrl and hover over a result to see the replacement with up to three lines of context on each side.
- Right-click a tab or file to compare versions, copy a link or duplicate the last saved copy. Right-click a folder to search inside it or open a terminal there.
- Right-click a notebook cell to run through it or from there to the end. In a note, send an equation to the calculator or plot draft. In the sidebar, copy a constant with its units or insert a function call.

### Settings and sandbox

- Switching between Light and Dark keeps the color settings in place.
- Try the new exercises on lasso selection, file previews and file history. The sandbox now counts a successful PDF export wherever you save it and checks the actual header, web clipping and screenshot recognition results. It also tracks movement within formulas and undoing cell insertion in notebook command mode.

## 0.14.0 — Python docstrings, pinned function lists, LaTeX colors and PDF annotations

### Writing and reading code

- Right-click a function or class in a Python file or Jupyter code cell and choose **Edit Docstring…**. Parameter names come from the signature. Preview the usage card and Python source side by side, then apply the edit in Google, NumPy or reStructuredText style. Cmd/Ctrl+Z undoes the whole edit.
- Math snippets work inside `$…$` and `$$…$$` in docstrings. In the dialog, type a single backslash for a LaTeX command. Stemma handles Python escaping when you apply the edit. Python strings now highlight complete TeX commands and ANSI escape sequences.
- Pin a file or notebook in **Functions** to keep its list beside a report, even after closing the code tab. Search with several words in any order. Matches are highlighted in names, signatures, paths and documentation, with excerpts from longer examples.
- Hover over a function for its signature and typeset equations, or a variable for its type. You can select text in the card and jump to a definition in another notebook cell.
- Python completion skips the name being defined. **Open C++** and **Open C** are available together for existing and new offline cppreference downloads. Backspacing over Chinese text in the terminal keeps the cursor aligned.

### LaTeX and PDF

- Under **Settings > Appearance > LaTeX syntax highlighting**, preview and adjust the colors of commands, formulas, reference keys and comments separately for light and dark themes.
- Both built-in LaTeX export profiles preserve Markdown `==highlights==` on a pale yellow background in the compiled PDF.
- In a PDF, keep drawing across previous marks with **Pen** or **Highlighter**. Drag **Eraser** across several marks to remove them. Use **Select** to move pen strokes or change a mark’s color.

### Notes, calculations and navigation

- Select readings across one row of a Markdown table and click **Analyze row**. The plot follows the columns from left to right, skipping blanks. Click a summary value to copy it.
- In calculations, `\sin 30\degree` gives the same result as `\sin 30^\circ`. After inserting a library formula, press Esc to skip the remaining symbols and continue writing.
- Shift-click or press Shift+↑/↓ to select a range of visible files and folders. In notebooks, Cmd/Ctrl+Z undoes adding an empty cell.
- Live Preview keeps escaped backticks literal and text stays in place as embedded images refresh. The sandbox learning path shows current exercise counts before you open a note.

## 0.13.3 — Table editing, measurement analysis and text with math

### Markdown tables

- Drag across cells to select a range, format it or align the selected columns. Copy a column or paste a grid from a spreadsheet, even with empty cells at the end. Right-click to transpose on paste.
- Drag handles to move rows and columns. Sort by one column to reorder whole rows, keeping the header in place. Drag the blue square to continue a sequence of numbers, labels or dates.
- Press Enter after a table header in a quote or callout to add the separator and first row. Use the arrow keys to move between tables separated by one empty quoted line.
- Hold Cmd (Ctrl on Windows and Linux) over a link in a rendered cell to preview the linked note, even when the link displays an alias.

### Measurements

- Select a column and click **Analyze** to plot the readings and see the mean, median, sample standard deviation and standard uncertainty of the mean. With `Period (s)` as the heading, `2520 ms` counts as 2.52 seconds.
- Preview the highest, lowest, duplicate or above-average readings. **Highlight matches** saves the current matches as Markdown highlights. The plot and rules stay out of the note.
- Use **Flash fill** to split readings into values and units or extract a field by example. Check the preview before filling the blanks. Existing entries stay in place.

### Pictures, calculations and notes

- Choose **Text and math** to read a paragraph from a screenshot, picture or PDF as Markdown. Automatic prefers Pix2Text for paragraphs and TexTeller for single formulas. With Pix2Text installed, you can also choose TexTeller or pix2tex to read each formula in the paragraph.
- In the sidebar calculator, try `10 deltaF to deltaC` to convert a temperature difference. The history now displays powers as superscripts, and the minus sign stays with the exponent in scientific notation.
- Link previews show the last result for each exercise without running checks. The block drag handle stays clear of line numbers.

## 0.13.2 — Footnote previews, block links and table navigation

### Footnotes

- To see where a footnote first appears in the text, hold Cmd (Ctrl on Windows and Linux) and hover over the number beside the footnote. Click the preview title to jump to that line or click the text to edit it in place.
- Hovering with Cmd/Ctrl over the raised number of an inline footnote such as `^[a remark]` now shows its text immediately, before you click to edit.

### Links to blocks

- Type `[[#^` to list block IDs in this note or `[[Newton's laws#^` to look in another note. Each suggestion shows the line number. Type part of the ID and press Enter to finish the link.
- Block suggestions and jumps ignore IDs in file properties, code, comments and formulas. An ID on its own line points to the block above it.

### Tables

- In Live Preview, press → at the end of the line just above a table to enter the top-left cell. Press ← at the start of the line just below it to enter the bottom-right cell. Pressing ↑ from below still takes you to the first cell in the last row.

## 0.13.1 — Equation references, file tab previews and a shorter format bar

### Equations and links

- Type `\eq` in a note and choose `\eqref` to see the note’s equation labels. Inside `\eqref{}` or `\ref{}`, search by label or number and preview the selected formula under its heading. Hold Cmd (Ctrl on Windows and Linux) and point at a reference in the text to see the formula again.
- Expanded excerpts in the Links panel use the source note’s equation numbers and custom tags, even when the label is outside the excerpt.
- Hold Cmd/Ctrl and move across the file tabs to preview each file without leaving the current one. Click the preview title to switch tabs.
- Pressing Enter just after typing another letter in a `[[` link now accepts the highlighted file if it still matches.

### PDFs

- A preview of `[[slides.pdf#page=3]]` starts on page 3 and lets you scroll both ways through the PDF. Previews from bookmarks work the same way. Use `#pages=2-5` to show only those pages or `#pages=2-2` for just page 2.
- Click × beside the bin to deselect a stroke or highlight and keep drawing with the same tool and color. Esc puts the tool away.

### Writing and to-do lists

- The shorter format bar adds Underline. More Formatting offers Text Superscript, Text Subscript, Small Text and Keyboard Key. Search by name or syntax such as `<sub>` in the button settings to add a command or a whole menu.
- Table highlights follow the note theme. Bold and italic text keep their colors in quotes and callouts. Inline code scales with its heading and appears in the outline.
- Markdown cells in notebooks use the heading font while you edit and read. Click an inline formula to edit it with a live preview.
- Type `#` in the to-do list or Quick Capture to pick a group. Enter or Tab accepts a suggestion, and typing immediately afterwards keeps the characters in order. Full-width ＃ and ＠ work too.

### Sandbox and testing

- The guides and exercises in both languages cover the new previews and formatting controls. Checks now distinguish opening a link here or in another tab, and replacement exercises keep their instructions out of the search results.
- CI checks the formatters, clangd and both LaTeX builders on Linux, macOS and Windows.

## 0.13.0: Probability and statistics, homework export and a PDF toolbox, a to-do list, math from pictures, and more

### Probability and statistics

- Distributions are written as STAT 4201 and 4202 write them: `N(\mu, \sigma^2)` by variance, `\operatorname{Exp}(\lambda)` and `\operatorname{Gamma}(\alpha, \lambda)` by rate, geometric and negative binomial counting trials, `\operatorname{Hypergeometric}(N, M, n)`. Nineteen families in all.
- **In `plot` blocks:** `X \sim N(0, 1)`, `t_{5}`, `\chi^2_{4}`, `F_{3,10}`, `\operatorname{Bin}(10, 0.3)`, `\operatorname{Pois}(4)` and the rest draw their density, or sticks for a discrete one, with μ and σ² in the legend. `P(-1.96 \le Z \le 1.96)` shades the area and gives the probability, and `P(|T| > c) = 0.05` solves for the critical value. A data set `D = \{…\}` draws as `\operatorname{hist}(D)` or `\operatorname{box}(D)`, and `\operatorname{scatter}(S), \text{fit}` adds a least-squares line with r and R².
- **Work Out Result (⇧⌘E):** with `X \sim …` earlier in the note, `P(X \le 3) =`, `P(A \mid B)`, `E[X]`, `\operatorname{Var}(X)`, `\operatorname{SD}(X)`, `F_X(x)`, `f_X(x)`, `\Phi(z)` and `\Phi^{-1}(p)` are worked out, and `P(Z > z) = 0.025 \implies z =` solves for z.
- **Calculator:** `cdf(N(0,1), 1.96)`, `pdf`, `sf`, `quantile`, `mean`/`var`/`sd`/`median` of a distribution or of numbers, TI-84 names such as `normalcdf`, `invNorm`, `invT`, `tcdf`, `binompdf`, `poissoncdf`, and critical values `zcrit`, `tcrit`, `chi2crit`, `Fcrit`.
- The probability and statistics formula pack grows from 33 to 41 entries (Gamma function, bivariate normal, continuity correction, Poisson process, t and F, order statistics, regression inference), and many entries gain MGFs, intervals and tests.

### Homework and PDFs

- **Hand in homework:** **File > Export to PDF…** has a new **Homework** group. With it on, each problem starts a page: problems are found by `##` headings, `[!problem]` or `[!exercise]` callouts, or `#` headings. Name, course, assignment and due date (from the front matter, or asked once) go at the top of page 1 or on a cover page. After the export Stemma lists the pages of each problem, with a Copy button, for matching questions to pages in Gradescope.
- **PDF toolbox:** a new tab, from **File > PDF Toolbox…**, **Edit pages** in the PDF viewer, or **Open in PDF Toolbox** in the file tree. Add PDFs and pictures, drag pages to reorder, turn, delete or add a blank page, and undo. Save all pages as one PDF, save only the chosen pages, or split by page, every N pages or ranges such as `1-3, 4-6, 7-`. Photos are turned upright, fitted to Letter, A4 or their own size, and can get a **Scan look**.

### Math from pictures, and web clipping

- **Recognize math in a picture:** a screenshot (Cmd/Ctrl+Opt/Alt+O), a picture on the clipboard, a picture file, or a box drawn on a PDF page (**Read math** in the PDF toolbar) is read as LaTeX by a model that runs on your computer: TexTeller, Pix2Text or pix2tex. The LaTeX can be edited next to a preview before **Insert** puts it into the note. If no model is installed, the dialog shows how to install one. The model and its Python are under **Settings > Math**.
- **Clip web pages:** the scissors in the built-in browser, **File > Clip Web Page to a Note** or the page's right-click menu turn the article (or the selection) into a Markdown note, with math back as `$…$` and `$$…$$` (from KaTeX, MathJax and Wikipedia), tables, code with its language, and pictures saved next to it. The front matter holds the title, source and date. The folder (default `Clippings`) is set under **Settings > Browser**.

### Units and writing

- **Unit conversion in the calculator:** `65 mph to m/s`, `3 kWh in BTU`, `1 cup to mL`, `350 °F to °C`, `5 ft 11 in to cm`, `180 cm to ft in`. A result with units and no `to` comes out in SI (`9.8 m/s^2 * 70 kg` gives 686 N), and constants carry their units (`c to mph`). US customary units are in, and an **Also** line gives the same quantity in other usual units.
- **Dictionary and synonyms:** Ctrl+Cmd+D (Alt+Shift+D on Windows and Linux) looks up the word in the macOS dictionary, or in WordNet elsewhere. Ctrl+Cmd+T (Alt+Shift+T) lists senses and synonyms on every system; clicking one replaces the word.
- **Read aloud:** Ctrl+Cmd+R (Alt+Shift+R) reads the prose from the cursor or the selection, shading the sentence and word, and skips math and code. Speed and voice are under **Settings > Spelling and grammar**.
- **Word goals:** `word-goal`, `word-limit` or `page-goal` in the front matter turns the word count in the status bar into progress with a bar. **Settings > Editor** can leave math, code, quotes and the references out of the count.

### To-do list

- A **To-Do** tab in the side bar (View > To-Do) for homework, readings and errands. Tasks go into groups, such as one per course, after the inbox. Typing `#chem` and `@fri`, `@tomorrow`, `@12/20` or `@明天` in a task picks its group and due day. Tasks due today show in orange and late ones in red, and the tab counts them.
- Ticking a task off draws a tick, strikes it through and folds it into **Done** at the foot of its group. Tasks and groups can be dragged, and right-click menus set the due day or move a task.
- **Quick capture:** Cmd/Ctrl+Alt+Shift+T, or **File > Quick Capture…**, opens a small window over any app to add a task; Return adds it, Esc closes. The key can be changed under **Settings > General**.

### Web page in the side bar

- A **Web Page** tab in the side bar (View > Web Page) holds one page of the built-in browser, for music, a live lecture or a timer. It keeps playing while another panel is in front, when the side bar is put away, and when the tab is dragged to the other side bar, and the tab shows a speaker while the page plays sound.
- Its start page offers YouTube Music, SoundCloud, NetEase, QQ Music, Bilibili and YouTube, and **Keep This Page Here** adds your own. The page comes back after a restart. **Mute Page** is in its menu and in the browser tabs' menu. With a browser tab and the Web Page tab both showing, **Clip Web Page to a Note** clips the one you used last. Spotify and Apple Music cannot play in it, because their protected streams need a player that Electron does not have.
- The right side bar's tab icons sit closer together, so all of them fit in one row.

### Themes

- **Different themes for light and dark:** a new switch under **Settings > Appearance** splits the theme picker into **Light theme** and **Dark theme**, so the light look can be Paper while the dark look is Catppuccin Mocha. Each card shows only that look, under its own name (Glacier and Nebula, Paper and Ink, Latte and Mocha, Dawn and Moon, Graph paper and Chalkboard). It is off at first, so nothing changes until you turn it on.
- Two new color themes: **Rosé Pine** (Dawn in the light look, Moon in the dark) and **Graph and Chalk**, Stemma's own: green-ruled graph paper with blue-ink math by day, a green chalkboard by night. The paper pattern is only drawn in notes, not code, and exported PDFs stay white.
- More of the app follows the theme: the terminal (which now changes with the theme without a restart and uses its colors), the 3D molecule viewer, the drawing board's tool buttons, highlights in the outline and link previews, search matches and file history.

### A bit of motion

- The pomodoro timer grows a **Focus forest**: a tree for each focus session today (with a sapling growing while one runs), a week view, and 20 weeks of squares. When a session ends the status bar says **Focus done**.
- Small marks of things done: a result from ⇧⌘E or SymPy lights up for a moment, as does a step-check warning that you fixed, runs and notebook cells that end well show a brief tick, and with autosave off the tab's close button turns into a tick after saving.
- **Settings > Appearance > Motion** sets it all to follow the system, on, reduced (colors only) or off; **Pomodoro picture** picks trees, squares or nothing.

### Fixes

- The left side bar no longer turns white (grey in dark) once a PDF has been opened: the PDF viewer's styles now stay inside PDF tabs.
- The title bar keeps room for the window buttons when the page is zoomed out, so the side bar button no longer slides under them, and in full screen the button moves to the left edge. On Windows and Linux the window buttons take the theme's colors.
- In the command palette, Esc after going to a line, switching to `>` and back, returns to where you were again.

## 0.12.0: Color themes and fonts, 3D plots, crash recovery, and more

### Themes, note colors and fonts

- **Color themes:** **Settings > Appearance** now starts with a theme picker. Besides the usual look (**Stemma**) there are three themes, each with a light and a dark look: **Glacier and Nebula** (ice blue by day and deep violet by night, with headings from dark to light and colored bold and italics), **Paper and Ink** (ink on warm paper in a serif face, closest to the exported PDF; colors from Flexoki) and **Catppuccin** (Latte by day, Mocha at night). **Light or dark** is still its own setting, so any theme can follow the system. Exported PDFs stay white.
- **Note colors:** the accent, the note title, each heading level, **bold**, *italic*, math, links and highlights can each be given a color of their own, kept separately for the light and the dark look. **Follow the theme** puts one color, or all of them, back.
- **Fonts:** menus for the Latin text, Chinese text, headings and code. The fonts ship with Stemma, so nothing is downloaded: Inter, Source Serif 4, Literata, Noto Sans SC, Noto Serif SC, LXGW WenKai, Smiley Sans, JetBrains Mono, Fira Code, Cascadia Code, Source Code Pro and Maple Mono; the system's Songti and Kaiti are offered when the computer has them. A Chinese font is only used for Chinese characters, so it never changes Latin letters, digits or emoji.
- Plot curves, the structure editor and the drawing board take their colors from the theme.

### 3D plots

- **`plot` blocks draw in three dimensions.** A block turns 3D when it holds a surface `z = \sin x \cos y` (optionally with a condition such as `, x^2 + y^2 < 4`), a cylindrical graph in `r` and `\theta`, a space curve `(\cos t, \sin t, t/4)` with `t \in [0, 6\pi]`, a parametric surface in two parameters, a level surface such as `x^2 + y^2 + z^2 = 4`, a solid region such as `x^2 + y^2 + z^2 \le 4, z \ge 0`, a polar curve `r = 1 + \cos\theta` drawn upright as a cylinder, a point `P = (1, 2, 3)` or a vector field `F = (-y, x, z)`.
- Drag to turn it, Cmd/Ctrl + wheel to zoom, ⟲ to reset; the pointer reads off x, y and z. Sliders and families work as in 2D. The colors follow the color theme.
- **See through:** a button at the top left makes every surface half clear; `\text{transparent}` on a line does it for that line only.
- **Block names:** ` ```plot3d ` always draws in 3D (so `z = 2` is a plane), ` ```plot2d ` always draws in the plane, and ` ```plot ` decides by itself; a plain `z = 2` there is still a slider, so 2D blocks that use z keep working. ` ```plot local ` takes no values from the rest of the note.
- Export to PDF draws the plot at its first angle, LaTeX export puts in a picture, and Copy for Mathematica gives Plot3D, ParametricPlot3D, ContourPlot3D or VectorPlot3D.

### Crash recovery

- **Unsaved edits survive a crash.** Every 2 seconds Stemma keeps a copy of the changes you have not saved (notes, code, LaTeX, notebooks), whether **Save automatically** is on or off. If Stemma, the computer or the power goes off, the next time the folder opens it asks **Restore**, **Discard Changes** or **Later**.
- **Restore** opens the files with the edits back in place, not yet saved (the dot on the tab), so you can look before saving. If a file was changed on disk since, its tab lets you keep the restored edits or reload the file; a file that is gone is written again. **Later** asks again the next time the folder opens. A normal close keeps nothing, and copies nobody came back for are removed after 30 days.

### Editing

- **Rainbow brackets in math:** nested brackets in a formula get a color per level, and the pair at the cursor is outlined. Brackets pair as TeX pairs them, so `[0, 1)` counts as a pair, and `\{ \}`, `\langle \rangle`, `\lvert \rvert`, `\lfloor \rfloor` and the like pair by name. A `{` or `}` with no partner is marked red. **Settings > Math > Rainbow brackets** turns the colors off.
- **Column selection:** Alt+drag selects a column, with a cursor on each line. Cmd+Alt+Up/Down (Ctrl+Alt on Windows and Linux) adds a cursor on the line above or below.

### Command palette

- **`#` finds tags:** type `#` to list the tags in the folder's notes (`#tag` in the text and `tags` in the front matter), Enter lists where a tag is used, and text after a space filters by file name.
- **`:` goes to a line:** `:42` or `:42:5` shows the line while you type, Enter goes there (Back returns), and Esc puts you back where you were.
- In Quick Open (Cmd/Ctrl+P), `name:42` opens the file at line 42, and typing `>`, `#` or `:` first switches to the command palette. Full-width `》＞＃：` work too.

### Outline and tabs

- **Cmd (Ctrl) hover previews in notebook and PDF outlines:** a notebook heading previews its cells, a code cell previews itself with its output, and a PDF bookmark previews the page it leads to. Clicking the preview's title goes there.
- **Drag a file from the file tree onto the tab bar** to open it in a tab at that spot. A file that is already open moves there instead of opening twice.

## 0.11.2: A calmer stopwatch, quotes left alone in text, and find and replace for snippets

### Timer

- **Ring speed:** the stopwatch's ring went round once a minute, which felt rushed. A new **Ring and clock** card on the Stopwatch page sets how long one turn takes: 1, 5, 15 or 30 minutes, 1 or 2 hours, or **Custom**, where you type a time the way you type a countdown length (`45`, `1h 30m`, `1小时30分`), from 1 minute to a day. It now goes round **once an hour** at first.
- **Tenths of a second:** **Show tenths of a second** (on at first) shows or hides them on the clock and in the list of laps.
- Both settings are kept with the timers, so every window uses the same ones.
- **Fix:** the stopwatch in the status bar rounded its seconds up, like a countdown. It now rounds down, like the panel.

### Quotes in text

- **Typing `'` or `"` in the text of a note no longer adds the closing quote**, so apostrophes come out as they should. **Settings > Editor > Notes > Close quotes in text** turns pairing back on.
- Math and LaTeX files never pair quotes, as in 0.11.0; code blocks and inline code still pair them as code does. Brackets are closed as before.

### Snippets

- **Find and replace in the snippet editor** (**Settings > Math**): Cmd/Ctrl+F or the new **Find and Replace** button opens the same find bar as in notes, with match case, whole word, regular expressions, and replace one or all. The snippet variables box has it too.
- The snippet box can be **dragged taller** from its bottom-right corner, and **several cursors** work in it (Cmd/Ctrl+D selects the next match).

## 0.11.1: A timer, a page for each subject, and fixes

### Timer

- **A new Timer tab** in the right sidebar (**View > Timer**, the clock icon after Problems) holds three timers that run side by side: a **stopwatch**, a **countdown** and a **pomodoro**.
- **They keep running** whatever you do with the panel, the tab or the window: Stemma keeps them, not the window, so every window shows the same ones. A stopwatch counts on across a restart; a countdown or pomodoro that ended while Stemma was closed shows as ended.
- **Stopwatch:** start, pause and reset, with **laps** (each lap's time and the total; with three or more, the fastest is green and the slowest red). In the panel, Space starts and pauses, L takes a lap and R resets.
- **Countdown:** pick a length (1 minute to 90 minutes) or click the time in the ring and type one: `25`, `1:30`, `1h 20m`, `90s`, `1小时20分`, up to a day. **+1** adds a minute, and once time is up it counts down one more, like a snooze.
- **Pomodoro:** focus, short break and long break (25, 5 and 15 minutes at first, a long break after every 4), dots for the round's sessions, **Skip**, and today's count of focus sessions. **Lengths and rounds** sets the minutes, how often the long break comes and whether the next phase starts by itself.
- **The status bar** shows the running timers (a stopwatch, an hourglass, a brain for focus, a cup for a break); a click opens that timer. The tab has a dot while one runs, red once a countdown has ended.
- **When time is up:** a soft chime (different for a countdown, the end of focus and the end of a break) and a notice in the window; with Stemma in the background, a system notification as well, which shows the timer when clicked. **Chime** and **Notify** at the bottom of the panel turn them off.
- The manual has a new chapter 24, *Timer*, and the sandbox a folder **26 Timer** with exercises, in both languages. The side tabs are a little narrower so thirteen fit on one row.

### A page for each subject

- **The README is shorter** and points to a page for each subject, in English and Chinese: [math](docs/en/math.md), [physics](docs/en/physics.md), [chemistry](docs/en/chemistry.md), [programming](docs/en/programming.md), and [writing and the workspace](docs/en/writing.md).
- Each page lists what Stemma does for that subject, with pictures, including what came after the last README rewrite: numbered equations, the variables and problems panels, focus mode, tables edited in their cells, the command palette, exercises and the timer.

### Fixes

- **Selections under nested callouts:** when a callout inside another callout was the first line drawn, a selection over several lines was drawn a nesting step to the right of the text on its middle and last lines. It now follows the text. The heading path at the top lines up the same way.
- **Plot buttons:** the **Mathematica** and **Edit** buttons of a plot block sat 6 px above its reset button since 0.11.0; they are on one line again.
- **Notes keep their scroll position:** going back to a tab (for example after ⌘-clicking a link that opened a new tab) showed the note from the top. It now shows where you left it, unless you jumped to another place in it meanwhile.

## 0.11.0: Focus mode, tables edited in their cells, self-checking exercises, numbered equations, and the GPL

### A new license (a change from earlier versions)

- **Stemma is now free software under the GNU General Public License, version 3 or (at your option) any later version** (`GPL-3.0-or-later`). The copyright holder is **Xiaocheng Zhu**. `LICENSE` holds the full GPL text, and the README's License section has the standard notice.
- **Versions up to and including 0.10.0 were released under the MIT License, and those releases keep it.** Only 0.11.0 and later are under the GPL.
- **About Stemma** now shows "Copyright © 2026 Xiaocheng Zhu" and a line naming the license, in the language of the interface (on Linux with a link to the repository); on macOS the copyright is also in the app's information.
- Contributions are taken under the same license (see `CONTRIBUTING.md`). Every package Stemma uses has a license that goes with the GPL-3.0, and the works in `THIRD-PARTY-NOTICES.md` keep their notices.

### Focus mode

- **⌥⌘F or Ctrl+Alt+F** (**View > Focus Mode**) leaves the part you are writing as it is and dims the rest of the file.
- **Three ranges,** switched with **⌥⇧⌘F or Ctrl+Alt+Shift+F**, **View > Focus On**, or a click on *Focus: Block* in the status bar:
  - **Line:** the line the cursor is on.
  - **Block** (at first): in a note, a paragraph, heading, block of math, code block, table, a whole callout or quote, or a list item with the items under it. In a LaTeX file, a paragraph grown to hold whole environments. In Python and C++, the function or class the cursor is in (with its decorators or `template` line); outside any, the lines around it up to a blank line.
  - **Section:** everything under the cursor's heading, subheadings included (`\section` and the like in LaTeX; in code, the outermost class or function, or the code between definitions).
- Typeset math, plots and tables outside the range dim too.
- **Typewriter scrolling** (**View > Typewriter Scrolling**, off at first) keeps the line being typed in the middle of the editor; a click elsewhere doesn't move the text, and it waits while an input method is composing.
- Settings in **Settings > Editor > Focus mode**. It is shared by all windows and works in notes, LaTeX and code files, not in notebooks, link previews or the scratchpad.

### Tables edited right in their cells

- **In Live Preview, a click on a table cell opens a small editor in that cell** while the rest of the table stays typeset, as in Obsidian. Before, a click showed the whole table's source.
- What you type goes into the note at once and into its undo history (⌘Z in a cell undoes in the note). Formulas, links and formatting in the cell look as they do in the note, with their source shown while the cursor is in them; math snippets and completion work in cells, and so do the table commands (**Markdown > Table**, the context menu), the format bar and the formula library.
- **Keys:** Tab and Shift+Tab go to the next and previous cell, lining the table up (Tab in the last cell adds a row); Enter goes to the cell below, adding a row after the last; Shift+Enter writes `<br>`; the arrow keys go to the next cell at a cell's ends and leave the table past its edges; Esc leaves the table. ↓ from the line above a table (↑ from below) goes into its cells. A snippet's tab stops come before the cell's Tab.
- A `|` you type is written `\|` outside math so it stays in its cell; pasted lines are joined with spaces.
- Tables in callouts work the same way. The source modes still show the source.
- Fixed: Tab and Enter in a table's header row did nothing when the table began on the first line of the note.

### Self-checking exercises and a getting-started guide

- **Every feature folder of the sandbox has exercises that check themselves,** in both languages: 384 in each, from 01 to 25. An exercise shows *To do*, then turns green with *Done* once you have done what it asks (typed something, pressed a shortcut, used a command, opened a panel, changed a setting, made a file…); *Done before* marks one you did in an earlier sandbox.
- **Learning path** (**Learning path.md** in the sandbox, linked from **Start here**) orders the notes in five stages and shows how many exercises of each are done.
- **New sandbox folder 24 Shortcuts:** one exercise for every shortcut Stemma has (63), with sample `.py`, `.tex` and `.ipynb` files to practise on.
- The status bar shows **Exercises 3/12** for the note in front; a click goes to the next one not done. **Help > Reset Exercise Progress…** starts them all again (your notes are not changed).
- **You can write your own:** an exercise is a callout `> [!exercise] Title` with its checks in a `%%…%%` comment on the title line, hidden while you read. The manual's new chapter 23, *Exercises and the welcome guide*, lists every kind of check.
- **Getting started** on the welcome page, in four steps above the recent folders: choose the language and the look (and **All Settings…**); see what this computer has (the environment check, with buttons to choose Python, compilers and LaTeX); **Start the Learning Path** in the sandbox; open your own folder. **Hide** puts it away and it can be shown again.
- Settings now open with no folder open too (in place of the welcome page, with ← Back), so **Help > Check Environment…** works before any folder is open.

### Numbered equations, dragging blocks, resizing pictures, formulas on drawings

- **Numbered display math:** new setting **Settings > Math > Number display math**: *As in LaTeX* (at first: each row of `equation`, `align`, `gather` and `alignat`, and any display formula with a `\label`), *All*, or *None*. `\notag` and `\nonumber` drop a row's number, `\tag{…}` gives it a text of its own, and starred environments are never numbered.
- **References:** `\eqref{name}` shows "(3)" and `\ref{name}` shows "3", in math or in the text. In Live Preview a reference in the text is a link to its formula; an unknown name shows a red **(??)**. The **Problems** panel lists references to unknown labels and labels used twice (the **Equations** check). PDF export numbers the same way, and LaTeX export keeps `\label`, `\eqref` and `\ref` and puts a labeled formula in an `equation` environment.
- **Drag blocks to move them** (in Live Preview and Live Preview with Markers): a six-dot handle appears beside the block under the pointer, and a blue line shows where it will go. Paragraphs, headings, lists, quotes and callouts, code, display math and tables move between blocks with the blank lines kept. List items move with the items under them, into any list and to the depth the pointer shows; numbered lists are renumbered. One ⌘Z undoes it; Esc cancels a drag.
- **Resize pictures by dragging:** pictures, structures and drawings embedded in a note have a corner handle; letting go writes the width as Obsidian does (`![[a.png|240]]`, `![alt|240](a.png)`), keeping any caption.
- **Formulas on drawings:** the `$$…$$` formulas of an Obsidian Excalidraw drawing used to be empty boxes; they are now typeset (with MathJax, as Obsidian's Excalidraw plugin does) on the board, in notes that embed it and in PDFs. A new **Σ** button on the board adds a formula, with a live preview, or changes the one selected; on Obsidian drawings it is saved so that Obsidian keeps it as a formula.
- Fixed: a 2 px sideways scroll bar under numbered `align` blocks.

### Work Out Result and the step check solve more

- **Solving before `\implies v =`:** after `8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v =`, Work Out Result (⇧⌘E or Ctrl+Shift+E) solves the equation for v with the values the note gives, units included, and writes only the value: `2.309\,\mathrm{m/s}`. The next line can use the v just found. With symbols that have no value, as `E = \frac{1}{2} m v^2 \implies v =`, SymPy solves for v and writes both solutions. After `\approx` the result is a decimal.
- **Every solution, exactly:** an equation with several real roots gives them all (`r = 1.172 \quad\text{or}\quad r = 6.828`), and when its numbers are exact SymPy writes them exactly (`4 - 2\sqrt{2}` or `2\sqrt{2} + 4`); `\approx` keeps decimals.
- **Functions with units:** after `V(x) = V_0\left[\left(\frac{x}{a}\right)^2 - 1\right]^2` with values in J and m, `V(x_0) =` now gives `0\,\mathrm{J}` (`0.00\,\mathrm{J}` with significant figures on). A quantity written in one letter with no value, as `V = -\frac{\kappa}{r}`, can be called at that letter with a subscript or prime: `V(r_0) =`.
- **Lines that go on:** a line that begins with `=` or `\approx` is read with the lines above it, back to the last `\\`.
- **Leading ±:** `\pm \frac{\sqrt{6}}{2} \approx` gives `\pm 1.225`. An uncertainty such as `2.0 \pm 0.1` is untouched.
- **Step check:** `8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v = 3\,\mathrm{m/s}` is marked as not following from what comes before ⇒, while the right value is not: a value solved for is put back into the equation before it (with `v = \pm 4`, both signs must hold). Steps whose two sides begin with `\pm` are compared without it. A function the section defines, called at a value with a unit (`V(x_0) = 1.00\,\mathrm{J}`), is worked out and checked. Tried on a real vault of 543 notes: no new false findings.

### Values, equations, solutions and checks

- **Stemma now tells them apart** when it reads the values a note gives (for Work Out Result, the step check and the **Variables and assumptions** panel):
  - `V(x_0) = …` and `f(2) = …` say what a function gives at a point; they give V and f no value.
  - A symbol that already has a value, set equal to math with an unknown (`E = V(x)` after `E = 1.00\,\mathrm{J}`), is an **equation** to solve: E keeps its value. Without a value before, it is a definition as before (`F = m a`). In the step check, only a number from the note's **Given** stays this way; a number worked out is replaced by the new definition.
  - `x = \pm\sqrt{2}\,\mathrm{m}` is a **solution**, each case listed, not 1 m with an uncertainty.
  - An inequality (`<`, `\le`, `>`, `\ge`, `\ne`) whose sides all work out is a **check**: the panel says *Holds* or *Does not hold* with the values of both sides. With an unknown, it stays a condition (`x > 0`).
- **Say it outright:** `:=`, `\coloneqq` and `\overset{\text{def}}{=}` always give a value (SymPy uses them too); `\overset{!}{=}` is always an equation; `\overset{?}{=}`, `\overset{?}{\le}` and the like are always a check (`\stackrel` works too).
- The **Variables and assumptions** panel has new groups: **Equations**, **Solutions** and **Checks** (✓ / ✗ / ?).

### Status bar

- **Notebooks:** Edit or Command mode, *Cell 3 of 12* with the cell's kind and its run number (a click asks for a cell to go to), the line and column and the selection in edit mode, *1 running* / *2 waiting*, and the kernel with its state (a click opens the kernel chooser). The problems count shows for notebooks too.
- **Notes, code, LaTeX and text files:** the size of the selection after the position, *(120 selected, 3 lines)*, or *3 cursors*; a click on the position asks for a line or `line:column` (**Go to Line**); the line ending, LF or CRLF; for LaTeX, the engine that will build it (from `% !TeX program` or the settings) or *Main file: main.tex* for a file with `% !TeX root`.
- **PDFs:** the zoom and *Page 3 of 12* (a click asks for a page). **Pictures:** width × height. Structures and drawings show their kind.

### Settings, tidied, with a search

- **Search settings:** a box above the list of pages searches every page (but Keyboard shortcuts, which has its own filter). Every word typed must be found in a setting's name, explanation, group or page, so "save" lists everything that happens on Save; Chinese names also match pinyin initials (`zdbc` finds 自动保存). The results are the real controls, so you can change them right there; **Open this page** shows a result in its place, and Esc clears the search.
- **Grouped by what they do:** **General > Saving** now holds everything done when pressing Save (spacing Chinese and English, formatting code); a new group **General > Files and links** holds updating links, link previews, the templates folder and what search leaves out; English spelling and grammar has its own page, **Spelling and grammar**; **Show the format bar** sits with the format bar's buttons; Math and LaTeX have named groups (**Typing math**, **Math commands**, **Building**); the Python formatter is under **Run > Python**. The group "Word count, templates and history" is gone. The manual's settings chapter has a table of what moved.

### Typing math

- **Tab in `align` and matrices leaves brackets first:** in an environment with cells, Tab goes to the next snippet stop, else leaves the bracket the cursor is in (if it closes in the same cell; `\left … \right` counts as one), else goes into an empty `{}` still ahead in the cell (`\frac{x}{}`), and only then writes ` & `. This holds for `align`, `aligned`, `alignat`, `split`, `cases`, `array` and all matrices; `gather` has no cells, so Tab there no longer writes `&`. With **Tab leaves brackets and formulas** off, Tab writes `&` at once as before. When several brackets are open, Tab leaves one at a time.
- **One cursor after an environment name:** after `beg`, Enter goes on to the next stop like Tab, and moving away leaves only the main cursor (before, both cursors stayed and kept typing in two places).
- **Primes:** typing `''` in math (`V''`) no longer adds a third `'`. Quotes are not paired inside math or anywhere in a `.tex` file; brackets still are, and quotes still pair in text and code.

### Spelling: words of science

- The words the spelling check knows from the start grow from about 470 to about 1,750, by field: math (adjoint, monic, indicial…), physics, chemistry, programming, people's names (Lipschitz, Sturm, Liouville, Frobenius…) and short forms (Thm, iff, WLOG, RREF, IVP, det…). They were picked from about 690 real course notes so that real slips such as "Lioville" stay marked.
- A known word (from this list, **My dictionary** or the code's own names) is no longer marked by other rules either, such as splitting "adjoint" into "ad joint" or calling "equalities" a mass noun. Names at the start of a sentence are left alone.

### Fixes

- **PDF pen over marks:** a stroke begun on a mark already on the page (one saved in the PDF, or the one just drawn) now draws and is saved; before, it only selected or dragged that mark. A click on a mark still selects it, to recolor or delete it.
- **↑ under plots no longer skips lines:** under a plot, commutative diagram, chemistry table, structure or a formula preview, ↑ on the empty lines jumped straight above the picture, and a selection below one was drawn off from its text. Every line below such a block is now where the editor expects it.

### Also

- The manual and the sandbox (both languages) describe all of the above: new sandbox folders 24 Shortcuts and 25 Focus mode, practice for tables, dragging, resizing, numbered equations, formulas on drawings, solving after `\implies`, values versus equations, Tab in `align` and words of science, and a new manual chapter 23 on exercises and the welcome guide.

## 0.10.0: Command palette, spelling and grammar, Jupyter menu, replace in files, saving by hand

### Saving by hand (a change from earlier versions)

- **Save automatically is now a setting, and it starts off,** also after updating from an earlier version. Edits wait for **Save** (⌘S or Ctrl+S); the tab shows a dot and the status bar says *Unsaved changes*. **File > Save All** is new. To go back to saving as you type, turn on **Settings > General > Saving > Save automatically**; turning it on saves what is pending.
- **Questions on closing:** closing a tab with unsaved edits asks *Save / Don't Save / Cancel* (the close button, the middle button, and the tab menu's Close, Close Others, Close to the Right and Close All, asked once for all of them). There is no question when another view of the same file stays open: the edits stay there, unsaved. Closing the window, quitting, opening another folder or the sandbox ask once for every unsaved file, and Cancel keeps the window open and stops a quit.
- A link that would replace the tab in front opens a new tab instead when the file in front has unsaved edits, so nothing is saved without asking.
- Drawings, structures, PDF marks and edits made in link previews still save themselves whatever the setting. Running code, building LaTeX and exporting a PDF still save the files they use first.
- **File History by kind of file:** in the same group, **Keep history of** has checkboxes for notes (the only one on at first), LaTeX, code, notebooks, drawings (`.excalidraw.md` too), structures (`.ket .mol .rxn .sdf .cdxml`) and other text files. The File History switch moved here from Settings > Editor. Restoring a snapshot into an open notebook now really replaces its content.

### Command palette

- **⇧⌘P or Ctrl+Shift+P** (**View > Command Palette…**) finds, by name, every menu-bar command that can be chosen now (including the Python, C++, Markdown, LaTeX or Jupyter menu of the file in front, recent folders, sidebar tabs and drafts), every page of the settings, and every chapter and section of the manual.
- **Pinyin and initials:** Chinese names match by pinyin initials or whole syllables (`scjg` or `suanchu` finds 算出结果; characters with two readings match both, so `cz` and `zz` find 重做). English names match letters in order from the starts of words (`wkout` finds Work Out Result). Words split by spaces can also match the menus a command is in (`symbolic simp`).
- Each row shows its menus and its keys. Commands come before settings and manual sections; recently used commands get a small boost and are listed first when nothing is typed. The chosen command runs where the cursor was, so editor commands such as Work Out Result act on the note.

### English spelling and grammar check

- **Offline, with Harper:** English spelling and grammar are checked on the computer; nothing is sent anywhere. It checks Markdown notes (paragraphs, headings, table cells), Python and C++ comments and docstrings, and notebook Markdown cells and code-cell comments.
- **Left alone:** formulas, inline and fenced code, link targets, URLs, emails, front matter, HTML, tags, and words that look like code (`snake_case`, camelCase, paths, `\commands`); in a code file, names used in its code are not flagged in its comments. **Chinese is never checked or marked**, and a formula or link inside a sentence doesn't cause a false "missing word". About 470 STEM and tool words the checker didn't know (eigenspace, enthalpy, nullptr, Ketcher…) are added.
- **Marks:** a red wavy line for spelling, blue for grammar, dotted for style hints. The card offers up to 3 suggestions and **Add to dictionary** (spelling) or **Turn off this kind** (grammar); the context menu lists up to 6 suggestions.
- **Problems panel:** the findings appear as **Spelling** and **Grammar**, which can be hidden; notebook findings name their cell, and a click shows that cell.
- **Settings > Editor > English spelling and grammar:** switches for spelling, grammar and code comments, the English spelling standard (American, British, Canadian, Australian, Indian), your dictionary, and the grammar hints you turned off, each with **Turn back on**. Noisy rules are off at first.
- Fixed: in code files, the Python code check's marks and other marks no longer replace each other.

### Jupyter menu

- **A Jupyter menu** in the menu bar whenever a notebook is in front (the status bar's *Jupyter Notebook* label opens the same menu, handy on Windows and Linux).
- **Run:** Run Cell (F5), Run and Select Next (⇧↩), Run and Insert Below (⌥↩), Run All, and the new **Run All Above**, **Run Up to This Cell** and **Run This Cell and Below**.
- **Kernel:** Interrupt (Shift+F5), Restart Kernel, the new **Restart Kernel and Clear Outputs** and **Restart Kernel and Run All**, and Choose Kernel….
- **Cell:** insert code or Markdown above or below, change to code, Markdown or raw, **Split Cell at Cursor** (Ctrl+Shift+-, as in Jupyter), **Merge with Cell Below / Above** (Shift+M in command mode), move, delete, undo delete; clear this cell's output or all outputs.
- **Export as Python Script (.py):** writes a `# %%` script beside the notebook, with Markdown as comments and IPython-only lines commented out; it won't overwrite a file of the same name that it didn't write.
- **Fixed:** after a kernel restart, cells run right away could lose their output.

### Outline for notebooks and PDFs, and a PDF bookmark editor

- **Notebooks:** the outline lists the headings of Markdown cells, and each code cell one level under the heading above it, named by its first line and run count (`[4] g = 9.8`). A click selects the cell and scrolls to it; the selected cell's entry is highlighted. A button in the outline's title hides or shows code cells (remembered). New headings show up as you type.
- **PDFs:** a PDF's bookmarks are listed by depth with their page numbers; bold and italic bookmarks keep their style, and bookmarks the PDF keeps closed start folded. A click goes there, and the bookmark of the page you are reading is highlighted and follows scrolling. Pinning the outline works for notebooks and PDFs too.
- **Editing bookmarks:** the pencil in the outline's title (or **Edit bookmarks** on a bookmark's menu) turns a PDF's outline into an editor, also for a PDF with no bookmarks yet. **Add a bookmark here** adds one after the selected one, leading to the place you are reading, with its title ready to type. Rename with a double-click, Enter or F2; Tab and Shift+Tab change the level; Alt+↑/↓ move it among its neighbours; type a page number or use **Lead to the Current Place**; Delete removes it (with what is under it); ⌘Z undoes. **Save to PDF** writes it all into the file, keeping your marks and everything about the bookmarks you didn't change; **Cancel** leaves the file as it was. Encrypted PDFs are not changed.

### Replace in files, formatting, heading path, spaces between Chinese and English

- **Replace in files** (⇧⌘H or Ctrl+Shift+H, **File > Replace in Files…**): the search box that searches the text of files gets a **Replace with** field and **Aa / ab / .\*** switches (match case, whole word, regular expression), which also work for plain searching. Every match is listed by file with a preview (red goes, green comes); replace or leave out each match or each file, or **Replace All**. Regular expressions can use `$1`, `$<name>`, `$&` and `$$`. Open files are changed in their editor, so ⌘Z there undoes it, and **Undo** in the box puts every file of the last replacement back. Notebooks are searched but not replaced in. The box remembers what you typed while the app runs.
- **Format code:** ⇧⌥F or Shift+Alt+F, or **Edit > Format Code**, formats a Python or C++ file, or in a note the Python, C or C++ code block at the cursor (inside quotes and lists too). New settings: **Python formatter** (automatic, ruff or black) and **Format code when pressing Save**.
- **Heading path:** once a note or `.tex` file is scrolled, a strip at the top of the editor shows the headings the top line is under, with math typeset; a click goes there. Setting **Show the heading path while scrolling** (on).
- **Add Spaces Between Chinese and English** (**Edit** menu, the Markdown menu, and the context menu of a selection that needs it), for the selection or the whole note. It leaves front matter, code, math, comments, HTML, links, URLs, tags and footnote references alone, keeps `100%`, `C++` and `C#` whole, and one Undo takes it all back. Setting **Space Chinese and English when pressing Save** (off).
- "When pressing Save" means pressing ⌘S or Ctrl+S, never the saving that follows typing.

### Format bar buttons of your choice

- **Settings > Editor**, under the format bar: one layout for notes and one for LaTeX files. Drag rows or use their arrows to reorder; × removes a button; **Add a button…** offers the bar's own buttons and every aid inside its lists (α from Greek Letters, Heading 2, Red, ≤, LaTeX Figure…) as a button of its own; there are divider lines and **Restore the default buttons**.
- **Right-click on the bar:** remove that button, or **Customize the Format Bar…**, which opens the settings there. A bar you never changed still gets new default buttons in later versions.

### Structure editor in the dark look

- **Ketcher is dark in the dark look,** with its dialogs and context menu; element colors (Cl, S, F…) are adjusted so they read as usual on the dark canvas.
- **Light or dark button** in each structure editor's toolbar (in structure tabs and the scratchpad's structure page), as on drawing boards; it goes back to the setting when the look changes. New setting **Appearance > Light structure editor in the dark look**.

### Environment check

- **Settings > General > Environment** (also **Help > Check Environment…**) looks for what Stemma's features need: Python, Jupyter (ipykernel and jupyter_client), SymPy, Matplotlib with NumPy, the C and C++ compilers, LaTeX as the settings choose it, and clangd. Each row says what it is for and what was found.
- **How to install** gives steps for macOS (Homebrew, MacTeX), Windows (winget, MSYS2, MiKTeX) or Linux (apt), with copy buttons; package commands name the Python the settings use, and use a virtual environment where the system refuses `pip install`.

### Also

- The manual and the sandbox (both languages) describe all of the above, with new practice: sandbox folder 23 (command palette and format bar), a Jupyter menu practice notebook, bookmarks in the sample PDFs, replace practice, messy code to format, and spelling samples. The English manual and sandbox now use American spelling throughout.

## 0.9.1: Problems, variables and a better links panel

### Problems panel

- **Every check's findings in one tab:** a new **Problems** panel (right sidebar, after Functions; **View > Problems**, ⌃⌘9 or Ctrl+Shift+9) lists what the step check, unit check, chemistry check, the Python and C++ code checks (in code files and in note code blocks) and LaTeX builds have found, each with the check's name and its line and column. A click goes there and selects it.
- **This file or open files:** a switch at the top shows the problems of the file in front, or of every open file grouped by file (the file in front first, each group foldable). The choice is remembered.
- **Notes:** hints and the reasons a step was not checked are left out unless **Notes** is ticked, so the list and the counts are about errors and warnings.
- **Counts:** the tab shows how many errors and warnings the file in front has, and the status bar has an errors/warnings button that opens the panel. With nothing to list, the panel says which checks are turned off in Settings.
- **A warning before PDF export:** when the note still has errors or warnings, the export dialog says so at the top and names the checks that found them ("This note still has 2 errors and 1 warning, found by Step check and Unit check"). **Show Problems** closes the dialog and opens the panel; **Export** still exports.
- Notebook cells keep their own marks and are not gathered yet, and files that are not open are not checked.

### Variables and assumptions panel

- **What the math at the cursor can use:** a new **Variables and Assumptions** panel (right sidebar; **View > Variables and Assumptions**, ⌃⌘8 or Ctrl+Shift+8) follows the cursor and lists the values, functions and conditions given before it, read by the same rules as Work Out Result (⇧⌘E), the step check and symbolic math, and the **Values to use** setting (this section or the whole file).
- **Values:** each symbol as it was last given; under a definition that doesn't show its value, such as `U = m g h`, the worked-out value with its unit and significant figures. A symbol given several times says that the last one counts; when the last definition can't be worked out, it says which earlier line the value still comes from.
- **Functions, matrices and units:** `f(x) = …` functions, named matrices, and units given on their own, as `[E] = \mathrm{eV}`.
- **Conditions:** `x > 0`, `0 < t < T`, `n \in \mathbb{Z}`, `a \neq 0`; a symbol taken as positive by symbolic math is marked so. Sections in complex-number mode say so at the top, and entries from `[!given]` callouts are marked **Given**.
- The header names the section (with the headings above it) or the whole file, and the cursor's line; its menu switches the **Values to use** setting. A filter box narrows the list. Click an entry to go to where it was given; its button inserts the symbol at the cursor.

### Links panel

- **Links marked in each place:** the link to the note in front, or the mention of its name, is marked in blue, every one on the line and not only the first. Opening a place selects that link.
- **Places read as the note does:** math is typeset, bold, italic, struck-through and highlighted text show as such, links show their text, and the list, quote, callout and heading marks at the start of the line are left off.
- **Show more context** (a header button, remembered): each place shows its whole paragraph, up to four lines either way, and a display formula just after it, as in "by Newton's second law," followed by its `$$…$$`.
- **Search:** a box at the top keeps the places whose text has the words, or every place of a note whose name has them; matches are marked in orange, and Esc clears the box. It searches all three sections.
- **Fold by note:** an arrow before each note's name folds its places, and a header button folds or unfolds them all (remembered).
- **Unlinked mentions** now also list notes that link to the note somewhere else, as Obsidian does, and skip the name inside math, so a note called `sin` no longer matches every `\sin`.

### From trying 0.9.0

- **Math in preview titles:** the ⌘-hover preview of an outline heading and the preview of a link to a heading typeset the heading's math and formatting in their title, instead of showing `$\operatorname{Hom}(V,W)$`. The tooltip of a title or an outline row only appears when the text is cut short.
- **Light or dark drawing boards:** a sun/moon button at the top right of every drawing board (in its tab and in the scratchpad) shows that board light or dark whatever the app's look. The choice is per board and resets when the look changes, as with inverted PDFs. A new setting, **Appearance > Light drawing boards in the dark look**, makes light boards the default in the dark.
- **Text no longer cut off on drawing boards:** text whose stored size was measured elsewhere (by hand, or with other fonts) was cut at its box edge on the board though the picture in a note was right. Boards now measure their text again once the fonts are in; opening a drawing still writes nothing to it.
- **The file tree opens files in the current tab,** as links do: a click shows the file in place of the one in front and goes into back and forward. ⌘-click (Ctrl-click), the middle button, ⌘+Enter and the new **Open in New Tab** menu item open a new tab. A file already open is brought to the front, and new files still open in a new tab.
- **Removing text color:** **Remove Text Color** in the context menu wherever the cursor or the selection touches colored text (at the top level next to Format with nothing selected, among the styles with a selection). With the cursor in colored text, on its tags or at its edge, the whole span loses its color; a selection cuts the color out of only what is selected. **Clear Formatting** removes colors too, and **Default Color** is now called **Remove Color**.

### Also

- The sidebar tabs are a little narrower, so the right sidebar's twelve tabs fit one row. A panel that is new in a version goes next to its kind on its default side, not at the end of the drafts.
- The manual and the sandbox (in both languages) describe all of the above, with new practice notes for the variables and problems panels.

## 0.9.0: Drawing, back and forward, rearranged sidebars, a sharper outline

### Drawing (Excalidraw)

- **Drawing files:** `.excalidraw` files open in a tab of their own with the full Excalidraw editor, in the app's light or dark look and language, and save themselves a moment after each change. `[[note]]` links in a drawing open in the app. Start one with **New Drawing** in the file tree's menu, or **Markdown > Code, Tables, Dividers and Drawings > New Drawing…**, which makes a drawing in the attachment folder, embeds it at the cursor and opens it beside the note.
- **Drawings in notes:** `![[x.excalidraw]]` shows the drawing in the note, with an **Edit** button that opens it beside; a drawing changed in its tab updates in the note. Link previews, PDF export and notebook Markdown show drawings too; in the dark look they are turned dark, and PDFs keep them light.
- **Obsidian's drawings:** `.excalidraw.md` files from Obsidian's Excalidraw plugin open and save in the same format, so the same vault works in both; pictures added to them go into the attachment folder. (LaTeX and embedded notes inside them show as empty boxes for now.)
- **Drawing board in the scratchpad:** a sixth page, kept between runs; **Insert into note** saves it as a drawing file and embeds it at the cursor. The scratchpad's page keys are now ⌃⌥1–6.
- **Works offline:** Excalidraw's fonts, the Chinese hand-writing font included, come with the app; nothing is fetched from the network.

### Sidebars

- **Tabs arranged by what they are for:** the left sidebar keeps the tabs that find the way (Files, Outline, Links); the right sidebar holds the resources (Formula library, Constants, Chemistry, Functions) and, after a thin line, the scratchpad's drafts (Plot, Calculator, Structure, Code, Markdown, Drawing board).
- **Drag a tab** to another place in its row or to the other sidebar; a blue line shows where it lands. A tab's context menu has **Move to Left/Right Sidebar**, **Hide This Tab**, a **Tabs** submenu to show or hide any tab, and **Restore Default Layout**. Settings has a **Sidebar tabs** group with a side and a switch for every tab.
- The layout is kept in the settings, so every window and every start has it. A tab's View menu item and keys (⌃⌘1–7, ⌃⌥1–6) open it on whichever side it is, showing it again if it was hidden. The title bar buttons and the View menu now say left sidebar and right sidebar.

### New icons

- The interface icons (sidebars, scratchpad, title bar, format bar, tabs and panels) now all come from [Lucide](https://lucide.dev), so they share one grid, one stroke weight and round ends in both looks. The Constants sidebar's icon is now an atom. File icons in the file tree keep their own drawings.

### Links, back and forward

- **Back and forward in the editor:** until now only the browser had them, so after following a wiki link there was no way back. Each tab keeps its own history (100 places each way, while the app runs): ⌘⌥← / ⌘⌥→ (Ctrl+Alt+← / → on Windows and Linux), **View > Back / Forward**, the ‹ › buttons at the left end of every tab bar, or a mouse's side buttons. Going back lands on the same cursor and scroll. With a browser tab in front, the same keys go back and forward in the browser.
- **What counts as a jump:** links (in the editor, in previews and from the context menu), footnote reference ⇄ definition, `[[#heading]]`, F12 or ⌘-click to a definition, and jumps from the search box, outline, links, formulas, functions, output and LaTeX problems. Opening a file from the file tree is not a jump. The history follows renames and drops places in deleted files.
- **Links open as in Obsidian:** in live preview a click opens the link in the same tab and ⌘-click (Ctrl-click) in a new tab; in the source modes ⌘-click opens it in the same tab and ⌘⌥-click in a new one; the middle button always opens a new tab. The context menu gains **Open Link in New Tab**. A link to a file another tab already shows brings that tab to the front instead of a second copy.

### Outline

- **Headings look as written:** math is typeset (with your own commands), and bold, italic, struck-through and highlighted text and inline code show as such; links show their text. LaTeX section titles map `\textbf`, `\emph`, `\texttt` and `\(…\)` the same way.
- **Pin:** a pin in the outline's header keeps the outline on that file while you edit others; it follows renames and lets go once no tab has the file open.
- **Section previews:** hold ⌘ (Ctrl) over a heading to preview its section beside the outline, in the link preview's box, where it can be edited.
- **Open beside:** ⌥-click a heading, or right-click > **Open Beside**, opens it in a second view of the file on the right. Right-click also has **Go to Heading** and **Copy Link to Heading** (`[[note#heading]]`).

### The same file side by side

- **A second view of a file:** tab menu > **Open Another View on the Right**, **View > Open Another View on the Right** (⌥⌘S), or the outline's Open Beside. For text files (not PDFs, pictures or notebooks). Edits show in both views at once and the file is saved once; closing either view leaves the other working, and the pair comes back after a restart. Commands such as ⇧⌘E act on the view you are in.

### Editing

- **Text color:** eight colors (red, orange, yellow, green, blue, purple, pink, gray) from the format bar's **Text Color** button, **Text Color** in the context menu (the current color is ticked), or **Markdown > Format > Text Color**. Written as `<span style="color: var(--color-red)">…</span>`, the names Obsidian's themes use, with a light and a dark shade. Picking the same color again, or **Default Color**, removes it; with the cursor in colored text, the whole span changes color. Colors over several lines skip code, math, tables and the list or heading marks. PDF export prints the light shade; LaTeX export writes `\textcolor`.
- **Centering:** ⇧⌘C (Ctrl+Shift+C), **Paragraph > Center** in the context menu (ticked inside a centered block) or the format bar wraps the selection in `<div align="center">` and `</div>` on lines of their own, as GitHub reads them; `<p align="center">`, `text-align: center` and `<center>` are read too. What is between stays Markdown, even without blank lines. Live preview centers the lines and shows each tag as a small label until the cursor reaches it. Works in quotes, callouts and lists. Exports to PDF centered and to LaTeX as a `center` environment.
- **Paste a web address over selected text** to make a link, `[text](address)`. Not in code, math or an existing link, nor over an address.

### Reading

- **Narrower tabs:** tabs share the strip like VS Code's shrinking tabs, never wider than their names (names over 200 px are cut short, at least 88 px a tab). Settings > **Tab width** > **Always the whole name** brings back full-width tabs.
- **Inverted PDFs:** a button at the right end of the PDF toolbar inverts the pages for reading in the dark; marks, selections and link boxes keep their colors. A new setting inverts PDFs by default in the dark look; link previews of PDF pages follow it, and the export preview is never inverted.
- **Formula library previews:** hold ⌘ (Ctrl) over an entry in the formula library (or rest on it, as the link preview setting says) to see the whole formula, its forms and symbols in a box beside the list.

### Notebooks

- **Colored output:** printed output, tracebacks and results show the colors programs write (16 colors, 256 colors and full color; bold, dim, italic, underline), with a light and a dark palette so every color stays readable. Progress bars that rewrite their line with `\r` work as in a terminal.
- **Chinese in Matplotlib plots:** after a Python kernel starts or restarts, Stemma adds the first Chinese font the system has (PingFang or Hiragino Sans GB on macOS, Microsoft YaHei or SimHei on Windows, Noto Sans CJK or WenQuanYi on Linux) as Matplotlib's fallback, so Chinese titles and labels show instead of boxes; Latin text keeps its font. A Chinese font you set yourself is left alone, and nothing is imported until you import Matplotlib.
- Retina plots show at their intended size.

### Fixes

- **Structure draft:** clearing it no longer leaves the loading dots and the old drawing showing.
- **Link preview:** a note with a formula wider than the box no longer wraps all its text at the formula's width with the left edge cut off; the text wraps in the box and the formula scrolls on its own. With a long note name in the title, the name is cut short and the section stays in sight. The main editor in a narrow window benefits too.
- **Formulas in a quote** are muted with the quote's text (formulas in callouts are unchanged).

### Other

- **Manual** (links, outline, the same file side by side, text formatting, PDFs, notebooks, formulas, settings, shortcuts, a new section on arranging the sidebar tabs and a new chapter on drawing) and **sandbox** (back and forward, outline, color and centering, notebook samples, a new Drawing folder) updated in both languages.

## 0.8.3: Definitions put in, and derivatives by time

### Work Out Result (⇧⌘E)

- **Symbols defined before are put in:** after `s = 3t^2`, `s + 1 =` gives 3t² + 1. A definition is a single letter (it may carry a dot) set to math with other letters in it, earlier in the note or earlier in the same formula; definitions of definitions are followed through, and ones that come back round to themselves are refused rather than looped. A letter later given a number takes that number instead.
- **Derivatives by time with dots:** after `s = 3t^2`, `\dot s =` gives 6t and `\ddot s =` gives 6; `\frac{ds}{dt} =` gives 6t too (before, it gave 0). With `t = 2` given as well, `s =` and `\dot s =` both give 12. A dotted letter defined before, as `\dot x = …`, is put in as written.
- **Coordinates change with time, other letters are constants:** in math without t, as `x = r\cos\theta`, the letters coordinates are usually written with change with time: x, y, z, r, ρ, θ, φ, s and q, with subscripts too. So `\dot x =` gives ṙ cos θ − r θ̇ sin θ, and the first derivative by time in a note needs no dots written before it. Other letters, as α, ω, m or g, are constants. In math with t, as `x = A\cos(\omega t)`, all the other letters are constants. A letter the note writes with a dot, or as α(t), anywhere changes with time either way.
- **Speed in cylindrical coordinates in one key:** with `x = r\cos\theta`, `y = r\sin\theta`, `z = \alpha r` written before, `v^2 = \dot x^2 + \dot y^2 + \dot z^2 =` gives α²ṙ² + r²θ̇² + ṙ².
- **A derivative by a letter with a value is taken there:** with `x = 3`, `\frac{d}{dx} x^2 + x =` gives 9 (before, 2x + 3).
- **No made-up zeros:** the derivative of a letter nothing defines, as `\frac{dy}{dx} =`, is no longer worked out as 0; the status bar says to define it first.
- **Equations with derivatives:** the unknowns counted are the ones left after the derivatives are taken, so after `x = 3t^2`, `\dot x = 6` gets ⇒ t = 1. With more unknowns than equations, the status bar says which have no value, as before.
- **Where definitions are not put in:** a letter given a value with units or an uncertainty is not expanded into its definition, since SymPy does not keep units; a definition is not put in where a sum's index or an integral's variable would capture its letters; an integral by t of a coordinate's derivative is declined rather than half worked out.

### Other

- **Manual** (Formulas chapter) and the **sandbox**'s calculation practice updated with definitions and derivatives by time, in both languages.

## 0.8.2: One key for most math

### Work Out Result (⇧⌘E)

Work Out Result is now the one key for filling in a result after `=`. Numbers still go first, as before (instant, with units, significant figures and uncertainty); what numbers cannot do is handed to SymPy, and the answer is written in the same place after the equals sign, not on a new line, with no command to find in the Symbolic Math menu.

- **Matrices:** after `A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}`, earlier or in the same formula, `\det A =` gives −2. So do `A^{-1} =`, `A^T =`, `AB =`, `\operatorname{tr} A =` and a matrix times a vector. (Before, `\det` could not be read.)
- **Limits, derivatives and indefinite integrals:** `\lim_{x\to0}\frac{\sin x}{x} =` gives 1; an indefinite integral gets its + C.
- **Complex numbers and number theory:** `(1+2i)(3-i) =` gives 5 + 5i (before, "i has no value"); `\binom{5}{2} =` gives 10, `\gcd(12,18) =` gives 6, and `a \bmod n` works.
- **Sums and products with bounds:** `\sum_{k=1}^{100} k =` is worked out with numbers; to infinity or to a letter through SymPy, so `\sum_{k=1}^{\infty} \frac{1}{k^2} =` gives π²/6 and `\sum_{k=1}^{n} k =` gives n(n+1)/2. Sums inside sums stop after 10⁵ terms in all. A sum of measured values keeps significant figures as the sum written out would.
- **Logarithms to a base and degrees:** `\log_2 8 =` gives 3 and `\sin 30^\circ =` gives 1/2; `25^\circ C` is still a temperature, not an angle.
- **Functions defined before:** after `f(x) = x^2 + 1`, `f(3) =` gives 10, `f'(2) =` gives 4, and `f(x) = 10` gives x = −3 or x = 3. A derivative at a point written out, `\left. \frac{d}{dx}\left(x^2\right) \right|_{x=2} =`, works too.
- **Equations, every solution:** with the cursor at the end of an equation with no more unknowns than equations, all the solutions are written: `x^2 - 5x + 6 = 0` gets ⇒ x = 2 or x = 3. (Before, it said there was no solution.) With more unknowns than equations, the old "has no value" message stays.
- **Symbols without a value are worked out as symbols:** `(x+1)^2 - x^2 =` gives 2x + 1, and the status bar says which symbols have no value. Symbols given values earlier still take them, as written when they are exact; the variable of a limit, integral, sum or derivative is never replaced.
- **Exact or decimal:** math of exact numbers gives an exact value: `\arctan 1 =` now gives π/4 instead of 0.7854, and `\sqrt{8} =` gives 2√2. End it with `\approx` for the decimal. With decimals, units or values that are already as simple as they get (`\sqrt{2} =`, `e^2 =`), the result is a decimal; a number with no exact form, such as ∫₀¹ xˣ dx, is given as a decimal with `=` turned into `≈`.
- **Values from the same formula:** earlier lines of the same formula and what the same line says first (`m = 2, \quad m^2 =`) now count as given values, not only earlier formulas.
- **Quantities with units stay with numbers,** since SymPy does not keep units; in a note that counts significant figures, math with measured values is not handed to SymPy either.
- **Works while you move on:** the first SymPy call takes a second or two ("Working it out with SymPy…" in the status bar), and the answer is written where the command was given even if the cursor has moved. Without SymPy everything works as before, and for math only SymPy can do the message says how to install it.
- What is not a result after an equals sign (diagonalizing, eigenvalues, choosing which unknown to solve for) stays in the Symbolic Math menu.

### Link previews

- **A heading's preview no longer goes missing:** pointing at a second link to the same note (for example `[[Newton's laws#Second law]]`) while the first link's box was still closing could say "The note has no such heading or block" although the heading was there. The preview now always reads the part it shows from the note itself.

### Plots

- **Buttons in line:** in the plot draft, the Markdown draft, and a plot block with the cursor in it, the Mathematica button sat 6 px above the ⟲ reset button. They are on one line again.

### Other

- **Manual** (Formulas and Symbolic math chapters) and the **sandbox**'s formulas folder updated for the new Work Out Result, in both languages.

## 0.8.1: A Markdown draft, more calculator functions, and root signs in plot labels

### The scratchpad

- **Markdown draft:** a fifth tab of the scratchpad, a note beside the one you are writing, for keeping a problem in sight or for rough work. It is edited as notes are (math, snippets, callouts, tables, links, step and unit checking), is kept through restarts, and is shared by every window. Key: ⌃⌥5 (Ctrl+Alt+Shift+5 on Windows and Linux); Save As writes a `.md` file.
- **Commands act on the draft while it has the focus:** Work Out Result (⇧⌘E), Symbolic Math, significant figures, Cayley table, Plot Math, and the Markdown menu's formatting, headings and tables work on the draft and leave the note alone.
- **Copy to Markdown Draft** in a note's right-click menu (with text selected) adds the selection to the end of the draft and opens its tab. **Insert into note** puts the draft's selection, or all of it, into the note in front. Links are rewritten both ways, so they still lead to the same files.

### Calculator

- **`arcsinh`, `arccosh`, `arctanh`** are read as the inverse hyperbolic functions. Before, `arcsinh(1)` was read as `arcsin(h)`, with h the Planck constant.
- **More functions:** `sech`, `csch`, `coth`; `asec`, `acsc`, `acot` (also `arcsec`, `arccsc`, `arccot`, in the calculator's angle unit); `asech`, `acsch`, `acoth` (also `arsech`/`arcsech`, `arcsch`/`arccsch`, `arcoth`/`arccoth`); `cosec` and `sgn` as other names of `csc` and `sign`. `acot` takes arctan's range, (−90°, 90°], as SymPy and Mathematica do, so `arccot(-1)` = −45°.
- **No more surprising splits:** a name the calculator does not know is no longer read as a function followed by a measured constant with no value given: `sinc` now says it has no value instead of giving the sine of the speed of light. `sinx` with a variable `x` reads as before.

### Plots

- **Root signs in point labels:** a pointed-at or kept point such as an intersection showed `(1 − 3, 2 − 2 3)` instead of `(1 − √3, 2 − 2√3)`. The root signs are back in the labels, and in a plot's legend in PDF export and the manual.

### Other

- **Manual** updated for the Markdown draft and the new calculator functions, and the **sandbox**'s scratchpad folder for the Markdown draft, in both languages.

## 0.8.0: Plots like a graphing calculator, the scratchpad, code intelligence, and Linux

### Plots

- **The point under the pointer:** near a line of a plot block, the pointer snaps to it and a label gives the point's coordinates (and t or θ on a parametric or polar curve).
- **Points of interest:** the line under the pointer shows its zeros, highest and lowest points, axis crossings and where it meets the other lines as grey dots, and the label names them (Intersection, Zero, Maximum…). A projectile's path gets its top point. For graphs y = f(x), SymPy gives the exact value when there is one, such as (π/4, √2/2) for sin x = cos x, beside the decimals. Asymptotes are not taken for zeros.
- **Keeping points:** a click keeps a point on the plot, a click on its dot removes it, and kept points follow their line as sliders move. **+** on a kept label writes it into the block as `A = (…, …)`.
- **Inequalities:** a line such as `y > x^2`, `x^2 + y^2 \le 4` or `x^2 \le y \le 4` shades where it holds, and conditions after commas narrow the region. Edges are solid where they belong to the region and dashed where they don't, and the region's corners are marked. The shading is exact in SVG, PDF and TikZ.
- **Functions by cases:** `y = \begin{cases} … \end{cases}` draws a function by cases, across several lines and inside `\left\{ … \right.`, with a jump left open.
- **Draggable points:** a point `A = (a, b)` whose coordinates are sliders can be dragged, inside the slider ranges and on their steps. Letting go writes the values back into the block.
- **Families of curves:** `c \in \{1, 2, 3\}` draws one curve per value, in one color with one legend entry.
- **Derivatives and areas:** `f'(x)` and `f''(x)` of a function defined in the block; `\int_a^b f(x)\,dx` shades the area under the graph, and the legend gives its value.
- **Colors and line styles:** `\color{red}` (Chinese color names too) and `\text{dashed}`, `dotted`, `thick` or `thin` (also 虚线, 点线, 粗, 细). LaTeX export keeps them.
- **Mathematica:** the Mathematica button at the top right of a plot copies it as Wolfram Language (`Plot`, `ParametricPlot`, `PolarPlot`, `ContourPlot`, `RegionPlot`, `VectorPlot`, `StreamPlot`, `ComplexPlot`, put together with `Show`, with the block's colors and styles; sliders become a `Manipulate`). File > Export to Mathematica Notebook writes the note as a `.nb` file: headings become sections, text becomes text cells, and plot blocks and `wolfram` code blocks become input cells.

### The scratchpad

- **A bar on the right for drafts** used once and thrown away: a title-bar button, View > Toggle Scratchpad (⌥⌘\\), or ⌃⌥1–4 for each tab (Ctrl+Alt+Shift+1–4 on Windows and Linux). Drafts are kept through restarts and crashes, Save As makes a document of one, and the bin clears it on a second click. Every window shares the same scratchpad.
- **Calculator:** a scientific calculator that reads what you type as a calculator would: `2sin(30) + √2`, `5!`, `nCr(5,2)`, `3²`, `|x|`, `50%`, `2π`, `πr²`, `Ans`, a line starting with `×2` going on from the last result, variables, and every physical constant by name. Results to 10 significant digits, with an exact fraction or multiple of π when there is one. It warns about π in degrees mode and `sin(30)` in radians mode. A history to reuse or insert into the note (`≈` when rounded), and a key pad with an Inv row.
- **Plot draft:** type the lines of a plot block and the plot is drawn below them, with sliders, hovering, dragging and the Mathematica button. Insert into Note or Save As a note.
- **Structure draft:** Ketcher with the electron tools and ChemDraw keys, inserted into a note as a ` ```smiles ` block or saved as `.ket`.
- **Code draft:** a notebook of Python cells in one kernel started in the open folder, or a program in Python, C or C++ run into the output panel. Saved as `.ipynb`, `.py`, `.c` or `.cpp`.

### Math

- **Matrices in Symbolic Math:** matrices named earlier stand for their names, so `A^{-1}`, `A^2`, `A^T`, `A^\dagger`, products, `\det(\lambda I - A)`, `\operatorname{tr}` and `\operatorname{rank}` work on them, and `C = AB` makes `C` a matrix too. (Before, Simplify on `A^{-1}` gave `\frac{1}{A}`.)
- **Matrix submenu** in Symbolic Math: Inverse, Transpose, Determinant, Rank, Trace, Reduced Row Echelon Form, Kernel, Image, Eigenvalues, Characteristic Polynomial, Diagonalize (Jordan form when it cannot be) and Matrix Exponential. An inverse is written with the common denominator taken out.
- **Constants page** in the left sidebar (View > Constants, ⌃⌘5; Chemistry and Functions move to ⌃⌘6 and ⌃⌘7): 51 constants with the CODATA 2022 values and uncertainties, standard values and astronomical ones, searched by English or Chinese name, pinyin initials or symbol. Inserting into a note writes `h = 6.62607015 \times 10^{-34}\,\mathrm{J\,s}`, which Work Out Result then uses; in code, just the number. Values in other units, and as many significant figures as you choose. The calculator uses the same table.

### Code

- **Completion that finds what you mean:** `ke` finds `kinetic_energy` and `lsp` finds `linspace`; names written near the cursor come first, and the suggestion you picked last after the same letters comes first next time. Enter takes the suggestion shown even while a newer list is on its way, so it no longer starts a new line by mistake. The highlighted suggestion shows its signature and documentation beside the list, with an icon for its kind.
- **Code intelligence:** errors and warnings as squiggles, go to definition with F12 or ⌘-click (to another cell or file too), parameter hints after `(` and `,`, and hover with the description and a link to where a name is defined.
- **Everywhere code is:** notebooks, code blocks in notes and code drafts get the same completion and checks as code files, and a note's code blocks of one language know each other's names.
- **Auto-import:** completing a name from a module you have not imported adds the import (a setting, on by default).
- **Math completion** shows each command typeset beside its name, offers your own commands from Settings > Math, and offers the subscripted symbols the note already uses after `v_`.

### Notes and files

- **Link previews of more files:** hovering a link to a PDF shows the page `#page=N` names (and following it opens that page); to a structure file, the structure; to a code file, the file or the function `#name` or lines `#L10-L20` name, editable on click; to a notebook, its cells and outputs.
- **File icons** redrawn as one set, for light and dark, with icons for many more types: structure files, Mathematica, LaTeX's by-products, data, more languages, video, sound, archives and Office files.
- **PDF:** a PDF keeps its page when another tab comes in front and goes.

### Windows and tabs

- **Several windows:** File > New Window (⇧⌘N), each with a folder of its own, its own runs, terminals, kernels and language servers. A folder already open brings its window to the front. Windows open at a quit open again at the next start, and starting Stemma a second time opens a new window.
- **Recent folders:** File > Open Recent, the welcome page and the Dock menu list them; ⌘-click opens one in a new window.
- **Tab right-click menu:** Close, Close Other Tabs, Close Tabs to the Right, Close All Tabs, Split Right; for a file, Rename in the tab, Show in File Sidebar, Reveal in Finder, Copy Path, Copy Relative Path and Move to Trash; for a web page, Copy Address.
- **Folders in the search box:** a Folders filter finds folders, empty ones too, and choosing one opens the file tree down to it. The file tree's menu also gets Copy Path and Copy Relative Path.

### Linux

- Each release now has a Linux build for x64: an AppImage for most distributions and a `.deb` for Debian and Ubuntu, with a menu entry. They need glibc 2.35 or later (Ubuntu 22.04, Debian 12, Fedora 36 or newer). Linux uses the same keys as Windows. Without `$SHELL`, the PATH is read from bash, and conda, `~/.local/bin` and TeX Live are found.

### Other

- **Dialogs:** every dialog's buttons have the same look, and the math preview no longer shows over them.
- **README** reworked, with a Highlights table and new pictures and animations of 0.8.
- **Manual and sandbox** updated for all of the above, in both languages; new manual chapter 21 and sandbox folder 21 for the scratchpad. The group theory sample explains why `\abs` is red until its commands are pasted into Settings > Math.

## 0.7.0: Chemistry, upper-level physics and math

### Chemistry

- **Formulas and equations:** `\ce{}` and `\pu{}` (mhchem) are typeset everywhere math is: the editor, previews, notebooks and PDF; LaTeX export adds the package. `cee` and `pu` snippets type them, and the format bar and the language menus have a Chemistry group (arrows, equilibrium, conditions over the arrow, charges, hydrates, states, precipitates, bonds).
- **Balance check:** a reaction that does not keep its atoms or its charge is marked, with the count of each element on each side and a Balance action that fixes the coefficients.
- **Molar masses and the periodic table:** resting the mouse on a formula shows its molar mass and each element's share. The Chemistry sidebar has a periodic table with what is known of each element, a search by name, number, symbol or formula, and Insert Atomic Weight; Open the Full Table shows a large one in a tab.
- **Structure editor:** `.ket`, `.mol`, `.rxn`, `.sdf`, `.cdxml` and `.cdx` files open in Ketcher beside the note and are saved in their own format as you draw, so ChemDraw files stay ChemDraw files. Draw a Structure… in the format bar makes a new one where the cursor is.
- **Structures in notes:** `![[aspirin.mol]]` and ` ```smiles ` blocks (one SMILES per line, with a name, reactions with `>>`) are drawn in the note, in previews, tables and PDF export, with Edit and 3D buttons. A 3D view turns the molecule with its hydrogens. A drawing copied from ChemDraw can be pasted into a note.
- **Lone pairs, charges and mechanism arrows:** a strip in the structure editor shows each atom's lone pairs, counted from its electrons, and adds lone pairs, single electrons, ⊕ ⊖, δ+ δ− and curved arrows (full or fishhook) from a lone pair, a bond or an atom to an atom or a bond. They move with the atoms, are saved in `.ket` and `.cdxml` files and drawn in the note's picture.
- **Orbitals:** the same strip draws s, p and sp³ orbitals on an atom, for pictures of bonding. Drag the end of a lobe to turn it.
- **ChemDraw both ways:** in a `.cdxml` file, ChemDraw's own lone pairs, electrons, charges, δ captions, curved arrows and orbitals open here, and what is drawn here is written as ChemDraw's own symbols, so ChemDraw shows it. A saved file sits on ChemDraw's page. A `.cdx` file with ChemDraw's marks offers a `.cdxml` copy to edit.
- **ChemDraw's hotkeys:** rest the pointer on an atom or a bond and press a key from ChemDraw's Hotkeys sheet: `o`, `n`, `b`, `l` and the rest write a label; `m`, `y`, `Q`, `P` and the rest an abbreviation (Me, Boc, Fmoc, Ph…); `1` grows a bond, `2` a carbonyl, `3` a phenyl, `6` a ring; `+` and `-` change the charge; over a bond, `2` and `3` set its order and `a` fuses a benzene. The pointer's hotspot goes on to what was drawn, so `1 1 2 o` grows a chain, then a carbonyl, then an OH. ⌘Z takes each key back.
- **Significant figures:** a note with `sigfigs: true` (Markdown > Math > Significant Figures in This Note, or the status bar) rounds results as chemistry courses count: products to the fewest figures, sums to the last common decimal place, logarithms such as pH to as many decimals as their argument has figures.
- **Uncertainty and units:** `m = 2.50 \pm 0.02\,\mathrm{g}` carries its uncertainty into results, and results keep the units their symbols were written in (g/L rather than kg/m³).
- **ICE tables:** an ` ```ice ` block solves an equilibrium from the reaction, the starting amounts and the constant: the I, C and E rows, x, the pH and the 5 % rule.
- **Reagent tables:** a ` ```reagents ` block works out molar masses, mmol, masses, volumes, the theoretical yield and the yield.
- **Calibration curves:** a ` ```calibration ` block fits a line to the standards, with the uncertainties of slope and intercept, R², a plot, and the unknowns read off it.
- **TLC plates:** a ` ```tlc ` block draws a plate from each lane's spot distances and the solvent front, gives each spot's Rf, and colours spots of the same Rf alike, so a co-spot shows which is which. Faint spots and streaks are drawn as such.
- **Formula packs** for General Chemistry 1 and 2, Analytical Chemistry and Physical Chemistry, and a chemistry lab template with significant figures on.

### Upper-level physics

- **Step check for mechanics:** derivatives written in the working (`\frac{d}{dt}`, `\frac{\partial L}{\partial \dot\theta}`) are worked out before a step is compared, with dotted names as time derivatives. ħ, unit vectors (Cartesian, polar, cylindrical, spherical), `\sin^{-1}` and units written in words are read too. Run over real homework, it found two real slips and no false ones.
- **Lagrangian mechanics in symbolic math:** Series Expansion, Equations of Motion from L (Lagrange's equations solved for the accelerations) and Hamiltonian from L (the momenta, H and Hamilton's equations).
- **Phase portraits:** in a plot block, lines that give rates (`\dot x = v` and `\dot v = -x`, or one line `\ddot\theta = -\sin\theta`) draw the flow in the phase plane, with a path from each point given.
- **Formula packs:** Theoretical Mechanics, Electrodynamics (checked against Griffiths and Zangwill, 46 entries, SI with Gaussian forms apart), Quantum Mechanics, Mathematical Methods and Lab Data Analysis.

### Upper-level math

- **Your own math commands:** Settings > Math takes `\newcommand`, `\DeclareMathOperator` and the like, as in a LaTeX preamble. They are typeset everywhere, read by the checks and SymPy, and written into exported LaTeX.
- **Theorems and proofs:** formula packs can hold theorems, lemmas and definitions, inserted as `> [!theorem]` callouts; theorem callouts in your notes are listed in the library. Proofs end with ■. New packs: Complex Analysis, Abstract Algebra, and Probability and Statistics. `\operatorname` is read by the step check, and a skipped step says why on hover.
- **Complex analysis:** steps with `i`, conjugates, Log and Arg, or `z \in \mathbb{C}` are checked at complex points; two sides that differ only by a branch get a grey hint instead of a red mark. SymPy works out limits, residues, and Taylor and Laurent series about a point. A plot block draws a complex function by domain coloring, with a grid if asked.
- **Commutative diagrams:** a ` ```tikzcd ` block is drawn in the note and in PDFs, and kept as tikz-cd in LaTeX export.
- **Groups:** Cayley Table writes the table of a group (S_n, A_n, D_2n, Q_8, ℤ/n, U(n), products, groups given by generators). Permutations in cycle notation are checked step by step.
- **Number theory and fields:** Simplify, Expand and Factor work modulo n after `\pmod{n}` or over F_p; Solve on congruences uses the Chinese remainder theorem; gcd, lcm, φ(n) and `\bmod` are worked out. New Minimal Polynomial and Galois Group commands.

### Symbolic math and results

- **Definite integrals:** Edit > Symbolic Math > Definite Integral… asks for the variable and the limits (`\infty` too) and writes the value; when there is no closed form, it gives a number with `\approx`.
- **Written integrals and derivatives** are worked out by Integrate and Differentiate, instead of being wrapped in another integral or derivative. With part of a formula selected, symbolic math works on that part only.
- **Exact results:** Work Out Result gives an exact fraction when the math has only whole numbers and fractions. Ending the formula with `=` asks for the exact value, with `\approx` for a decimal; when only a decimal can be given, the `=` becomes `\approx`.

### Features that work together

- **One rule for earlier values:** Work Out Result, the step check, the unit check, SymPy and plots take the values written earlier in a note the same way. Settings > Math > Checking > Values to use picks this section or the whole file. Values with `\approx`, chains and several values in one formula count.
- **Settings:** a Checking group turns the step check, the unit check and the chemical equation check on and off one by one.
- **Plots** use the note's values (without sliders for them), are drawn inside callouts, quotes and lists, and are exported to LaTeX as pictures or as TikZ. `:=` is exported as `\coloneqq`.
- **Shortcuts:** one table for every shortcut, listed whole in Settings. ⌘B and ⌘I make text bold and italic (the sidebar moves to ⌘\), ⇧⌘F searches in files, and ⌃⌘1–6 open the sidebar panels.
- **Menus and names:** Markdown > Math gathers Work Out Result, Significant Figures, Symbolic Math, Plot Math and the Formula Library. Evaluate Math is now Work Out Result. The Run menu names F5 and F6 for the file in front.

### Other

- **Manual:** Manual in the status bar, Help > Stemma Manual or F1 opens a manual in English and Chinese, a chapter for each part of the app, with search.
- **Context menu:** right-clicking in a note offers what fits the place: open a link, work out or plot math, run a code block, edit a table, and formatting for a selection.
- **Export to LaTeX and Build PDF:** File > Export to LaTeX and Build PDF writes the `.tex` and builds it, opening the PDF beside the note.
- **Web links** in callouts and quotes look like links and open on a click.
- **Fixes:** link boxes, found words and pen strokes in the PDF viewer stay on their place. The PDF export dialog lists every page break mark.
- **README** rewritten for people who use Stemma, with pictures.
- **Sandbox:** new folders for the context menu (18), chemistry (19) and upper-level math (20), and new steps in the step check, plotting and symbolic math folders.

## 0.6.2: Symbolic math and plots

- **Symbolic math:** Edit > Symbolic Math works math out exactly with SymPy: Simplify (⌥⌘E, also derivatives and integrals written in the math), Expand, Factor, Differentiate, Integrate, Solve (a system, for the unknowns you pick), matrix products, inverses, transposes and determinants, Eigenvalues and Eigenvectors, and Characteristic Polynomial. The answer is written into the note. With SymPy installed, the step check also asks it before marking a step as wrong. It uses the Python of the settings; without SymPy, a notice says how to install it.
- **Plots:** a ` ```plot ` block draws graphs, curves in t or θ, parametric curves, equations in x and y, vector fields and points, written as the note's math is written. Parameters get sliders, and the picture can be dragged and zoomed. Edit > Plot Math (⌥⌘P) adds a block that draws the formula at the cursor. Plots print in PDF export.
- **Editing in link previews:** a click in a link or footnote preview edits that note there, saved like a tab, and a link inside a preview opens another preview on top.
- **Offline documentation in Chinese:** with the interface in Chinese, the Python and cppreference documentation downloads in Chinese where there is a Chinese version. cppreference has Open C++ and Open C.
- **Google sign-in in the built-in browser:** Google's sign-in pages are no longer turned away. If Google still refuses, a bar offers to sign in in the system browser.
- **Sandbox:** new folders 16 (symbolic math) and 17 (plotting).

## 0.6.1: Checking units

- **Units in the working:** give units to symbols in a problem's `> [!given]` callout, as `[m] = \mathrm{kg}` or `[v] = LT^{-1}`, or with a value, as `g = 9.8\,\mathrm{m/s^2}`. Symbols defined from them take their units. A step whose two sides have different units, terms of different units added together, and a unit inside a function or an exponent are marked, like the step check, under the same setting and Ignore action.
- **Sandbox:** a new folder 15 with a guide and a homework sample for the step check and the unit check.
- **Fix:** display math indented under a list item shows inside the item, in live preview and while it is edited.

## 0.6.0: Sandbox, step checking and themes

- **Sandbox:** File > Open Sandbox (also on the welcome screen) opens a temporary folder of samples, one numbered folder per feature, each with a guide and files to try it on, in English or Chinese to match the interface. A Sandbox badge in the title bar has a Leave button. The sandbox is deleted when you leave it, open another folder or quit.
- **Checking the working:** each step of a chain of `=` in a note is checked by putting numbers in for the symbols, using what the section says earlier and what a `> [!given]` callout gives. A wrong step gets a red mark, and one that only holds for positive values an orange one, with actions to ignore it or to add the assumption. `:=` marks a definition. Settings > Formulas can turn it off.
- **Theme:** Settings > Appearance > Theme chooses light, dark or the system's look. It applies at once, also to menus and the built-in browser.
- **Dropping files into the file tree:** files and folders dragged from Finder or another file manager are copied in, onto a folder or into the top of the open folder. A name already taken gets a number, so nothing is replaced.
- **Fix:** line numbers stay beside their lines after the font size or note width changes.

## 0.5.0: Programming

### Notebooks and running code

- Jupyter notebooks (`.ipynb`) open as cells and run in a Jupyter kernel, with Jupyter's keys, rich outputs (tables, pictures, formulas), `input()`, Interrupt and Restart. Files are saved as Jupyter writes them.
- Click the kernel name in a notebook to switch to another installed kernel or to any Python on the computer.
- C programs run like C++ ones, linked to the math library. clangd reads `.c` files as C, and completion in C files and `c` code blocks offers C headers and functions.
- Settings list the Pythons, conda and pyenv environments, virtual environments and compilers found on the computer, with their versions.
- The app finds programs on the PATH of your login shell, also when opened from the Finder, before the copies that come with macOS.

### Code

- A Functions page in the sidebar lists the functions of the file or of the folder, with usage cards.
- Python and C/C++ documentation can be downloaded once and read offline.
- A format bar, and a menu for each language with its common commands.

### Notes and Obsidian

- Footnotes, highlights, comments, tags, HTML, and previews of wiki links on hover.
- Outline, backlinks, more callout kinds, templates, table editing, file history and a word count.
- Pictures from the web, tables and properties in live preview, and file search by type with excluded folders.
- In callouts, code blocks edit as they do outside them, and `---` under a callout title is a rule.
- Typing `】】` with a Chinese input method steps out of a wiki link.

### Formulas, PDF and LaTeX

- The formula calculator works with vectors, explains why a formula cannot be worked out, checks equations, and reads units.
- PDF export lets you choose the paper, margins, text, header and footer.
- PDFs can be marked with a highlighter and a pen, and their web links open in the browser.
- Exported LaTeX works with picture names that have spaces or Chinese in them, and notes with Chinese text switch to a ctex profile.

### Other

- A built-in browser with an ad blocker and Chrome extensions.
- The sidebar can be resized by its edge.
- Fixes: tabs closed from the overflow list leave the list, and the delete button shows on PDF marks.

## 0.4.0: LaTeX

- Build `.tex` files with latexmk or Tectonic, and see the PDF beside the source. It rebuilds on save and marks errors on their lines.
- SyncTeX: jump from a source line to the PDF, and Cmd/Ctrl+click in the PDF to return.
- Export a note to LaTeX by profiles you can edit in the settings, with Article and ctex (XeLaTeX) built in.

## 0.3.0: Formula library

- Formula packs for the courses' subjects, searchable in a sidebar panel (also by pinyin initials), inserted with their symbols as Tab stops.
- Your own formulas, marked in notes with a `> [!formula]` callout.
- Work out formulas with numbers, and check their units.

## 0.2.0: Obsidian compatibility

- Wiki links: shown, followed, completed, and updated when notes are renamed or moved.
- Embedded pictures in notes. Pasted or dropped files are saved to the attachment folder of `.obsidian/app.json`.
- Pictures and PDFs open in tabs of their own; PDFs can be searched.
- Export a note to PDF as it reads.
- Code blocks, formulas and nested callouts work inside callouts, and imported LaTeX Suite snippets behave as in Obsidian.
- Tests on Windows, macOS and Linux in CI, which also builds a Windows installer and a Mac disk image.

## 0.1.0: First version

- Files and panels: open a folder, a file tree, quick open, search across files, and panels side by side.
- Markdown with four editing modes, an inline title, foldable callouts, and a choice of note width.
- Math typeset with KaTeX, with LaTeX Suite style snippets, your own snippets, and import from LaTeX Suite.
- Run Python and C++ files and code blocks, with input and an output panel.
- Terminals in the bottom panel.
- Code completion for Python, C++ and LaTeX, also from libraries through pyright and clangd.
- Settings in English and Simplified Chinese, switchable without a restart, and an app icon in Liquid Glass on macOS 26.
