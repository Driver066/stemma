## One key to run

Open a Python, Java, C or C++ file and press the run button on the tab bar, or Cmd/Ctrl+Enter (or F5). The output panel below shows what the program prints.

| Key | What it does |
| --- | --- |
| Cmd/Ctrl+Enter or F5 | Run |
| F6 | Check Python, C or C++ syntax or compile Java without running the program |
| Shift+F5 | Stop |
| Cmd/Ctrl+J | Show or hide the output panel |

> [!example] Try it
> 1. Run `greet.py`. Enter your name and then your age as a whole number in the output panel. Press Enter after each.
> 2. Run `error_demo.py`: the file and line in the error can be clicked, and lead to the line that failed.
> 3. Run `primes.c` (C, linked to the math library) and `stats.cpp` (C++, reading numbers you type).
> 4. Open [[Code blocks in notes]]: each code block has a run button.

Which Python and which C and C++ compilers are used is chosen under Settings > Run, which lists conda and pyenv environments and a virtual environment in the folder too. Click the language in the status bar to change the Python interpreter or choose separate standards for C and C++. After a Python switch, sending a selection uses the chosen environment. The previous session remains in the terminal.

- Click below the comment in [[hello.c]], choose C > Insert Code > Program and press F5.
- Run `greet.py` and paste your name and age on separate lines. You can also use Shift+Enter for a new line, Enter to send and Ctrl+D to end input.
- Run `stats.cpp` and send `3 1 2 3` while it compiles. Run it again and try `0` to see how it handles an empty sample.
- F6 checks C and C++ syntax. If F5 reports a missing definition at link time, choose Run with Command… in the language menu and add the other source files after the current file name.

Open [[Score.cpp]]. Create two build profiles, **Double** with [[double.cpp]] and **Plus** with [[plus.cpp]]. Keep only one implementation in each. Use F5 and Samples for each profile. Expect 42 and a pass, then 22 and a mismatch. Switch back and check the profile name on the result.

## Java coursework

Try [[Main.java]] and [[Stats.java]]. Select your course JDK in Settings > Run. Press F5 in Main.java and enter 21. Switch to Stats.java and press F6 to compile the helper on its own.

## Check standard output with samples

Try [[Main.java]] with input `21`. Include both lines in the expected output, `Enter a non-negative integer` followed by `42`. Change 42 to 41 to inspect the difference, then restore it and rerun failed cases.

Samples work with Python, Java, C and C++ source files. Open [[stats.cpp]] and click **Samples** next to Run. Enter `3 1 2 3` as standard input and copy these three lines as the expected output. Include the prompt printed by the program.

```text
How many numbers, then the numbers:
mean = 2
standard deviation = 0.816497
```

Click **Run selected**. Duplicate the sample, change its input to `1 7`, the expected mean to `7` and the standard deviation to `0`. Click **Run all** to check both samples together.

## Check a file with samples

Open [[sum_files.py]] and click **Samples** next to Run. The program should read the integers in `data.in`, add their absolute values and write the total to `sum.txt`. For an empty input file, it should write `0`.

Compare [[sum_files.cpp]], [[sum_files.py]] and [[SumFiles.java]] on the same inputs. All start with two bugs. The positive case passes, the negative case gives 2 instead of 6, and the empty case leaves no file. Fix your preferred version first.

Three samples are ready to use. Click **Run all**, then select each sample to compare the files in the bottom panel.

| Sample | data.in | Expected sum.txt | First run |
| --- | --- | --- | --- |
| Positive numbers | `1 2 3` | `6` | Passed |
| Negative number | `3 -2 1` | `6` | Wrote `2` |
| Empty file | Empty | `0` | Missing file |

Each sample runs in a fresh temporary folder. The third sample cannot pick up a `sum.txt` from the first two. F5 still runs the program in its source folder, where you would need to supply `data.in` yourself.

> [!hint] Where to start
> Look at how the sum handles negative numbers. Then check whether the program reaches the line that writes the file when there are no numbers. Rerun the failed samples after your edits, then run all three to make sure the first still passes.

## Formatting code

With [[stats.cpp]] open, click C++ in the status bar and choose **Check Environment…**. Compare the compiler, clangd and clang-format. For Python, either Ruff or Black can format a file. Try **Check Again** after setup.

Opt/Alt+Shift+F (Edit > Format Code) lays code out in one style: Python with ruff or black, C and C++ with clang-format, and Java with Eclipse JDT LS. Without them you are told how to install them (`pip install ruff`, `brew install clang-format`).

> [!example] Try it
> 1. Open `messy_format.py` and press Opt/Alt+Shift+F: indentation, spaces and brackets are tidied up. Press Cmd/Ctrl+Z to take it back, then do it again.
> 2. Open `messy_format.cpp` and format it the same way.
> 3. Put the cursor in the code block below and press Opt/Alt+Shift+F: only this block is formatted, and the `>` at the start of its lines stays.
>
> ```python
> def area(r):return 3.14159*r*r
> print(area( 2 ))
> ```
>
> 4. To format each time you press Cmd/Ctrl+S, turn on Format code when pressing Save in Settings > General > Saving.

## Terminals

In [[messy_format.py]], place the cursor on the return statement in `kinetic_energy` and press F9. At the first pause check `m` and `v` in **Local variables**, then inspect the call stack. Continue to compare the next pair and stop the session.

Ctrl+\` opens a terminal below, in the sandbox folder. You can keep several; colors and programs that ask for input work as in a terminal app. Try `python3 "08 Running code/greet.py"` (`python` on Windows).

Each new terminal looks first in the folders of the Python, C and C++ compilers and JDK selected under Settings > Run. Open another terminal after changing a tool. The first terminal keeps its original environment.

### Try two Python folders

Create a script in each of two subfolders. Send the line `import os; print(os.getcwd())` from each script to Python. Compare the directories and switch back to the first script. For a one-time comparison use **Python > Send Selection or Line to Another Python Prompt…** and choose the other folder.

## Completion

Turn off **Suggest completions while typing**. In `messy_format.py` type `kin` and press Ctrl+Space. Keep code language services on and try F12 on a call to `kinetic_energy`. Restore your settings afterwards.

In [[Stats.java]], try typing `Math.sq` inside a method. Look for `sqrt` even while the Java language server is starting. Undo your edit before running the assignment.

Python and C++ files are completed as you type:

- Open `greet.py`, add `import math` at the end, press Enter, then type `math.sq`: `sqrt` is suggested, and typing `(` shows its parameters.
- The highlighted suggestion's signature and documentation show beside the list.
- A name is found by the starts of its words: in `greet.py`, `pri` finds `print`, and for a function `kinetic_energy`, typing `ke` finds it. The suggestion you picked last after the same letters comes first next time.
- In `stats.cpp`, try `std::sqrt(var)`. Point at `sqrt` for its signature, then at `var` for its type and definition location. Open **Details** for the declaration. The `0` here is the initial value. Click **Collapse** in the same spot.
- With numpy installed, `np.lins` suggests `linspace`.

Python uses pyright, which comes with the app; C and C++ need clangd (on a Mac it comes with the Xcode command line tools; on Debian or Ubuntu, `sudo apt install clangd`). For a standalone file such as `stats.cpp`, clangd queries the selected C++ compiler for system headers. Project build files take priority. Without a language server, the editor suggests built-ins, keywords and the names in the file.

Select both statements inside main in [[Steps.java]]. Choose **Run Line or Selection in JShell** in the Java menu. Try a different expression in the same terminal.

## Finding and renaming references

In [[messy_format.py]], place the cursor on `kinetic_energy`. Press Shift+F12, filter for `print` and jump to the call. Use F12 to return to the definition.

Try F2 on `kinetic_energy` in [[messy_format.py]]. Preview `motion_energy` and check both the definition and call. Close the preview to leave the exercise unchanged.

Open [[Main.java]] and [[Stats.java]]. In `public class Stats`, press F2 on `Stats` and preview `NumberTools`. Check for `Stats.java → NumberTools.java` and the call to `NumberTools.twice` in Main.java. Close the preview so the other exercises can keep using Stats.java.

In [[Box.py]] or [[Box.cpp]], press F2 on the `Box` class and preview `Crate`. Tick the filename option and check how the heading changes. Untick it to keep the filename and close the preview without applying.

## Reading previous output

For a Python file, expand **Run code** on the welcome page and check the Python entry. Run [[greet.py]] and then edit the greeting. **Code changed · Previous output** stays visible after saving. Choose **Run again** to try the new greeting.
