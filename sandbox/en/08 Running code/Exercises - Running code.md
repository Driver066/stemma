Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". Install Python, a C/C++ compiler or a JDK as needed for the exercise. See Help > Check Environment… to check what is installed. Formatting needs ruff or black for Python, clang-format for C/C++ and Eclipse JDT LS for Java. The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## Running with one key

> [!exercise] Read two lines in Python %%event run:with-input greet.py%%
> Open [[greet.py]] and click Run on the tab bar or press Cmd+Enter. In the output panel, enter your name and then your age as a whole number. Try pasting the two lines together and pressing Enter once. The exercise completes when the program finishes successfully.

> [!exercise] Follow an error to the source %%event run:location error_demo.py%%
> Run [[error_demo.py]]: the file and line in the error can be clicked, and take you to that line.

> [!exercise] Check without running %%did check in error_demo.py%%
> In error_demo.py press F6 (or Cmd+Shift+Enter) to only check it.

> [!exercise] Run C %%event run:success primes.c%%
> Run [[primes.c]] (linked with the math library).

> [!exercise] Send numbers to a C++ program %%event run:with-input stats.cpp%%
> Run [[stats.cpp]], type `3 1 2 3` and press Enter. If it is still compiling, the input waits for the program to start. The exercise completes on a successful exit. Check that the mean is 2 and the standard deviation is about 0.816497.

> [!exercise] Stop a run %%did stop-run%%
> Run greet.py again, don't answer, and press Shift+F5 to stop it.

> [!exercise] A code block in a note %%did run in Exercises - Running code.md%%
> Click the `print` line. Find **Python** beside **Markdown** and choose **Python > Run Code Block**. Move back to this paragraph. Which menu disappears?

```python
for k in range(1, 4):
    print(k, k ** 2)
```

> [!exercise] See which interpreter is used %%event settings:run%%
> Press Cmd+, for the settings and look at the Pythons and C/C++ compilers listed under Run (no need to change them). Check the result under **Python for C/C++ kernels**. Even if no kernel is found, you can still run source files with a compiler. In a standalone `.py` file, the Python menu also lets you switch interpreters.

> [!exercise] Start a C program %%file hello.c has int main(void)%% %%event run:success hello.c%%
> Click below the comment in [[hello.c]], choose C > Insert Code > Program and press F5. Look for `Hello, world!` in the output.

> [!exercise] Run a Java assignment %%event run:with-input Main.java%%
> With a JDK installed, open [[Main.java]], press F5 and enter 21. The helper in a second file returns 42.

> [!exercise] Follow an exception to the helper %%event run:location Stats.java%%
> Open [[Main.java]]. Run again with a negative number and click the Stats.java line in the exception.

> [!exercise] Compile a helper class %%did check in Stats.java%%
> Open [[Stats.java]] and press F6 to check a class without a main method.

## Assignment samples

> [!exercise] Check an answer written to a file %%event samples:passed sum_files.py%%
> Open [[sum_files.py]], click **Samples** next to Run and run all three samples. Select **Negative number** and **Empty file** to see why one gives the wrong total and the other leaves no file. Edit the program to write the sum of the absolute values in `data.in` to `sum.txt`. It should write `0` for an empty input file. Keep the supplied samples unchanged and run all three again to make sure they pass.

> [!exercise] C++ · Check all three files %%event samples:passed sum_files.cpp%%
> Open [[sum_files.cpp]]. Run all samples. Fix the sum for negative values and write `0` to `sum.txt` when `data.in` is empty. Rerun the failed cases, then run all three unchanged samples.

> [!exercise] Java · Check all three files %%event samples:passed SumFiles.java%%
> Open [[SumFiles.java]]. Run all samples. Fix the sum for negative values and write `0` to `sum.txt` when `data.in` is empty. Rerun the failed cases, then run all three unchanged samples.

## Formatting code

> [!exercise] Format a Java file %%did format-code in Main.java%%
> Install the Java language tools under Settings > Run, then open [[Main.java]]. Remove the spaces around the equals sign and press Opt+Shift+F. On `twice`, press F12 to visit [[Stats.java]].

> [!exercise] Format a Python file %%did format-code in messy_format.py%% %%file messy_format.py re /def kinetic_energy\(m, v\):/%%
> Open [[messy_format.py]] and press Opt+Shift+F (Edit > Format Code): indents, spaces and brackets are tidied.

> [!exercise] Format a C++ file %%did format-code in messy_format.cpp%%
> Open [[messy_format.cpp]] and format it the same way.

> [!exercise] Format one code block %%re /return 3\.14159 \* r \* r/%%
> Put the cursor in the code block below and press Opt+Shift+F: only this block is tidied.

```python
def area(r):return 3.14159*r*r
print(area( 2 ))
```

> [!exercise] Format on save %%setting formatOnSave = true%%
> Turn on Format code when pressing Save under Settings > General > Saving. You may turn it off afterwards: the exercise is remembered.

## Terminals

> [!exercise] Open a terminal %%did toggle-terminal%%
> Press Ctrl+\` (Ctrl on a Mac too) for a terminal; its folder is this sandbox.

> [!exercise] Run in a terminal %%did new-terminal%%
> Press Ctrl+Shift+\` for one more terminal and type `python3 "08 Running code/greet.py"` and Enter (`python` on Windows).
> At the age prompt, paste `嘻嘻`, press Backspace twice, then type `18` and press Enter. Check that the program says you will be 28 in ten years.

### Optional · Which Python did the terminal find?

Run `python3 -c "import sys; print(sys.executable)"` in the terminal (`python` on Windows). Compare the path with the interpreter in **Settings > Run**. If you have two Python environments, note your original setting, choose the other environment and open a new terminal. Run the command in both terminals. Which one changed? Restore your original setting when you finish. The sandbox shares this setting with your own folders.

## Completion

> [!exercise] Complete a name of a module %%file greet.py re /math\.sqrt\(/%%
> Open [[greet.py]], type `import math` and Enter on a new last line, then `math.sq`: pick `sqrt` from the list, then type `(` to see its parameters. Beside the list is the documentation of the item highlighted.

> [!exercise] Find a name by its word starts %%file messy_format.py re /^print\(kinetic_energy\(/m%%
> Open [[messy_format.py]] and type `print(ke` on a new last line: completion finds `kinetic_energy` by the starts of its words. Pick it and finish the line.

> [!exercise] Point at a name %%key go-to-definition in messy_format.py%%
> In messy_format.py point at the call to `kinetic_energy` to see its signature, then press F12 (or hold Cmd and click it) to go to its definition.

> [!exercise] Send a selection to JShell %%event run:jshell Steps.java%%
> Select both statements inside main in [[Steps.java]] and send them to JShell together. Check for 42 yourself. The check mark records sending code, not the answer.

### Optional · Keep variables in a console

In a new C or C++ file, enter the following three lines. Send each line in turn with **Run Line or Selection in Console**. Send only the last line again. What changes? Try **Restart Interactive Console** and check whether the variable is still defined.

```c
#include <stdio.h>
int counter = 0;
printf("%d\n", ++counter);
```

## Checking previous output

> [!exercise] Identify an earlier result %%event run:changed greet.py%%
> Run [[greet.py]], enter a name and an age, and wait for it to exit. Change the greeting. Look for **Code changed · Previous output**, save, then choose **Run again**.
