# Running code and terminals

## Running with one key

Open a Python, Java, C or C++ file and press the run button in its tab bar, or Cmd/Ctrl+Enter (F5 works too). What the program prints shows in the output panel below.

When you edit the file, **Code changed · Previous output** identifies the last result and its elapsed time. Saving alone leaves the reminder in place. Undo the edit or choose **Run again** to update the comparison. The file named in Output is the one that will run, even after switching tabs.

| Keys | Do |
| --- | --- |
| Cmd/Ctrl+Enter or F5 | Run |
| Cmd/Ctrl+Shift+Enter or F6 | Check syntax for Python, C and C++ or compile Java. C and C++ skip linking. The program does not run |
| Shift+F5 | Stop |
| Cmd/Ctrl+J | Show or hide the output panel |

Click a file name and line number in an error message to jump to the line.

## Giving a program input

- In the output panel, press Enter or click **Send**. Use Shift+Enter to start another line, or paste several lines at once. Blank lines are preserved. Stemma adds a final newline if needed.
- If the program reads until the end of the file (EOF), press Ctrl+D or click **End input**. This sends any remaining text exactly as typed, without adding a newline, then ends the input.
- You can submit input while the compiler works. Stemma delivers it in order when the program starts. Queued input is discarded if compilation fails or you stop or restart the run.

## Check an assignment with samples

Open a Python, Java, C or C++ source file and click **Samples** beside Run, or open the Samples tab in the right sidebar. F5 still runs the program normally when you want to type input as it runs.

1. Add a sample for each test case in the assignment. Give each one a short name. Duplicate a similar sample to save typing.
2. Paste the input into standard input and fill in the expected standard output. The program receives the input exactly as written, followed by end of file (EOF). Stemma adds no final newline.
3. Click **Run selected**, then **Run all**. Select a failed sample to compare the expected and actual results in the bottom panel. Click the line and column number to jump to the first difference. Standard error and compiler messages appear separately from the answer.
4. After editing the code, click **Rerun failed** to check your changes. Run the whole set again before handing in your work to make sure earlier successes still pass. For C and C++, Stemma compiles the current source file once per batch.

For Java, select an entry class if prompted. Each batch compiles once with the course JDK and classpath. Each sample starts its own JVM in a fresh folder. JShell scripts are excluded.

A set can contain up to 50 samples. Before closing the workspace, click **Save samples** to write the set beside the source file. For example, the samples for `main.cpp` go in `main.cpp.samples.json`. Stemma reads the set automatically the next time you open Samples for that file. Send both files to share the exercise.

### File inputs and outputs

Suppose your program reads `3 -2 1` from `data.in` and writes the sum of the absolute values to `sum.txt`. Add an input file named `data.in` containing `3 -2 1` and an expected file named `sum.txt` containing `6`. To try this exercise, open `sum_files.py` in the sandbox under **D Code and notebooks > 08 Running code**. The same exercise is available in `sum_files.cpp` and `SumFiles.java`. Choose any language. Each program has an independent copy of the same three cases.

- If the assignment checks only files, turn off **Check standard output**. Leaving it on with an empty expected answer requires completely empty output. Even a newline would fail.
- Use relative paths such as `out/sum.txt`. Use **Import file** to load an existing file. For expected files choose **Text** or **Binary** to compare the contents, or **Must exist** to check only for the file’s presence. To test changes to an existing file, use the same path for the input and expected file.
- The bottom panel lists created, modified and deleted files. A missing expected file fails the sample. Extra changes are listed for information by default. Turn on **Fail on unexpected file changes** to reject these changes.

Each sample runs in a fresh temporary folder. Files left by a previous run do not carry over. **Run only code you trust.** A temporary working folder does not restrict the program's access to other files on your computer.

### Comparison rules

- Stemma normalizes line endings and allows one trailing newline for a nonempty answer. Other blank lines and spaces matter.
- For numeric answers, set **Absolute tolerance** under **Check settings**. With a tolerance of `0.001`, an actual value of `3.1405` passes when the expected value is `3.14`.
- The time limit applies separately to each sample in the set. It defaults to five seconds and can range from 0.1 to 60 seconds. Stemma reports timeouts, abnormal exits and compilation failures separately.
- Each input or file can be up to 256 KiB. The entire sample set must fit in 2 MiB.

## Java coursework

Install the JDK your course uses, such as 17, 21 or 25. Check it under Help > Check Environment. Enter the JDK home folder in Settings > Run or switch versions from the Java menu. Add absolute paths to course JARs or class directories there, separated by semicolons on Windows or colons on macOS and Linux.

Create `Main.java` and insert a Java program from the Java menu. The public class takes its name from the file. F5 compiles and runs the program. Choose an entry class if several have a main method. Type input in the output panel. F6 only compiles, which also works for helper classes. Shift+F5 stops the program. The Java menu also lets you run in a terminal or edit the command.

Each build uses a fresh temporary directory. Keep assignments in separate folders to reuse `Main.java`. For `package lab;`, put the file under `src/lab/` and other packages under the same `src/`. The program runs from the file’s folder. Click a compiler error or a file and line in a stack trace to go to the source.

For completion, diagnostics, F12, parameter help and formatting, choose **Install Java language tools** in Settings > Run. Stemma verifies Eclipse JDT LS and downloads a separate Temurin 25 runtime if needed. For offline setup, enter the unpacked JDT LS folder and a Java 25 or newer home. The course JDK still determines which APIs your assignment can use. Running and basic editing work without this service.

Open a Java file, type `ArrayLis`, and pick `ArrayList`. Settings > Add imports for suggestions controls whether to add `import java.util.ArrayList;`. Each assignment folder opens separately, so F12 can find its own helper class.

Basic suggestions include common members of Math, String and simple Scanner variables while JDT LS is unavailable. Install the language tools for type-aware suggestions and navigation.

For a quick experiment, use **Java > Run Line or Selection in JShell** on a statement, an expression or a complete method. **Open JShell** returns to the same terminal for that folder, JDK and classpath. Use `/reset` to clear variables and `/exit` to close it. Send complete multi-line definitions together.

The sandbox records a successful run with input separately from following a stack frame. A JShell check mark records sending a selection. Compare the output yourself.

## Code blocks in notes

Click **Run block alone** at the top right of a `` ```python ``, `` ```java ``, `` ```c `` or `` ```cpp `` block, or put the cursor in the block and press Cmd/Ctrl+Enter.

The menu bar keeps **Markdown** and adds the block’s language while you edit the code. Click inside a Python block and try **Python > Toggle Comment**. Right-click the line to change it back. You can also run, check or format just this block. Open a standalone script for file commands such as running the whole file.

A code example inside a [notebook Markdown cell](12-notebooks.md#the-jupyter-menu) stays part of that cell. Use a code cell to run it in the kernel.

Completion can find names from earlier blocks. Python, C and C++ blocks run on their own, so include the imports and definitions each block needs. To share variables across several pieces of Python code, use a [notebook](12-notebooks.md).

After adding or removing lines above the block, click **Run again** in the output panel to run the latest code in the same block. If Stemma cannot identify the original block, go back to the note and use the run or check button on the block you want.

Use `java` after the opening fence. Each block can have its own `public class Main`, or just statements such as `System.out.println(6 * 7);`. Imports stay outside the generated main method. A later block can use a uniquely named helper class from an earlier block in the same package that contains only declarations and no main method. Other programs and earlier statements do not run. Click a stack frame to return to the original line, including inside a callout.

## Choosing Python and the compilers

Under Settings > Run, choose Python, the C and C++ compilers and their flags. The list includes conda and pyenv environments and the folder's own virtual environment (`.venv`). Click Refresh to search again.

Click the language in the status bar to open the current file's menu. Use it to format code, insert common code or look up documentation.

- Choose **Python > Python Interpreter** to switch environments. **Send Selection or Line to Python** then uses a prompt in the selected environment. Stemma keeps the previous terminal open. Switch back to keep working with its variables. Each script folder has a separate prompt, even with the same interpreter. The tab shows the starting folder, and its tooltip shows the interpreter. Choose **Send Selection or Line to Another Python Prompt…** to use an existing session for one selection. Finish any pending input first.
- In a blank `.c` file, choose **C > Insert Code > Program** and press F5 to run it. The menu also has examples for integer input and output, arrays and pointers. **C > C Standard** defaults to C17. You can also choose C99, C11 or C23 if your compiler supports it. Stemma links the math library for C programs.
- Choose the C++ standard separately under **C++ > C++ Standard**. Header files, including `.h`, also use the C++ menu.

## Compiling and linking C and C++

F5 compiles only the current source file by default. If F6 passes but F5 reports an `undefined reference` or an `undefined symbol`, check that you are linking the source file or library that defines the function.

In a C++ entry file, click **Single file > New profile…**. Name the profile and check only the additional implementations you need. **Save and use** selects it for F5, F6 (syntax only), F9 and Samples. Create another profile for the same entry to compare versions. Select **Single file** to reset. Results show the name and become stale when you switch. Profiles stay on this computer, separately for each workspace and entry. Custom terminal commands are independent.

For example, suppose `main.cpp` includes `score.h` and the function is defined in `score.cpp` in the same folder. Open `main.cpp`, choose **C++ > Run with Command…** and add a space and `score.cpp` after `main.cpp` in the compiler command. Keep the rest of the command intact. Confirm to run it in the terminal. **Run with Command…** remembers that command for this file.

On macOS and Linux, choose **Run with Memory Checks (Sanitizers)** to catch errors such as out-of-bounds access if your compiler supports it. On Windows, **Compile and Run a Debug Build** adds `-g -O0`. Memory checks are off by default.

## Formatting code

Opt+Shift+F (Windows and Linux: Alt+Shift+F), Edit > Format Code, or Format File on the right-click menu lays code out in one consistent style:

- Java is formatted by Eclipse JDT LS.
- Python is formatted with ruff, or black if ruff is not installed; C++ and C with clang-format. Without them you are told what to install (such as `pip install ruff` or `brew install clang-format`). Python formatter under Settings > Run > Python can pick only ruff or only black.
- The tools follow the settings of the file's folder: `pyproject.toml`, `ruff.toml`, `.clang-format`.
- In a note, with the cursor in a ` ```python `, ` ```cpp `, ` ```java ` or ` ```c ` block, that block is formatted; in a callout or a list, its `>` marks and indentation stay.
- In a notebook, formatting applies to the active code cell. Stemma skips Python cells with IPython commands such as `%time` or `!pip`.
- Formatting is an edit like any other: Cmd/Ctrl+Z takes it back.
- Turn on Format code under Settings > General > Only when pressing Save. Cmd/Ctrl+S then formats the file. Automatic saves skip this step. Choose Python formatter opens Run > Python.

## Completion and hover

Hover cards typeset math in function documentation. Use `$...$` for inline math and `$$...$$` for display math. For backslashes in Python docstrings use a raw string such as `r"""Kinetic energy $E_k = \frac{1}{2}mv^2$."""`.

- Python is completed by pyright, which comes with the app: `math.sq` offers `sqrt`, `(` shows the parameters, and resting the mouse on a name shows its documentation. Installed libraries such as numpy are completed too.
- C and C++ need clangd (on a Mac it comes with the Xcode command line tools: `xcode-select --install`; on Debian or Ubuntu, `sudo apt install clangd`).
- For standalone files, clangd asks the C or C++ compiler selected in Settings > Run where to find system headers. Changing the compiler refreshes completion. Project build files such as `compile_commands.json` and `compile_flags.txt` take priority, including a database in a directory specified by `CompileFlags.CompilationDatabase` in `.clangd`. Notebooks use their kernel’s language standard.
- Suggestions are found by the starts of the words of a name (`ke` finds `kinetic_energy`, `lsp` finds `linspace`); the one picked last after the same letters comes first. The highlighted one's signature and documentation show beside the list. Enter or Tab takes it, even while a newer list is still being worked out.
- The same servers read the code blocks of a note, the cells of a [notebook](12-notebooks.md) and the scratchpad's code, so library names are completed there too, and a block or cell knows what earlier ones define.
- Taking a suggestion from a module or header not yet imported also writes its `import` or `#include` at the top (in a note, at the top of the code block). Turn this off under Settings > Editor > Add imports for suggestions.
- Without a language server, built-in names, keywords and the file's own names are completed.
- Turn off Suggest completions while typing under Settings > Editor if you do not want them. Use Ctrl+Space for a list on demand. With code language services enabled, F12, hover, diagnostics and parameter help still work. Turn off **Enable code language services** separately to work with local names and keywords.

## Errors, definitions and parameters

In code files and in the code of notes, notebooks and the scratchpad:

- What the language server finds wrong, such as a name that is not defined or a missing bracket, is underlined; rest the mouse on it to read why. The [problems panel](08-checking.md#the-problems-panel) lists it too.
- Point at a function for its signature and documentation, or at a variable for its type. Click the definition location to go there. When **Details** appears, click it for the full declaration or more documentation. Scroll inside the card to read long entries. Click **Collapse** in the same spot to return to the summary. A static value from C/C++ analysis can come from an initializer. The variable may have changed at run time.
- F12, or Cmd+click on a name, goes to its definition: in the same file, another cell, or another file of the folder. Press Cmd+Opt+Left to [go back](05-links.md#following-links-back-and-forward) to where you were.
- Press Shift+F12 on a name to list its declaration and uses reported by the language server. Filter the list, then choose a location with the arrow keys and Enter. Escape closes it. Results depend on the files the server has indexed.
- In a source file, press F2 on an identifier and preview its new name. Check the files and lines returned by the language service before applying and saving the changes. For a top-level Java public type, the preview also shows the new filename, such as `Box.java → Rectangle.java`. This works from a reference too. A package-private type with the same name as its file also renames the file. The new file stays in the same directory. If the name is taken, choose another or close the preview to cancel.
- In Python, C and C++, if a top-level function or type shares the name of the current file, tick the filename option to rename both. The default keeps the filename unless the language service explicitly requests a matching rename. Check any `import`, `#include`, sample files and build settings that refer to the old name separately.
- Typing `(` or `,` in a call shows its parameters, with the one being typed highlighted; Cmd+Shift+Space shows them again.

Move the pointer into the card to select and copy text. Press Esc to close it. The definition link can appear a moment after the signature. In a split view, the card stays in the same pane when there is room.

## Debug at breakpoints

Click the strip to the left of a line number or press Shift+F9 to add a red dot. Mark several executable lines in the current source file. Click a dot again to remove it, or use **Clear Breakpoints in This File** in the language menu.

Press F9 or choose **Debug at Breakpoints or Cursor**. Stemma saves the file and uses its marked lines for this run. With no dots, it stops at the cursor line once. Changes to the marks apply on the next run. Choose lines the program will reach. Debugging runs your program, including its file writes. When the debugger pauses, use **Local variables**, **Call stack**, **Step over**, **Step into** or **Continue** below the output. The numbers beside the debugger name are the requested breakpoints. The debugger prints the actual stop location. Use the input box for debugger commands when paused and program input while running. **Stop** ends the session.

Python uses pdb. Java uses jdb from the selected JDK and sets the breakpoint in the chosen main class. If your program calls Scanner before that line, enter its input in the output panel. The debug controls become available when the program pauses. C and C++ require GDB or LLDB on PATH. Use F5 for ordinary runs and sample checking for automated comparisons. F9 uses the current source file. F5 and Samples ignore the dots.

Stemma remembers marked lines on this device, separately for each workspace and file. Move or rename a file in Stemma to take the dots with it. Clearing them also removes the saved marks. Edits made outside Stemma while a file is closed may move the code, so check the lines after reopening it. A pause at the cursor alone leaves no saved mark.

## Terminals

New terminals look first in the folders of the Python, C and C++ compilers and JDK you selected in Settings > Run. When you switch tools, open a new terminal to use them. Existing terminals keep their environment. The Jupyter console uses the separate C/C++ kernel setting.

Ctrl+\` opens a terminal below, in the open folder; Ctrl+Shift+\` opens another. You can have several, and programs and colors work as in the system's terminal.

## See also

- `.ipynb` notebooks: [Notebooks](12-notebooks.md).
- The function list, usage cards and offline documentation: [Functions and documentation](13-functions-and-docs.md).

### Interactive C and C++

In a C or C++ file, choose **Open Interactive Console** from the language menu. Install Jupyter Console and a matching kernel in the same environment (see [Notebooks](12-notebooks.md)). Pick the kernel if several are available. Use **Run Line or Selection in Console** for a line or a complete multiline definition, including its closing brace. You can also type at the prompt.

**Choose Console Kernel** switches standards. Return to an existing console to keep its variables. Each folder, language, environment and kernel has its own terminal. A notebook has a separate session. **Restart Interactive Console** closes that console and starts with empty state. Finish any partial input at the prompt before sending more code. Use **Run in Terminal** for a full program that reads stdin.
