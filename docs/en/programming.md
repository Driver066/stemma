# Stemma for programming

[简体中文](../zh-CN/programming.md) · [Back to the README](../../README.md)

Run Python, Java, C and C++ next to your notes and edit Jupyter notebooks cell by cell. Language servers provide completions and diagnostics. You can look up documentation offline and find a function you wrote weeks ago along with its usage card.

- [Run code next to your notes](#run-code-next-to-your-notes)
- [Check assignment samples](#check-assignment-samples)
- [Completion, errors and definitions](#completion-errors-and-definitions)
- [Jupyter notebooks](#jupyter-notebooks)
- [Find the functions you wrote](#find-the-functions-you-wrote)
- [Documentation, offline](#documentation-offline)
- [Tidy code](#tidy-code)
- [Code in notes](#code-in-notes)

What every file gets, whatever the language, is in [Writing and the workspace](writing.md).

## Run code next to your notes

![A Python file run from the editor, with its output in the panel below](../images/en/code.png)

- Press **Cmd/Ctrl+Enter** or F5 to run a Python, Java, C or C++ file. **Cmd/Ctrl+Shift+Enter** or F6 checks syntax or compiles without running. C and C++ build one source file by default. For assignments with several source files, include them in [Run with Command…](../../manual/en/11-running-code.md#compiling-and-linking-c-and-c).
- Paste several lines into the output panel and press Enter to send them together. Input submitted during compilation waits until the program starts. Click a file name and line number in an error to jump to that line.
- The Java menu switches JDKs and inserts a main program. Stemma uses package names to find related sources and links exception stack frames to the right files. Send a line or selection to **JShell** to try a short expression or method in the current assignment folder.
- **Choose Python** under Settings > Run, including conda and pyenv environments and the folder's own `.venv`. After a switch, selected code goes to the new environment and the previous prompt stays open. Choose the C and C++ compilers and flags here too.
- **Terminals** sit in the same panel (Ctrl+\`), as many as you like, in the open folder, with colors and programs working as in the system's terminal.
- Help > Check Environment… shows which compilers, Python packages and language servers this computer has, with the commands to install the rest.

## Check assignment samples

Click **Samples** beside Run in a Python, C or C++ file. Paste each test case from the assignment, click **Run all** and select a failed sample to compare the expected and actual results. After fixing the code, click **Rerun failed**.

If the answer belongs in a file, supply an input file such as `data.in` and check the contents of `sum.txt` or just its existence. Each sample gets a fresh working folder. The bottom panel also lists other files the program created, changed or deleted.

Try `sum_files.py` in the sandbox under **08 Running code**. See [Check an assignment with samples](../../manual/en/11-running-code.md#check-an-assignment-with-samples) to save a set beside the source file and adjust comparison rules.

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

- **C and C++** use installed kernels such as those from xeus-cpp. See Help → Check Environment for the installation command. Send a selection or a line of a source file to a separate interactive terminal. For notebooks, try `BinarySearch.ipynb` and `Memory.ipynb` in the sandbox.
- `.ipynb` files keep their cells and outputs in Jupyter format. Click the kernel name and choose a Python environment, an installed Jupyter kernel, or **Java (JShell)**.
- Java notebooks use your course JDK 17 or later, including its classpath. Run `int width = 6;` in one cell and `width * 7` in the next. Use Jupyter > Documentation to look up a Java name in the selected cell. To run the notebook outside Stemma, select a Java kernel there.
- **Jupyter's keys**: Shift+Enter, Esc then A, B, M, Y, DD, Z, II, 00, and Ctrl+Shift+- to split a cell.
- A **Jupyter menu** with Run All Above, Run Up to This Cell, Run This Cell and Below, Restart Kernel and Run All, split and merge cells, and **Export Script**. Java exports a `.jsh` file you can open in JShell. Python exports a `.py` with `# %%` cell markers for VS Code, PyCharm and Spyder.
- Rich outputs: pictures, tables, HTML, Markdown, and the terminal colors programs print, with progress bars that update in place. **Chinese labels in Matplotlib plots** work without setup.
- A notice beside old output flags edits and out-of-order runs. Choose **Run Up to This Cell** to run from the top in order.
- Markdown cells typeset math and callouts as notes do. Code cells complete names that other cells define.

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

More: the manual's chapters on [running code](../../manual/en/11-running-code.md), [notebooks](../../manual/en/12-notebooks.md) and [functions and documentation](../../manual/en/13-functions-and-docs.md).
