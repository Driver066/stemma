Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## The function index

> [!exercise] Open the functions tab %%event panel:functions%% %%opened geometry.py%%
> Open [[geometry.py]] and press Ctrl+Cmd+7 (Windows and Linux: Ctrl+Shift+7) to open Functions in the right sidebar. Clear the search box, choose This file and find `circle_area` in the list.

> [!exercise] C++ functions %%opened vectors.hpp%%
> Leave This file selected and open [[vectors.hpp]]. The list changes to show the functions in that file. Click `dot` to see the parameters and return value from its Doxygen comment. Then open [[use_vectors.cpp]].

> [!exercise] Pin a file while writing %%event functions:pin%%
> Stay in this note. In Functions, clear the search box and click **Find a file to pin**, search for `geometry.py` and select it. Expand `circle_area` to find out which exception a negative radius raises. Click the pin to unpin the file.

> [!exercise] A function with documentation %%file geometry.py re /def rectangle_area\([^)]*\):\s*\n\s+[rR]?"""[^"]*Args:/%%
> At the end of geometry.py, write a function `rectangle_area(w, h)` for the area of a rectangle, with a Google style docstring under it: a sentence, then `Args:` and `Returns:`. Open it in the functions tab to see its usage card.
> > [!tip]- Hint
> > ```python
> > def rectangle_area(w, h):
> >     r"""The area of a rectangle, $A = w \cdot h$.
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

> [!exercise] Math in documentation %%file geometry.py re /def rectangle_area[^"]*"""[^"]*\$[^$"]+\$/%%
> Put a formula in `$…$` in the first sentence of the docstring of `rectangle_area`. Try `$A = w \cdot h$` and put `r` before the opening `"""` so Python keeps the backslash. The editor highlights all of `\cdot`. Open the function in the Functions tab to see the typeset formula.

> [!exercise] Find a function by its parameter description %%re /\btriangle_area\b/%%
> In Functions, choose All files and search for `geometry.py lengths`. Which function has “lengths” highlighted in its parameter description? Write its name below, then clear the search box.

## Offline documentation

> [!exercise] Open the offline documentation %%did docs-open%%
> Press Cmd+Shift+D (View > Documentation). Find **C and C++ reference (cppreference)** at the bottom left. If needed, click **Download**. Click **Open C++** to read the C++ reference, then **Open C** beside it to switch to the C reference.

> [!exercise] Look up the name at the cursor %%did docs-lookup in geometry.py%%
> In geometry.py put the cursor on `pi` in `math.pi` and choose **Python > Documentation > Show Help for Name at Cursor (pydoc)** in the menu bar.

> [!exercise] Look up a C++ name %%did docs-lookup in use_vectors.cpp%%
> In use_vectors.cpp put the cursor on `cout` in `std::cout` and choose **C++ > Documentation > Look Up Name at Cursor (cppreference)** in the menu bar.
