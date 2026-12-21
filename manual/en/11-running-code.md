# Running code and terminals

## Running with one key

Open a Python, Java, C or C++ file and press the run button in its tab bar, or Cmd/Ctrl+Enter (F5 works too). What the program prints shows in the output panel below.

| Keys | Do |
| --- | --- |
| Cmd/Ctrl+Enter or F5 | Run |
| Cmd/Ctrl+Shift+Enter or F6 | Only check (compile or check the syntax), without running |
| Shift+F5 | Stop |
| Cmd/Ctrl+J | Show or hide the output panel |

- When a program reads from the keyboard, type in the output panel and press Enter.
- File names and line numbers in error messages can be clicked to go to that line.
- C programs are linked with the math library.
- The Run menu names the two keys as the file in front does: Run File and Check Syntax for Python, Compile and Run and Compile Only for Java, Compile and Run and Check for Errors for C++, Run Code Block in a note.

## Java coursework

Install the JDK your course uses, such as 17, 21 or 25. Check it under Help > Check Environment. Enter the JDK home folder in Settings > Run or switch versions from the Java menu. Add absolute paths to course JARs or class directories there, separated by semicolons on Windows or colons on macOS and Linux.

Create `Main.java` and insert a Java program from the Java menu. The public class takes its name from the file. F5 compiles and runs the program. Choose an entry class if several have a main method. Type input in the output panel. F6 only compiles, which also works for helper classes. Shift+F5 stops the program. The Java menu also lets you run in a terminal or edit the command.

Each build uses a fresh temporary directory. Keep assignments in separate folders to reuse `Main.java`. For `package lab;`, put the file under `src/lab/` and other packages under the same `src/`. The program runs from the file’s folder. Click a compiler error or a file and line in a stack trace to go to the source.

For completion, diagnostics, F12, parameter help and formatting, choose **Install Java language tools** in Settings > Run. Stemma verifies Eclipse JDT LS and downloads a separate Temurin 25 runtime if needed. For offline setup, enter the unpacked JDT LS folder and a Java 25 or newer home. The course JDK still determines which APIs your assignment can use. Running and basic editing work without this service.

Open a Java file, type `ArrayLis`, and pick `ArrayList`. Settings > Add imports for suggestions controls whether to add `import java.util.ArrayList;`. Each assignment folder opens separately, so F12 can find its own helper class.

For a quick experiment, use **Java > Run Line or Selection in JShell** on a statement, an expression or a complete method. **Open JShell** returns to the same terminal for that folder, JDK and classpath. Use `/reset` to clear variables and `/exit` to close it. Send complete multi-line definitions together.

## Code blocks in notes

Use `java` after the opening fence. Each block can have its own `public class Main`, or just statements such as `System.out.println(6 * 7);`. Imports stay outside the generated main method. A later block can use a uniquely named helper class from an earlier block without a main method. Other programs and earlier statements do not run. Click a stack frame to return to the original line, including inside a callout.

` ```python `, ` ```c ` and ` ```cpp ` code blocks in notes have a run button at their top right, and Cmd/Ctrl+Enter runs the block the cursor is in. The output shows in the output panel.

## Choosing Python and the compilers

Settings > Run chooses which Python, which C and which C++ compiler to use, and their flags. conda and pyenv environments and the folder's own virtual environment (`.venv`) are listed; press Refresh if the list is out of date.

While a Python or C++ file is in front, the menu bar has a Python or C++ menu (clicking the language in the status bar opens it too): change the interpreter or the C++ standard, format the code, insert common code, look things up in the documentation.

## Formatting code

Opt+Shift+F (Windows and Linux: Alt+Shift+F), Edit > Format Code, or Format File on the right-click menu lays code out in one consistent style:

- Java is formatted by Eclipse JDT LS.
- Python is formatted with ruff, or black if ruff is not installed; C++ and C with clang-format. Without them you are told what to install (such as `pip install ruff` or `brew install clang-format`). Python formatter under Settings > Run > Python can pick only ruff or only black.
- The tools follow the settings of the file's folder: `pyproject.toml`, `ruff.toml`, `.clang-format`.
- In a note, with the cursor in a ` ```python `, ` ```cpp `, ` ```java ` or ` ```c ` block, that block is formatted; in a callout or a list, its `>` marks and indentation stay.
- Formatting is an edit like any other: Cmd/Ctrl+Z takes it back.
- To format each time you save, turn on Format code when pressing Save in Settings > General > Saving. Only pressing Cmd/Ctrl+S does it, not the saving that follows typing.

## Completion and hover

Hover cards typeset math in function documentation. Use `$...$` for inline math and `$$...$$` for display math. For backslashes in Python docstrings use a raw string such as `r"""Kinetic energy $E_k = \frac{1}{2}mv^2$."""`.

- Python is completed by pyright, which comes with the app: `math.sq` offers `sqrt`, `(` shows the parameters, and resting the mouse on a name shows its documentation. Installed libraries such as numpy are completed too.
- C and C++ need clangd (on a Mac it comes with the Xcode command line tools: `xcode-select --install`; on Debian or Ubuntu, `sudo apt install clangd`).
- Suggestions are found by the starts of the words of a name (`ke` finds `kinetic_energy`, `lsp` finds `linspace`); the one picked last after the same letters comes first. The highlighted one's signature and documentation show beside the list. Enter or Tab takes it, even while a newer list is still being worked out.
- The same servers read the code blocks of a note, the cells of a [notebook](12-notebooks.md) and the scratchpad's code, so library names are completed there too, and a block or cell knows what earlier ones define.
- Taking a suggestion from a module or header not yet imported also writes its `import` or `#include` at the top (in a note, at the top of the code block). Turn this off under Settings > Editor > Add imports for suggestions.
- Without a language server, built-in names, keywords and the file's own names are completed.
- Turn off Suggest completions while typing under Settings > Editor if you do not want them.

## Errors, definitions and parameters

In code files and in the code of notes, notebooks and the scratchpad:

- What the language server finds wrong, such as a name that is not defined or a missing bracket, is underlined; rest the mouse on it to read why. The [problems panel](08-checking.md#the-problems-panel) lists it too.
- Point at a function for its signature and documentation, or at a variable for its type. Click the definition location to go there. When **Details** appears, click it for the full declaration or more documentation. A static value from C/C++ analysis can come from an initializer. The variable may have changed at run time.
- F12, or Cmd+click on a name, goes to its definition: in the same file, another cell, or another file of the folder. Press Cmd+Opt+Left to [go back](05-links.md#following-links-back-and-forward) to where you were.
- Typing `(` or `,` in a call shows its parameters, with the one being typed highlighted; Cmd+Shift+Space shows them again.

Move the pointer into the card to select and copy text. Press Esc to close it. The definition link can appear a moment after the signature. In a split view, the card stays in the same pane when there is room.

## Terminals

Ctrl+\` opens a terminal below, in the open folder; Ctrl+Shift+\` opens another. You can have several, and programs and colors work as in the system's terminal.

## See also

- `.ipynb` notebooks: [Notebooks](12-notebooks.md).
- The function list, usage cards and offline documentation: [Functions and documentation](13-functions-and-docs.md).
