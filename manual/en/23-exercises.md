# Exercises and the welcome guide

Use the welcome guide to get oriented. In the sandbox, exercises check what you do and turn green when you solve them.

## The welcome guide

Choose **Getting started** on the welcome page. Use the arrows to move between steps or select one of the four segments to go straight to that step.

1. **Make Stemma yours**. Choose a language for the menus and sandbox, preview themes and switch between light, dark and system appearance.
2. **Write your first note**. Notes and formulas work right away. To run code or build LaTeX files, open **Environment** to [check your tools](01-getting-started.md#checking-what-is-installed). Choose Python, Java, C and C++ tools under **Runtimes** and a LaTeX builder under **LaTeX**.
3. **Explore the sandbox**. Choose **Start the Learning Path** to open the sandbox at its learning path. This step also shows your completed sandbox exercises, including optional ones.
4. **Open your own folder**. Choose a folder of notes and code or an existing Obsidian vault.

**Language**, **Appearance** and **Environment** are available at the top right of both screens. Click outside a panel or press Esc to close it. Choose **Back to welcome** or press Esc with no panel open to leave the guide. The guide starts closed each time you visit the welcome page.

## Exercises in the sandbox

This is a **temporary folder**. Leaving clears practice files and their history but keeps exercise progress. Sidebar and format bar layouts are temporary in this window. Other settings, drafts and personal tasks are shared. [Tasks linked to practice files](25-tasks.md) are temporary. Click **Leave** to choose whether to keep them without the links.

File > Return to Sandbox Home and Show Learning Path keep your work. To keep a copy, choose File > Save a Copy of the Sandbox… and pick a folder outside the sandbox. Confirm Reset Sandbox… to replace the files with fresh examples.

Symbolic links between practice files point to the saved copies. Links to external files still point to the originals, which stay outside the copy.

Open the **Worked example index** in **00 Worked examples** to choose one of 12 projects and check the result yourself. For automatic checks, open **Learning path**. It follows the six groups in the file tree, from **A Note basics** to **F Workflow tools**.

Pick any topic. Each note explains one idea at a time. Try it right away below the exercise or in the sample it names. Once you finish the basics, you can move on and come back to the optional exercises later.

- The learning path shows how many of the basics you’ve ever completed in each note. **✓ Basics 3/3** stays complete even with optional exercises left. Exercises with the same title in the same note keep their history across updates.
- The five groups in **F Workflow tools > 24 Shortcuts** are entirely optional. The learning path shows each group’s own progress. See [Keyboard shortcuts](20-shortcuts.md) for the full list.

- Each exercise is a box with To do beside its title. Do what it asks just below it, in the note, or in the app: once every check holds, the box turns green and says ✓ Done.
- The exercises that ask for keys check that the keys were pressed, and, where they name a file, that this file was in front. Keys of the menus count too, and so does doing the same from the menus or the command palette where the exercise asks for a command.
- The **Basics** and **Optional** counts in the status bar remember each exercise you’ve completed. Click a count to go to the next unfinished exercise in that group. Switching from section to line focus, for example, keeps credit for the section exercise.
- Done means your answer passed this time. Done before means it passed earlier. Help > Reset Exercise Progress… clears history only for the selected folder, initially the sandbox. Notes and answers stay in place. Check the full path and completed count before selecting a personal folder. Correct answers may count again.
- Hover over a link with Cmd or Ctrl held down to see the last result beside each exercise. Previewing a note does not run its checks or update its progress.
- A few exercises have a Hint folded below them: click it to open it.

## Writing your own

An exercise is a callout of the kind `exercise` with one or more checks on its title line, each in an Obsidian comment `%%…%%`. They work in any note, not only in the sandbox:

```markdown
> [!exercise] Make a word bold %%has **important**%%
> Make "important" in the sentence below bold.

This sentence is important.
```

- Add a separate `%%optional%%` comment on the title line, as in `> [!exercise] Bold a word %%has **important**%% %%optional%%`. The exercise is checked and remembered but counts only toward optional work. The marker alone is not a check. Without any optional exercises the single Exercises count still shows how many pass now. Use distinct titles within a note, as history depends on the note’s path and each title.
- The answer is the text after the callout up to the next exercise or the next heading of level one or two. Leave an empty line between the callout and the answer, or the answer becomes part of the callout.
- Live preview and hover previews hide the checks. Put the cursor on the title line to see and edit them. Like any comment, they are left out of reading view and of exports.
- Regular expressions are written between slashes, `/…/`, and may end with `i` to ignore case.

Formulas in the prompt are examples. Mentioning $x > 0$ there still lets the checker try negative values. To supply a condition for checks and calculations, nest a Given in the prompt.

```markdown
> [!exercise] Double the value %%has 6%%
> Find $2a$ using the value of $a$.
>
> > [!given]
> > $a = 3$

$2a =$
```

You can also leave a blank line after the prompt and write a separate `> [!given]` in the answer. Assume positive adds the condition there, creating a Given in the answer if needed.

Each exercise has its own values. To share conditions, put a Given before the first exercise in a section. Givens, definitions, units and working inside each exercise apply only there. Whole file lets you use shared conditions from other sections while keeping exercises separate. Start a new group of exercises with a level one or two heading.

Both exercises below can use $a = 3$. Only the first has $x > 0$, so the last step in the second exercise still gets an orange mark.

```markdown
## Two exercises

> [!given]
> $a = 3$

> [!exercise] Simplify %%has ax%%
> Simplify the expression below.
>
> > [!given]
> > $x > 0$

$a\sqrt{x^2} =$

> [!exercise] Fix the last step %%has |x|%%
> This time $x$ can be any real number.

$y = a\sqrt{x^2} = ax$
```

| Check | Holds when |
| --- | --- |
| `has text` | The answer contains the text (runs of spaces count as one) |
| `lacks text` | The answer does not contain the text |
| `re /pattern/` | The answer matches the regular expression |
| `not-re /pattern/` | The answer does not match it |
| `step start of an equality` | The answer is one inline or display formula that keeps the given start and continues with a new equivalent expression. Each new step must pass the check |
| `note-has text`, `note-re /pattern/` | The same for the whole note |
| `key name`, `key name in file` | The shortcut of that name in Stemma's table of shortcuts was pressed, with that file in front if one is named |
| `did command`, `did command in file` | A command of the menus was carried out, by its key, the menus, the command palette or the right-click menu (and for `run` and `check`, the run button) |
| `opened file` | A file of that name was opened |
| `event name` | Something else happened: an editing mode chosen (`mode:live`, `mode:source`…), a link preview shown (`link-preview`), a preview from the outline of a section, a notebook's cells or a PDF's page (`outline-preview:note`, `outline-preview:notebook`, `outline-preview:pdf`), a panel of a sidebar shown (`panel:outline`…), text searched or marked in a PDF (`pdf-find`, `pdf-marks`), a note exported to PDF (`pdf-exported`), homework exported a page per problem (`homework-exported`), a PDF saved or split in the PDF toolbox (`pdf-tools-saved`, `pdf-tools-split`), a web page opened (`browser-page`), a page or a selection clipped (`web-clip`, `web-clip-selection`), printed text read (`text-ocr`), a math image read (`formula-ocr`), text and math read together (`formula-ocr-mixed`), a result inserted (`formula-ocr-insert`), a box drawn round math on a PDF (`pdf-pick-formula`) |
| `file path`, `file path has text`, `file path re /pattern/` | A file exists at that path relative to the note's folder or, with a leading `/`, the workspace root (`*` stands for any characters but `/`), and has that text in it if one is given |
| `no-file path` | No file has that path, as when a file has been renamed |
| `setting key = value` | A setting has that value, written as JSON (`"dark"`, `true`, `16`) |
| `setting-has key text` | A setting written as text or as a list contains the text |

For example, `%%step a = (b + c)^2%%` asks for a formula starting with `a = (b + c)^2`. Both `= b^2 + 2bc + c^2` and `= b^2 + c^2 + 2bc` complete it. Stemma [checks the steps](08-checking.md) by substituting numbers, without using givens from other exercises. Repeating the original expression, deleting the last step or writing a step Stemma cannot check leaves the exercise open. Use `step` for simple algebra. It needs enough reliable numerical samples and consistent units. It skips summations, product operators, integrals and powers of quantities with units when the exponent varies.

`has 6` also matches `16` because it looks for text. Use `step` to check equivalence. It accepts different forms of the same value. For a numerical value or a simple bound such as `x > 0`, nest a `[!given]` callout in the prompt, or place it before the first exercise in this section or a parent section. Keep the answer to one formula. Stemma also tries values that could make a new denominator zero. For example, changing `x + 1` to `(x^2 - 1)/(x - 1)` loses `x = 1`. Sampling cannot prove that every point is covered.

Keys, commands, opened files and events count from when the folder was opened. Exercises that share a check can turn green together. A malformed argument or regular expression in a recognized check is flagged beside the title. Unknown keywords are treated as ordinary comments. A callout with only such comments does not count as an exercise.

These events distinguish actions that can otherwise look alike.

- `event run:success primes.c` checks that the file ran in the output panel and exited with code 0. `event run:with-input stats.cpp` also requires input containing a non-whitespace character in that run. Neither check compares the program's output.
- `event run:location error_demo.py` checks that you clicked a location in the output panel and jumped to the named file.
- `event samples:passed sum_files.py` checks that **Run all** passed every [assignment sample](11-running-code.md#check-an-assignment-with-samples) for the named file.
- `pdf-title-header` checks that a PDF was saved with `{title}` in its header. Changing the settings or putting the file name only in the footer does not count.
- `web-clip` checks that a whole page was saved in the chosen clipping location. `formula-ocr-screenshot` checks that recognition returned content from a screenshot.
- `text-ocr-joined` checks whether wrapped lines were joined when copying or inserting printed text.
- `image-crop` checks that a cropped copy was saved and its link applied. `image-pick-formula` checks that part of an image was sent to the recognizer. This step works even without an installed model.
- Undoing or redoing a cell insertion counts in both notebook edit mode and command mode.
- `key next-stop` and `key previous-stop` check movement between placeholders. `key next-cell`, `key next-row` and `key leave-environment` check moving to another cell or row and leaving a math environment. Tab and Enter in ordinary text do not count.
- `link:here filename` and `link:tab filename` check a wiki link followed in the current tab or a new tab. `link:backlink filename` checks a jump from a backlink. Include the extension, as in `event link:tab Momentum.md`.
- `links:preview filename` checks a preview of that file from the Links panel, as in `event links:preview Momentum.md`.
- `tab:preview filename` checks a preview of that file from the tab bar, as in `event tab:preview Momentum.md`.
- `pdf-read-page` checks that a full PDF page was captured for recognition.
- `tree:preview filename` checks a preview of that file from the file tree, as in `event tree:preview Momentum.md`.
- `link-preview:note` and `link-preview:drawing` check for a note or drawing preview. `link-preview:footnote` checks for a preview of the footnote text and `link-preview:footnote-reference` for the line that cites it. `link:web` checks a web link clicked in a note and `browser-address` an address or search submitted in the browser.
- `outline:pdf-bookmark` checks a bookmark chosen in a PDF outline and `tab:show-in-tree` a file shown in the tree from its tab.
- `pdf-ocr-link` checks that an OCR result was inserted with its PDF page link.
- `settings:run` and `settings:latex` check which settings page was opened. `panel-hidden:functions` checks hiding Functions from its tab menu. `panels:reset` and `format-bar:reset` check restoring the default sidebar layout and the default buttons for notes.
- `panels:overflow` checks that you chose a tab from **…** in either sidebar. Opening the list or switching tabs with a shortcut does not count.
- `panels:expand` checks expanding a right sidebar tool across the editor. `manual:last-result` checks pressing Enter on the last of several manual search results.
