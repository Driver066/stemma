## Look up a function while writing a note

> [!exercise] Open the functions tab %%event panel:functions%% %%opened geometry.py%%
> Open [[geometry.py]] and press Ctrl+Cmd+7 (Windows and Linux: Ctrl+Shift+7) to open Functions in the right sidebar. Clear the search box, choose This file and find `circle_area` in the list. Click its name to see the formula and parameters on the usage card.

> [!exercise] Pin a file while writing %%event functions:pin%%
> Return to this note. In Functions, choose **Find a file to pin** and select `geometry.py`. Expand `circle_area`. Which exception does a negative radius raise? Click the pin to unpin the file.

> [!exercise] Find a function by its parameter description %%re /\btriangle_area\b/%%
> In Functions, choose All files and search for `geometry.py lengths`. Which function has “lengths” highlighted in its parameter description? Write its name below, then clear the search box.
> > [!tip]- What if you forget the function name?
> > Combine the file name with words from the documentation. Try `geometry.py negative` and look for the highlighted text.

## Optional · Read C++ and Java signatures

> [!exercise] C++ functions %%opened vectors.hpp%% %%optional%%
> Open [[vectors.hpp]] and switch Functions back to This file. Click `dot` to find the parameters and return value from its Doxygen comment. Open [[use_vectors.cpp]] to see the call.
> > [!tip]- Write your own usage card
> > Open [[Describe.cpp]], right-click `distance` and choose **Insert Doxygen Comment**. Give `speed` a unit of metres per second and `seconds` a unit of seconds. Can you find both units on the card in Functions?
>
> > [!tip]- Same name, different parameters
> > Hover over [[Overloads.cpp#twice(int)]] and [[Overloads.cpp#twice(double)]]. Which parameter type does each preview show? Click the links to compare the definitions.

> [!exercise] Find a Java overload %%opened Lengths.java%% %%optional%%
> Open [[Lengths.java]], search for twice in Functions and expand the double overload to see its formula. Return and hover over [[Lengths.java#Lengths.twice(double)]] to check its signature.
> > [!tip]- Why include a type in the link?
> > Compare the parameters of the two `twice` methods. Move the cursor into the link and find the `(double)` that selects the overload.

## Optional · Document a Python function

Open [[geometry.py]]. To preview a change, right-click `circle_area` and choose Edit Docstring…. Switch from Google to NumPy, compare the preview and click Cancel to preserve the original.

> [!exercise] A function with documentation %%file geometry.py re /def rectangle_area\([^)]*\):\s*\n\s+[rR]?"""[^"]*Args:/%% %%optional%%
> At the end of geometry.py, write `def rectangle_area(w, h):` and an indented `return w * h` on the next line. Right-click the name and choose **Edit Docstring…**. Pick Google, describe the function, width, height and return value, then choose Apply. Open its usage card in Functions.
> > [!tip]- Hint
> > ```python
> > def rectangle_area(w, h):
> >     r"""Calculate the area of a rectangle.
> >
> >     Args:
> >         w (float): The width.
> >         h (float): The height.
> >
> >     Returns:
> >         float: The area.
> >     """
> >     return w * h
> > ```

> [!exercise] Math in documentation %%file geometry.py re /def rectangle_area[^"]*"""[^"]*\$[^$"]+\$/%% %%optional%%
> Reopen **Edit Docstring…** and add `$A = w \cdot h$` to the description. For a square, type `$A = wsr$` one character at a time and watch `sr` expand. Type the dollars yourself. Check the preview and choose Apply. In the source, notice the `r` that preserves backslashes and the highlighting of the whole `\cdot` command. Open the function card to see both formulas.
> > [!tip]- Can you jump to another file?
> > Search All files for `kinetic_energy`. Click the arrow beside the entry for [[energy.ipynb]] to jump to its definition. In a wide `geometry.py` pane, hover over the numbers on the right to navigate by function name.

## Optional · Look up offline documentation

> [!exercise] Open the offline documentation %%did docs-open%% %%optional%%
> Press Cmd/Ctrl+Shift+D (View > Documentation). Find **C and C++ reference (cppreference)** at the bottom left. If needed, click **Download**. Click **Open C++** to read the C++ reference, then **Open C** beside it to switch to the C reference.

> [!exercise] Look up a C++ name %%did docs-lookup in use_vectors.cpp%% %%optional%%
> In use_vectors.cpp put the cursor on `cout` in `std::cout` and choose **C++ > Documentation > Look Up Name at Cursor (cppreference)** in the menu bar.

> [!exercise] Look up the name at the cursor %%did docs-lookup in geometry.py%% %%optional%%
> In geometry.py put the cursor on `pi` in `math.pi` and choose **Python > Documentation > Show Help for Name at Cursor (pydoc)** in the menu bar.
> > [!tip]- Do you need a download?
> > Installed Python packages have their own docstrings. To browse the official manual offline, download the matching Python version in Documentation.
> > Compare the interpreter and manual versions in Documentation. Python 3.10 and 3.12 have separate copies. If you have both, note your original setting, switch versions and switch back. Can you find your original manual?

> [!exercise] Look up a Java API %%did docs-lookup in Lengths.java%% %%optional%%
> Build the Java API reference from your JDK or import a Javadoc zip in Documentation. In [[Lengths.java]] put the cursor on `Math.multiplyExact` and look it up from the Java menu. Compare the int and long versions.
> > [!tip]- Build from the JDK or import a zip?
> > A local build takes time and disk space and uses `lib/src.zip` and `javadoc` from the selected JDK. If the sources are missing, import a Javadoc 11 or later zip with search indexes.
