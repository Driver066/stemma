# Notebooks

`.ipynb` files open as cells, run in a Jupyter kernel or JShell, and are saved in the format Jupyter writes.

## Notebook views

Use the mode button at the top right of the tab bar to change the view for the whole notebook. Set **Default notebook view** under Settings > Editor. The [same seven views as in notes](02-editing.md#editing-and-reading-modes) keep cell boundaries, code and outputs in place.

- **Live Preview** is the default. Click text to edit it in place. Click the gutter to select the cell. When you move to another cell or press Esc, the previous Markdown cell shows your formatted edits without running any code. Choose **Live Preview with Markers** to keep Markdown markers visible.
- **Source with Highlighting** and **Plain Source** show the Markdown in every cell, even after you press Esc or move to another cell. You can still run code cells.
- **Reading View**, **Read-Only Source with Highlighting** and **Read-Only Plain Source** let you find, select and copy text. Switch back to an editing view to make changes, start a run or clear output. Cells already running can finish. You can still answer a prompt or interrupt the kernel.

Changing the view leaves the file and kernel alone. Esc and Enter still switch between Jupyter command and edit mode within an editable view.

## Find in a notebook

Press Cmd/Ctrl+F to search the **Current cell**. Choose **Entire notebook** to search Markdown, code and raw cells, including unsaved edits. Turn on **Include outputs** in either scope to find printed text, error messages and text or Markdown results. Pictures and attachments are skipped.

- In the Find box, Enter and Shift+Enter go to the next and previous match without running a cell. Esc closes Find. Pressing Cmd/Ctrl+F while the bar is open returns to the query.
- To replace text, choose **Current cell** in an editing view and turn off **Include outputs**. Searching the whole notebook or including outputs only finds matches.

## Editing Markdown cells

You can write, typeset math and plot a curve without starting a kernel. Click a paragraph or select its cell and press Enter. Press Esc for command mode, then Enter and Cmd/Ctrl+Z to undo your last edit. Shift+Enter renders the cell and selects the next one. Cmd/Ctrl+Enter renders it and stays there. In a source view you keep seeing the source.

- Right-click and choose **Editing Mode for This Cell** to change just this cell until you leave it.
- Select text and press Cmd/Ctrl+B for bold or Cmd/Ctrl+I for italics. You can also use the Markdown menu, format bar or right-click menu.
- Type `[[` to choose a workspace file. Both wiki links and relative links open files. Pasting a screenshot inserts an `attachment:` link and saves the image inside the cell. Splitting the cell keeps the picture with its reference. Merging cells renames different pictures that share a name. When you switch to a code cell, Stemma keeps the pictures in cell metadata until you switch back to Markdown.
- In Live Preview, clicking a number in a table places the cursor where you click. Select the whole number to replace it. Tab moves to the next column and Esc leaves the table. A wide table keeps its horizontal position when you switch cells.
- Ticking a task box changes the text. Click a foldable callout’s heading to open or close the answer. While editing, use the arrow beside the heading. The callout keeps its state when you switch cells. Reopening the notebook restores the default in the file.
- Click a line of a quote or a code example to edit that line. Live Preview shows code fences and syntax colors. Reading View hides the fences. Click inside a Python example to see the Jupyter, Markdown and Python menus together. Right-click a code line, formula or table for actions that apply there.
- Click a formula to edit its source. An inline formula previews above the line. A display equation previews below its source. To insert a formula from the library, put the cursor in a Markdown cell first, then click the formula’s insert button.

Labeled display equations are numbered in the order of the Markdown cells. Try writing `d = gt^2/2 \label{eq:fall}` in display math in one cell and `\eqref{eq:fall}` in the next. Moving cells updates the numbers. If a label is used twice, the later cell shows a warning and references point to the first definition. Code cells and outputs do not count.

Click a plot to inspect a point or drag to pan. Click **Edit** on the plot to open its source.

Put known values above the `plot` block in the same cell. For example, write `$g = 9.8$`, then put `y = g x^2 / 2` in the block. The plot reads values from earlier in that cell. If a value is missing, the warning gives its name and line number. In the sandbox under **D Code and notebooks > 09 Notebooks**, try “Free fall” in `sample.ipynb` to see cross-cell references, a curve and a diagram with an arrow.

## Running Python code

> [!warning] Running Python code requires ipykernel
> By default the kernel uses the Python selected under Settings > Run. Install `ipykernel` and `jupyter_client` there with `python3 -m pip install ipykernel jupyter_client`. If Linux refuses that, use a virtual environment or `sudo apt install python3-ipykernel`. Help > Check Environment… shows the versions of both packages and the plotting libraries `matplotlib` and `numpy`, with installation steps for missing packages. Install `pandas` separately to run the sandbox code cell that creates a DataFrame.

When Jupyter packages are unavailable, choose **Choose Python** below the toolbar to select another interpreter. Expand **Python path and install command** to see which interpreter needs the packages. **Copy install command** only copies text. After installing the packages yourself, choose **Check Again**. This starts the kernel and preserves existing outputs. Run the cells when you are ready.

## C and C++ notebooks

Open **Help → Check Environment** for the conda command to install xeus-cpp. In Settings → Run, set **Python for C/C++ kernels** to the Python in that environment. This leaves your regular Python environment alone. **Find automatically** uses the Python selected above. The C/C++ kernels it sees appear below the picker. Click **Refresh** after installing a kernel. You can ignore “No C/C++ kernels found” if you only run Python or compile C/C++ source files.

Click the kernel name in a new or existing notebook and choose an installed standard, for example C11, C17, C23, C++17, C++20 or C++23. Only the selected kernel spec goes into the file. The compiler settings for source files are independent.

Run `#include <stdio.h>` and `int n = 6;` in one cell, then `printf("%d\n", n * 7);` in another. With xeus-cpp print values explicitly. Restart before repeating definitions, or assign new values to existing variables. To use scanf with a real terminal, run a complete C file. A separate xeus-cling environment can display the value of a final C++ expression without a semicolon.

In C++ cells and drafts, **≪** turns the final expression into a visible `std::cout` statement and adds `<iostream>` when needed. Try `a.size()` on the last line. Click **≪**, check the source and then run it. The edit is undoable and does not execute code. Use values with a stream insertion operator. Keep calls that return void, such as `a.push_back(11)`, on earlier lines.

To check the standard, include `<stdio.h>` and print the compiler macro with `printf("%ld\n", (long)__STDC_VERSION__);` in C or `printf("%ld\n", (long)__cplusplus);` in C++. C11 prints 201112 and C++20 prints 202002. Available kernels vary by platform.

## Java notebooks

Open or create an `.ipynb`, click the kernel name and choose **Java (JShell)**. Choose JDK 17 or newer in Settings > Run. The built-in kernel uses this JDK and your Java classpath. It works without Python or a Jupyter installation.

Run `int width = 6;` in one cell and `width * 7` in the next. The second cell displays 42. Methods, imports and variables last until you restart or switch kernels. A read from `System.in` opens an input box. Use Interrupt to stop a long calculation.

Use JShell snippets in code cells. If you define a class with a main method, call it explicitly. JShell terminal commands such as `/open` belong in the terminal. With Java language tools installed, completion uses a combined view of the cells in file order. Execution uses the order in which you run them.

Place the cursor on `System.out.println` in a code cell and choose **Jupyter > Documentation > Look Up Name in Java API**. See [Functions and documentation](13-functions-and-docs.md) to install the offline reference.

The file stores your cells, outputs and kernel choice. For use outside Stemma, choose an installed Java kernel in that application. The **Export Script** command writes `.jsh` for Java, with Markdown as comments. In JShell, use `/open Steps.jsh` to load the exported script.

Export only writes the script. Open the `.jsh` and press F5 to run it in a fresh JShell with your selected JDK and classpath. The script receives end of input. F6 and F9 are available for Java source files only. Use `System.out.println` to show values. To keep variables, send a selection to the interactive JShell.

## Running

- Shift+Enter runs the cell and moves to the next; Cmd/Ctrl+Enter runs it and stays; Opt/Alt+Enter runs it and adds a cell below.
- Click the triangle to the left of a code cell to run it. Select a cell or hover over it to show the move and delete buttons at its top right.
- Use the top toolbar to add code or Markdown cells and clear outputs. The double triangle runs all cells, the square interrupts execution and the circular arrow restarts the kernel. Restarting clears the kernel's variables.
- A cell that calls `input()` shows a box for the answer below it.
- Output can be text, pictures, tables, HTML and Markdown.
- Text keeps the terminal colors a program prints, as IPython's errors, pytest, rich or colorama write them, in shades that suit the light or dark theme. A carriage return goes back to the start of the line, so progress bars update in place. For example, in `print("\033[1;32mpassed\033[0m")` the editor highlights each sequence, `\033[1;32m` and `\033[0m`, as a unit. Run the cell to see “passed” in bold green.

## Run times

The clock under each code cell starts when the kernel begins executing it. Time in the queue is excluded. Waiting for your answer to `input()` counts. Even a cell with no output shows its time. Hover over it for the start and finish times and the duration in milliseconds. Failed and interrupted cells show how long they ran. Skipped cells keep their previous times.

When you choose **Run All Cells** or **Restart Kernel and Run All**, the status bar measures the wait from the command to the end of the run, including kernel startup and gaps between cells. Hover over the time to see three figures.

- **Last full run** shows the most recent successful run of the whole notebook. A dash means none has finished yet. Running individual cells or a range, interrupting a run or hitting an error leaves this figure unchanged.
- **Sum of latest cell times** adds the most recent finished execution of each code cell in the notebook. Rerunning a cell replaces its previous time.
- **Session execution time** adds every execution since you opened this tab, including reruns. Restarting the kernel keeps this total.

Commands such as **Run Up to This Cell** show the time for that range while it runs. Edited cells label the old time **Previous run**. Clearing a cell's output removes its time too. Closing the tab discards these records. Stemma keeps them out of the `.ipynb` file.

## Checking output

When you edit a cell, its old output stays visible. Click **Run Cell** beside the notice to update it. If you change code above a cell or run an earlier cell out of order, the output below may also be out of date. Click **Run Up to This Cell** to run from the top through that cell in order.

A queued cell keeps its output and execution number until it starts running. If an earlier cell fails or the kernel cannot start, cells that never run keep their previous results. Empty cells are skipped. Choose **Clear This Cell’s Output** to remove an old result from an empty cell.

Choosing another kernel or Python keeps existing output and marks the previous kernel. No cells run automatically. The notice stays when saved, even if a new kernel fails to start. Run or clear each affected cell to remove its notice.

For example, run `v = 3` in the first cell and `print(v * 2)` in the second. The result is 6. Change the first cell to `v = 5` and run just that cell. The second cell still shows 6 until you run it again to get 10.

After you save and reopen a notebook on this computer, Stemma can still show which code changed and which cells ran out of order. Try changing `v` back to 3 without running the cell, then save and reopen the notebook. Check the notice beside 10 before you run through the second cell.

Stemma keeps a limited local history of code fingerprints and run order for recent saves. It adds nothing to the `.ipynb` file for this check. A different folder, path or file version may have no matching record. **No local run record for this output** means Stemma cannot verify which code produced it. Stemma still compares saved execution numbers and tracks edits you make here.

Opening the file never runs code. Before handing in your work, choose **Restart Kernel and Run All** in the Jupyter menu to check your results from a fresh kernel.

## Focus mode

Choose View > Focus Mode or press Cmd+Opt+F (Ctrl+Alt+F on Windows and Linux). Click Focus in the status bar or press Cmd+Opt+Shift+F to switch units. Right-click Focus to choose one directly. Hold the button to see all cells and outputs at full brightness in this pane. Release it to restore the previous view.

- **Block** (the default) keeps the selected cell and its output bright. Press Esc for command mode and use ↑ and ↓ to change cells.
- **Section** starts at the current Markdown heading, includes its subsections and stops before the next heading of the same or higher level. Cells before the first heading form a section of their own. If there are no headings, only the selected cell stays bright.
- **Line** highlights the cursor line and all selected lines while you edit code, Markdown or raw text. The output stays bright. In command mode the whole selected cell stays bright.

With [typewriter scrolling](02-editing.md#focus-mode) on, typing scrolls the notebook to keep the cursor line near the middle of the pane. Clicking leaves the text in place. Changing the focus unit works without a kernel and leaves the file unchanged.

## The status bar

With a notebook in front, the status bar at the bottom of the window shows, from left to right:

- The errors and warnings (those the spelling check finds, only when there are any).
- While cells run: "1 running" and "2 waiting".
- [Run times](#run-times). Hover to see the three figures.
- **Edit / Command**: in edit mode what you type goes into the cell; Esc switches to command mode, where single keys such as A, B, M, Y and D D act on cells, and Return goes back to editing.
- **Cell 3 of 12**, then the cell's kind (Code, Markdown or Raw) and, for a code cell that has run, the number it ran as, such as `[5]`. **Click it to type the number of a cell to go to.**
- In edit mode, the line and column of the cursor in the cell (and how many characters are selected, if any).
- The kernel: its dot, name and state (Idle, Busy, Starts when a cell runs…); click it to switch the kernel or Python, as with the button at the right of the toolbar.
- In [focus mode](#focus-mode), click Focus to switch between line, block and section.
- "Jupyter Notebook": click it for the Jupyter menu below.

## The Jupyter menu

**Jupyter** stays in the menu bar. Its commands use the selected cell, marked by a colored bar. The menu beside it follows the cursor.

- In a Markdown cell, **Markdown** offers formatting and insertion. In a Python example inside that cell you also get **Python**. The run keys still render the Markdown. If the example matches the kernel language, you can copy it into a new code cell below and run that separately.
- In a code cell, **Python**, **Java**, **C** or **C++** offers commands for the current cell. Try toggling a comment, looking up a name or formatting just that cell with a compatible formatter. Jupyter still runs the cell in the current kernel.

Right-click to act on the cell you clicked. Right-click its gutter for cell operations such as moving it or running a range. To split a cell, right-click at the split point in its editor.

- **Running**: Run Cell (F5), Run Cell and Select Next (Shift+Enter), Run Cell and Insert Below (Opt/Alt+Enter); Run All Cells, **Run All Above** (without this cell), **Run Up to This Cell** (with it), **Run This Cell and Below**.
- **The kernel**: Interrupt (`II`, or Shift+F5), Restart (`00`), **Restart Kernel and Clear Outputs**, **Restart Kernel and Run All**, Choose Kernel.
- The **Cell** submenu: insert a code or Markdown cell above or below; change it to code, Markdown or raw; **Split Cell at Cursor** (Ctrl+Shift+-, Ctrl on a Mac too; a selection splits it in three); **Merge with Cell Below / Above** (`Shift+M` merges with the one below; the merged cell keeps the upper cell's kind and loses its output); move up or down; delete, and undo a deletion (`Z`).
- **Clear This Cell's Output** and **Clear All Outputs**.
- **Export Script (.py or .jsh)** for Python writes a `.py` of the same name beside the notebook, each cell starting with `# %%` (as VS Code, PyCharm and Spyder read cells), Markdown cells as comments, and lines that only IPython understands, such as `%matplotlib` and `!pip`, commented out. Exporting again replaces the file it wrote before; a file of that name that it did not write is left alone.
- For C and C++, **Export Source with Cell Markers** writes `.notebook.c` or `.notebook.cpp` beside the notebook. It preserves cell order, adds `// %%` markers and comments out prose. Add a main function or move declarations as needed before running. Rename the previous export to keep your edits before exporting again.
- **Documentation** follows the selected kernel. Look up a Java name in the Java API, open the C or C++ reference, or browse Python's standard library, NumPy and the Jupyter notebook guide. In a Python code cell, place the cursor on a name and look it up from **Jupyter > Documentation**. Imports in this cell and earlier code cells can expand aliases, such as `np.linspace` to `numpy.linspace`. No cell needs to run.

## Chinese in plots

Matplotlib's own font has no Chinese, Japanese or Korean characters and draws boxes for them. A Python kernel here adds a font of the system for those characters once Matplotlib loads (PingFang or Hiragino Sans GB on macOS, Microsoft YaHei or SimHei on Windows, Noto Sans CJK or WenQuanYi on Linux), and the rest of the text keeps its usual font. Nothing changes if you already chose such a font in `matplotlibrc` or `rcParams`; setting `font.family` yourself after the import replaces the added font, so list one there too, for example `plt.rcParams["font.family"] = ["serif", "Songti SC"]`.

## Completion and errors

Point at a function call to see equations in its documentation before running any cells. For a definition in another cell, click the cell and line number in the card to jump there.

Python code cells are read by pyright as one file, so a cell completes names that other cells define, along with libraries, and shows documentation, parameters, errors and definitions as a Python file does ([Running code](11-running-code.md)). Lines such as `%matplotlib inline` and `!pip install` are left out.

The [English spelling check](08-checking.md#english-spelling-and-grammar) covers comments too. Type `# The avergae speed` in a code cell or in a Python code block inside a text cell. Both mark `avergae`. Click the entry in the Problems panel to go to that cell.

## Outline

The Outline view of the left sidebar lists the notebook's headings and code cells; click one to go to its cell, see [Outline](16-organizing.md#notebooks-and-pdfs).

## Kernels

Click the kernel's name in the toolbar to give this notebook another installed kernel (written into the notebook), or another Python (remembered only on this computer).

## Keys

As in Jupyter: Esc goes to command mode, Enter back to editing.

| In command mode | Does |
| --- | --- |
| `A` / `B` | Add a cell above / below |
| `M` / `Y` / `R` | Make it Markdown / code / raw |
| `DD` | Delete the cell |
| `Z` | Undo a deletion |
| `Shift+M` | Merge with the cell below |
| `II` | Interrupt the kernel |
| `00` | Restart the kernel |
| Up and down arrows | To the cell above / below |

After `A` or `B`, you can type in the new cell right away. Press `Cmd+Z` (`Ctrl+Z` on Windows and Linux) to undo the insertion and return to the original cell. If you typed anything, undo the text first, then press the shortcut once more when the cell is empty. Press `Cmd+Shift+Z` (`Ctrl+Shift+Z`) to redo the insertion.

While editing a cell, Ctrl+Shift+- splits it at the cursor.

[Markdown cells](#editing-markdown-cells) use the chosen heading font while editing and reading.

### Missing or stopped kernels

If the named kernel is missing, choose another installed kernel explicitly. Stemma keeps the old outputs. A C or C++ kernel runs one cell at a time. A compilation error cancels the cells still waiting. If an interrupt stops the kernel, restart it to get a fresh session. Only run all cells again if it is safe to repeat their effects.

### C and C++ editing

With clangd installed, complete a name, hover over it, or go to its definition across cells. Stemma sends clangd a private analysis copy in document order, using the standard of a recognized kernel. The real kernel receives only the cells you run, in execution order. A changed or skipped declaration can therefore look valid in the editor before the kernel knows it. Use **Jupyter → Documentation** for the C or C++ offline reference.
