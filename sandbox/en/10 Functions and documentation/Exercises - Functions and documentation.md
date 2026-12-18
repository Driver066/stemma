Each exercise says "To do" beside its title; once you have done what it asks, that turns into "✓ Done". The keys are a Mac's; on Windows and Linux use Ctrl for Cmd and Alt for Opt.

## The function index

> [!exercise] Open the functions tab %%event panel:functions%% %%opened geometry.py%%
> Open [[geometry.py]] and press Ctrl+Cmd+7 (Windows and Linux: Ctrl+Shift+7) for the Functions tab of the right sidebar: the functions of this file are listed in order.

> [!exercise] C++ functions %%opened vectors.hpp%%
> Open [[vectors.hpp]]: the tab lists its functions instead, with the Doxygen comments read as parameters and results. Then have a look at [[use_vectors.cpp]].

> [!exercise] Pin a file while writing %%event functions:pin%%
> Stay in this note. In Functions, clear the search box and click **Find a file to pin**, search for `geometry.py` and select it. Expand `circle_area` to find out which exception a negative radius raises. Click the pin to unpin the file.

> [!exercise] A function with documentation %%file geometry.py re /def rectangle_area\([^)]*\):\s*\n\s+"""[^"]*Args:/%%
> At the end of geometry.py, write a function `rectangle_area(w, h)` for the area of a rectangle, with a Google style docstring under it: a sentence, then `Args:` and `Returns:`. Open it in the functions tab to see its usage card.
> > [!tip]- Hint
> > ```python
> > def rectangle_area(w, h):
> >     """The area of a rectangle, $A = w h$.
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
> Put a formula in `$…$` in the first sentence of the docstring of `rectangle_area`. Open it in the functions tab: the formula is typeset.

## Offline documentation

> [!exercise] Open the offline documentation %%did docs-open%%
> Press Cmd+Shift+D (View > Documentation) for the documentation panel. The first time it downloads; after that it works offline.

> [!exercise] Look up the name at the cursor %%did docs-lookup in geometry.py%%
> In geometry.py put the cursor on `pi` in `math.pi` and choose **Python > Show Help for Name at Cursor (pydoc)** in the menu bar.

> [!exercise] Look up a C++ name %%did docs-lookup in use_vectors.cpp%%
> In use_vectors.cpp put the cursor on `cout` in `std::cout` and choose **C++ > Look Up Name at Cursor (cppreference)** in the menu bar.
