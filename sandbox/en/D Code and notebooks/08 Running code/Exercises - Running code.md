## Run a Python program and trace an error

You only need Python for these three exercises. Check it under Help > Check Environment…. Cmd/Ctrl-click each sample to keep this note open in another tab.

> [!exercise] Read two lines in Python %%event run:with-input greet.py%%
> Open [[greet.py]] and press F5. In the output panel, type your name and press Enter, then enter your age as a whole number. Check the predicted age. The exercise counts when the program exits successfully.
> > [!tip]- Where do I type?
> > Toggle the output panel with Cmd/Ctrl+J. You can also paste both lines and press Enter once to send them together.

> [!exercise] Follow an error to the source %%event run:location error_demo.py%%
> The second group in [[error_demo.py]] is empty on purpose. Run it with F5 and click the line number for `average` in the error. Which part of the division is zero?

> [!exercise] Check without running %%did check in error_demo.py%%
> Stay in `error_demo.py` and press F6 to check the syntax. Why can the program pass this check and still fail when it runs?
> > [!tip]- Look at the line that failed
> > The division is valid Python. Only when the second group reaches the function does the empty list give a divisor of zero.

## Optional · Compile C and C++

Select the compiler for your language in Settings > Run. Source files work without a notebook kernel.

> [!exercise] Run C %%event run:success primes.c%% %%optional%%
> Open [[primes.c]] and press F5 to compile and run it. Try F6 as well. How does the output differ?

> [!exercise] Send numbers to a C++ program %%event run:with-input stats.cpp%% %%optional%%
> Run [[stats.cpp]], type `3 1 2 3` and press Enter. If it is still compiling, the input waits for the program to start. The exercise completes on a successful exit. Check that the mean is 2 and the standard deviation is about 0.816497.
> > [!tip]- Why can I run the program but not format it?
> > With [[stats.cpp]] open, click C++ in the status bar and choose **Check Environment…** to see which tools are installed. Look for the compiler, clangd for code suggestions and clang-format for formatting. Click Check Again after setup.
> > [!tip]- Check standard output with samples
> > Samples work with Python, Java, C and C++. Click Samples beside Run and enter `3 1 2 3`. Include the prompt in the expected output.
> > ```text
> > How many numbers, then the numbers:
> > mean = 2
> > standard deviation = 0.816497
> > ```
> > Run the selected sample. Duplicate it, enter `1 7` and change the expected mean to `7` and standard deviation to `0`. Click Run all. Try `0` too. How does the program handle an empty sample?

> [!exercise] Start a C program %%file hello.c has int main(void)%% %%event run:success hello.c%% %%optional%%
> Click below the comment in [[hello.c]], choose C > Insert Code > Program and press F5. Look for `Hello, world!` in the output.

> [!exercise] Format a C++ file %%did format-code in messy_format.cpp%% %%optional%%
> With clang-format installed, open [[messy_format.cpp]] and press Opt/Alt+Shift+F. Compare indentation and spacing.
> > [!tip]- Have clangd installed?
> > Find `std::sqrt(var)` in [[stats.cpp]]. Hover over `sqrt` and then `var` to see the signature, type and definition. Open Details to find the initial value.

## Optional · Compare two versions of a C++ function

Explore without a progress check. Open [[Score.cpp]]. Beside Run, create two build profiles. In **Double**, select only [[double.cpp]]. In **Plus**, select only [[plus.cpp]].

Try F5 and Samples with each profile. Which version passes the sample that expects 42? Switch back to Double and check the profile name on the result that printed 22.

## Optional · Inspect samples, edit a table and preview a page

No compiler needed. Open [[Score.cpp.samples.json]] and click `name` on line 7 of the original file. Follow `cases › [0] › name` at the top. Click `cases` to jump back to the array, then fold and expand it beside the line number. Widen the editor, hover over 05 in the navigation on the right and click it to jump to the first sample. If hidden, turn on navigation at the top right. Open [[scores.jsonc]], choose **Format** and check the index of the second `name` and the original comment. Delete a comma, locate the error in Problems and undo.

> [!exercise] Edit a score in a table %%file scores.csv has 002,86%% %%optional%%
> In [[scores.csv]], change B3 from 68 to 86. Switch to **Source** to check. Why is C3 one cell even though it contains a comma? Compare the separators in [[scores.tsv]].

> [!exercise] Preview a new page color %%file report.css has #3565c9%% %%optional%%
> Open [[report.html]] and switch from **Source** to **Preview**. Cmd/Ctrl-click [[report.css]] in the file tree to open a new tab. Change `#187557` to `#3565c9`. Switch back to the page tab and check the color of the card’s left border.

## Optional · Use C or C++ in the interactive console

Explore without a progress check. For the interactive console, install Jupyter Console and the matching C or C++ kernel in the same environment.

In a new C or C++ file, enter the following three lines. Send each line in turn with **Run Line or Selection in Console**. Send only the last line again. What changes? Try **Restart Interactive Console** and check whether the variable is still defined.

```c
#include <stdio.h>
int counter = 0;
printf("%d\n", ++counter);
```

## Optional · Run Java coursework with a JDK

> [!exercise] Run a Java assignment %%event run:with-input Main.java%% %%optional%%
> With a JDK installed, open [[Main.java]], press F5 and enter 21. The helper in a second file returns 42.
> > [!tip]- Rerun just the failed sample
> > In Samples enter `21`. Set the expected output to two lines, `Enter a non-negative integer` and `42`. Change the expected 42 to 41 and run the sample. Where is the difference? Restore 42 and rerun the failed cases.

> [!exercise] Follow an exception to the helper %%event run:location Stats.java%% %%optional%%
> Open [[Main.java]]. Run again with a negative number and click the Stats.java line in the exception.

> [!exercise] Compile a helper class %%did check in Stats.java%% %%optional%%
> Open [[Stats.java]] and press F6 to check a class without a main method.
> > [!tip]- Waiting for the Java language server?
> > Type `Math.sq` inside a method and press Ctrl+Space. Can you find `sqrt`? Local suggestions cover common members while the server starts. Undo your edit before running the assignment.

> [!exercise] Send a selection to JShell %%event run:jshell Steps.java%% %%optional%%
> Open [[Steps.java]], select both statements inside main and choose Java > Run Line or Selection in JShell. The check mark means the code was sent. Does it print 42?

> [!exercise] Format a Java file %%did format-code in Main.java%% %%optional%%
> Install the Java language tools (Eclipse JDT LS) under Settings > Run, then open [[Main.java]]. Remove the spaces around the equals sign and press Opt/Alt+Shift+F. On `twice`, press F12 to visit [[Stats.java]].

## Optional · Control a Python run and check output files

What value does a variable hold at a particular line? Try [[Exercises - Running and LaTeX shortcuts#Optional · Running|debugging with F9]].

> [!exercise] Stop a run %%did stop-run%% %%optional%%
> Run [[greet.py]] again. Press Shift+F5 when it asks your name. Watch the output panel.

> [!exercise] Identify an earlier result %%event run:changed greet.py%% %%optional%%
> Run [[greet.py]], enter a name and an age, and wait for it to exit. Change the greeting. Does **Code changed · Previous output** stay visible after you save? Choose **Run again** and compare the greetings.
> > [!tip]- Only checking Python?
> > In the sandbox, choose **Help > Check Environment…** and find Python. On the welcome page, choose **Environment** at the top right and expand **Run code** under **Check tools**.

> [!exercise] A code block in a note %%did run in Exercises - Running code.md%% %%optional%%
> Click the `print` line below. Find **Python** beside **Markdown** and choose **Python > Run Code Block**. What two numbers appear on the last line? Click back in this paragraph. Which menu disappears?
> > [!tip]- Other ways to run a block
> > With the cursor in the block, press Cmd/Ctrl+Enter or click the Run button at the top right of the block.
>
> > [!tip]- Try another language
> > Open [[Code blocks in notes]] to try other languages. Which class does the second Java block use?

```python
for k in range(1, 4):
    print(k, k ** 2)
```

> [!exercise] See which interpreter is used %%event settings:run%% %%optional%%
> Press Cmd/Ctrl+, for the settings and look at the Python interpreters and C/C++ compilers listed under Run (no need to change them). Check the result under **Python for C/C++ kernels**. Even if no kernel is found, you can still run source files with a compiler. In a standalone `.py` file, the Python menu also lets you switch interpreters.

## Optional · One file assignment in three languages

Write the sum of the absolute values of all integers in `data.in` to `sum.txt`. Write `0` even for an empty input file. Pick one version below, click **Samples** beside Run and run all three cases. Why does **Negative number** give 2 instead of 6? Why does **Empty file** leave no output file?

After editing the program, rerun the failed cases and then run all three original samples. Each language has its own check.

> [!exercise] Check an answer written to a file %%event samples:passed sum_files.py%% %%optional%%
> Open [[sum_files.py]]. Where is a negative number added to the total? Which condition skips writing the file? Fix both and check again.
> > [!tip]- Why is a file missing?
> > Each sample runs in a fresh temporary folder. Check how the sum handles negative numbers and whether empty input reaches the line that writes the file. Running with F5 requires your own `data.in`.

> [!exercise] C++ · Check all three files %%event samples:passed sum_files.cpp%% %%optional%%
> In [[sum_files.cpp]], take the absolute value of each number before adding it. Make sure the program creates the output file even when it reads no numbers.

> [!exercise] Java · Check all three files %%event samples:passed SumFiles.java%% %%optional%%
> In [[SumFiles.java]], try `Math.abs` on each number. Does execution reach `Files.writeString` when the input is empty?

## Optional · Try Python in the terminal

> [!exercise] Open a terminal %%did toggle-terminal%% %%optional%%
> Press Ctrl+\` (Ctrl on a Mac too) for a terminal; its folder is this sandbox.

> [!exercise] Run in a terminal %%did new-terminal%% %%optional%%
> Press Ctrl+Shift+\` for one more terminal and type `python3 "D Code and notebooks/08 Running code/greet.py"` and Enter (`python` on Windows).
> At the age prompt, paste `嘻嘻`, press Backspace twice, then type `18` and press Enter. Check that the program says you will be 28 in ten years.

## Optional · Which Python did the terminal find?

Explore without a progress check. Run `python3 -c "import sys; print(sys.executable)"` in the terminal (`python` on Windows). Compare the path with the interpreter in **Settings > Run**. If you have two Python environments, note your original setting, choose the other environment and open a new terminal. Run the command in both terminals. Which one changed? Restore your original setting when you finish. The sandbox shares this setting with your own folders.

> [!tip]- Same interpreter, same assignment folder?
> Create a `.py` file in each of two subfolders. Write `import os; print(os.getcwd())` in both. Use **Python > Send Selection or Line to Python** in each file and compare the printed folders.
>
> Return to the first script. Choose **Send Selection or Line to Another Python Prompt…** and select the second folder. Send the line once more with the original command. Which run used the second folder?

## Optional · Complete Python names and jump to definitions

> [!exercise] Complete a name of a module %%file greet.py re /math\.sqrt\(/%% %%optional%%
> Open [[greet.py]], type `import math` and Enter on a new last line, then `math.sq`: pick `sqrt` from the list, then type `(` to see its parameters. Beside the list is the documentation of the item highlighted. Finish with `9)` so the file stays runnable.

> [!exercise] Find a name by its word starts %%file messy_format.py re /^print\(kinetic_energy\(/m%% %%optional%%
> Open [[messy_format.py]] and type `print(ke` on a new last line: completion finds `kinetic_energy` by the starts of its words. Pick it and finish the line.

> [!exercise] Point at a name %%key go-to-definition in messy_format.py%% %%optional%%
> In messy_format.py point at the call to `kinetic_energy` to see its signature, then press F12 (or hold Cmd/Ctrl and click it) to go to its definition.
> > [!tip]- Prefer suggestions only when you ask for them?
> > Under **Settings > Editor**, turn off **Suggest completions while typing** and leave **Enable code language services** on. Type `kin` on a new last line and press Ctrl+Space. Delete that line, return to the call and try F12 again. Hover and diagnostics still work too. Restore your settings afterwards as they also apply to your own folders.
>
> > [!tip]- Where is this function used?
> > Place the cursor on `kinetic_energy` and press Shift+F12. Filter for `print`, jump to a call, then press F12 to return to the definition.
>
> > [!tip]- What else changes when you rename a function?
> > Press F2 on `kinetic_energy` in [[messy_format.py]]. Enter `motion_energy` and preview the changes. Can you find both the definition and the call? Close the preview to keep the original name for the next exercise.
>
> > [!tip]- When does F2 change the filename too?
> > Open [[Main.java]] and [[Stats.java]]. In `public class Stats`, press F2 on `Stats` and preview `NumberTools`. Check for `Stats.java → NumberTools.java` and the call to `NumberTools.twice` in Main.java. Close the preview so the other exercises can keep using Stats.java.
> >
> > In [[Box.py]] or [[Box.cpp]], press F2 on the `Box` class and preview `Crate`. Tick the filename option and check how the heading changes. Untick it to keep the filename and close the preview without applying.

## Optional · Format Python code

Either Ruff or Black will do. Click Python in the status bar and choose **Check Environment…** to see which is available.

> [!exercise] Format a Python file %%did format-code in messy_format.py%% %%file messy_format.py re /def kinetic_energy\(m, v\):/%% %%optional%%
> Open [[messy_format.py]] and press Opt/Alt+Shift+F (Edit > Format Code): indents, spaces and brackets are tidied.

> [!exercise] Format one code block %%re /return 3\.14159 \* r \* r/%% %%optional%%
> Put the cursor in the code block below and press Opt/Alt+Shift+F: only this block is tidied.

```python
def area(r):return 3.14159*r*r
print(area( 2 ))
```

> [!exercise] Format on save %%setting formatOnSave = true%% %%optional%%
> Turn on Format code under Settings > General > Only when pressing Save. Automatic saves skip formatting. You may turn it off afterwards: the exercise is remembered.
