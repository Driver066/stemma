# Stemma for programming

[简体中文](../zh-CN/programming.md) · [Back to the README](../../README.md)

Check the numbers in a report with a Python script, run an assignment against saved samples and find notebook results that need another run. Stemma also runs Java, C and C++ alongside your notes.

- [Run code next to your notes](#run-code-next-to-your-notes)
- [Check assignment samples](#check-assignment-samples)
- [Completion, errors and definitions](#completion-errors-and-definitions)
- [Jupyter notebooks](#jupyter-notebooks)
- [Find the functions you wrote](#find-the-functions-you-wrote)
- [Documentation, offline](#documentation-offline)
- [Tidy code](#tidy-code)
- [Code in notes](#code-in-notes)

For split panes, file history and shared scratchpads, see [Writing and the workspace](writing.md).

## Run code next to your notes

Open the [projectile report](physics.md#same-range-different-times). Save this code as `range.py` and drag the file from the tree to the right edge of the report. Click in the code and press **Cmd/Ctrl+Enter** with Python 3 selected.

```python
from math import radians, sin

def flight(angle, speed=8, g=9.81):
    theta = radians(angle)
    time = 2 * speed * sin(theta) / g
    distance = speed ** 2 * sin(2 * theta) / g
    return distance, time

for angle in (30, 60):
    r, t = flight(angle)
    print(f"{angle}°     {r:.3f} m     {t:.3f} s")
```

![The report and range.py side by side with two lines of Python output](../images/en/code.png)

Check the two lines against the report. Both give **5.650 m**, but the times are **0.815 s** and **1.412 s**. Try 45° next. What happens to the range?

- Press **Cmd/Ctrl+Enter** or F5 to run a Python, Java, C or C++ file. **Cmd/Ctrl+Shift+Enter** or F6 checks syntax or compiles without running. C and C++ build one source file by default. For assignments with several source files, include them in [Run with Command…](../../manual/en/11-running-code.md#compiling-and-linking-c-and-c).
- Paste several lines into the output panel and press Enter to send them together. Input submitted during compilation waits until the program starts. Click a file name and line number in an error to jump to that line.
- The Java menu switches JDKs and inserts a main program. Stemma uses package names to find related sources and links exception stack frames to the right files. Send a line or selection to **JShell** to try a short expression or method in the current assignment folder.
- **Choose Python** under Settings > Run, including conda and pyenv environments and the folder's own `.venv`. After a switch, selected code goes to the new environment and the previous prompt stays open. Choose the C and C++ compilers and flags here too.
- **Terminals** sit in the same panel (Ctrl+\`), as many as you like, in the open folder, with colors and programs working as in the system's terminal.
- Help > Check Environment… shows which compilers, Python packages and language servers this computer has, with the commands to install the rest.

## Check assignment samples

In a Python, Java, C or C++ file, open **Samples** beside Run. Enter standard input and expected standard output for each case. **Run all** checks the set. Click a failed case to jump to the first difference, then **Rerun failed** after a fix. Run all cases once more before submission.

**Save samples** keeps up to 50 cases beside the program, for example `main.cpp.samples.json`. Share that file with the source to reproduce a test. For Java, select an entry class if prompted. Each batch compiles once with the course JDK and classpath. Each sample starts its own JVM in a fresh folder. JShell scripts are excluded.

If the answer belongs in a file, supply an input file such as `data.in` and check the contents of `sum.txt` or just its existence. Each sample gets a fresh working folder. The bottom panel also lists other files the program created, changed or deleted.

Try `sum_files.py` in the sandbox under **D Code and notebooks > 08 Running code**. See [Check an assignment with samples](../../manual/en/11-running-code.md#check-an-assignment-with-samples) to save a set beside the source file and adjust comparison rules.

## Completion, errors and definitions

![NumPy's linspace suggested after np.linsp, with its signature beside the list](../images/en/completion.png)

- Install **Eclipse JDT LS** under Settings > Run for Java completion, imports, diagnostics, F12 and formatting.
- **pyright** (included) reads Python, and **clangd** C and C++: completion, signatures, parameter hints as you type a call, and documentation when you rest the pointer on a name. Installed libraries such as NumPy are completed from their own code.
- Names are found by the starts of their words (`lsp` finds `linspace`, `ke` finds `kinetic_energy`), and the one you picked last comes first.
- Picking a name from a module not yet imported writes its `import` or `#include` at the top.
- What the language server finds wrong is underlined, and listed with everything else in the **Problems** panel. F12, or Cmd/Ctrl+click, goes to a definition in this file, another cell or another file, and Cmd+Opt+← (Ctrl+Alt+←) comes back.
- English spelling in comments and docstrings is checked offline, without marking the names your code uses.

## Jupyter notebooks

![A Jupyter notebook with a Matplotlib plot, in the dark theme](../images/en/notebook.png)

- **Python** uses `ipykernel` and `jupyter_client` in the selected environment. If a package is missing, **Choose Python** lets you select a different interpreter while keeping the saved output.
- **C and C++** can use installed kernels such as xeus-cpp. Set **Python for C/C++ kernels** under Settings > Run, refresh the list and select the standard from the kernel menu. The compiler settings for source files are independent. Try `BinarySearch.ipynb` and `Memory.ipynb` in sandbox folder **D Code and notebooks > 09 Notebooks**.
- `.ipynb` files keep their cells and outputs in Jupyter format. Click the kernel name and choose a Python environment, an installed Jupyter kernel, or **Java (JShell)**.
- Java notebooks use your course JDK 17 or later, including its classpath. Run `int width = 6;` in one cell and `width * 7` in the next. Use Jupyter > Documentation to look up a Java name in the selected cell. To run the notebook outside Stemma, select a Java kernel there.
- **Jupyter's keys**: Shift+Enter, Esc then A, B, M, Y, DD, Z, II, 00, and Ctrl+Shift+- to split a cell.
- A **Jupyter menu** with Run All Above, Run Up to This Cell, Run This Cell and Below, Restart Kernel and Run All, split and merge cells, and **Export Script**. Java exports a `.jsh` file you can open in JShell. Python exports a `.py` with `# %%` cell markers for VS Code, PyCharm and Spyder.
- Rich outputs: pictures, tables, HTML, Markdown, and the terminal colors programs print, with progress bars that update in place. **Chinese labels in Matplotlib plots** work without setup.
- **Timing.** Each cell shows its execution time, excluding time in the queue. The status bar times an entire run, including kernel startup and the gaps between cells. Hover for details.
- Markdown cells typeset math and callouts as notes do. Code cells complete names that other cells define.
- **Focus mode** can follow a cell. Typewriter scrolling keeps the line you edit near the middle of the pane.

### Can I trust the output?

In a Python notebook, run `v = 3` in one cell and `print(v * 2)` in the next. Change the first cell to `v = 5` and rerun just that cell. The second still displays **6**. Its notice flags a potentially stale result. Choose **Run Up to This Cell** to see **10**.

Stemma uses edits and execution order to spot old results. After reopening a file it only has the saved execution counts. Before handing it in, choose **Restart Kernel and Run All** to [check the output](../../manual/en/12-notebooks.md#checking-output) from a clean session.

![A notebook beside its outline in the left sidebar, which lists its headings and each code cell with its first line and run count](../images/en/notebook-outline.png)

- The **outline** lists the notebook's headings and code cells, each by its first line and run count, and the status bar shows the mode, *Cell 3 of 12*, and the kernel's state; click either to jump to a cell or change kernel.

## Find the functions you wrote

![The Functions sidebar showing a usage card for projectile_range, with its parameters, return value, formula and example](../images/en/functions.png)

- The **Functions** view lists every function in your folder, across Python files, Java methods and constructors, notebooks, C and C++, and finds them by name, signature or words in their documentation.
- Docstrings in the Google, NumPy or reStructuredText style, Doxygen comments in C and C++ and Javadoc in Java, become **usage cards**: parameters, return values, exceptions and examples apart, with `$…$` math typeset.
- Click a function to go to its definition, or to its cell in a notebook. Link to it from a note with `[[projectile.py#projectile_range]]`, and hold Cmd (Ctrl) over the link to preview its code.

## Documentation, offline

- Build the Java API reference from your course JDK or import a Javadoc zip. Search packages, classes, methods and overloads offline.

- **View > Documentation** (Cmd/Ctrl+Shift+D) downloads the Python documentation for your Python's version and cppreference once, then searches and reads them without a connection. With a Chinese interface, the Chinese versions are downloaded where there are any.
- Libraries installed in Python, as `numpy.linspace`, are read from their own docstrings, with nothing to download.
- Right-click a name in code and choose **Look Up** to open its page.

## Tidy code

- **Format Code** (⇧⌥F, or Shift+Alt+F) lays out Python with ruff or black and C and C++ with clang-format, following your `pyproject.toml`, `ruff.toml` or `.clang-format`. It can run each time you press Save.
- **Focus mode** dims everything but the function or class you are in.
- **Replace in files** with regular expressions, a preview of every change and one Undo for all of it.
- Click the language in the status bar to insert common code. C and C++ have separate templates and standard settings. Try **C > Insert Code > Program** in a blank `.c` file.

## Code in notes

- Press Cmd/Ctrl+Enter in a `` ```python ``, `` ```java ``, `` ```c `` or `` ```cpp `` block, or click **Run block alone**. Completion can find names in earlier blocks. Include the imports and definitions you need in each block. Java can also use uniquely named helper classes from earlier blocks without running earlier statements.
- The scratchpad has a **code draft**: Python, Java, C or C++ cells in a kernel, or a short Python, Java, C or C++ program, kept until you clear it.

See the manual for [running code](../../manual/en/11-running-code.md), [notebooks](../../manual/en/12-notebooks.md) and [functions and documentation](../../manual/en/13-functions-and-docs.md).
