## The function index

The Functions page of the right sidebar lists the functions of the file in front or of the whole folder: Python, Jupyter notebooks, C and C++.

> [!example] Try it
> 1. Open `geometry.py` and open Functions in the right sidebar: its functions are listed.
> 2. Set Where to look to All files and search for `area`: names, signatures and documentation are all searched.
> 3. Click a function to go to its definition; in a notebook, to its cell (try the notebook in folder 09).
> 4. Open a function to see its usage card: parameters, return values, exceptions and examples apart, with `$...$` in the documentation typeset.

> [!tip] Look up functions while writing
> Open [[geometry.py]], clear the function search and click the pin at the top of Functions. Return to this guide. The list still shows the functions in `geometry.py`. Click **Find a file to pin** beside the pin and choose `vectors.hpp` to look up its C++ functions without leaving the guide. Click the pin again to restore the previous scope.

Docstrings in the Google, NumPy and reStructuredText styles are read, and Doxygen comments in C and C++. `geometry.py` uses the Google and NumPy styles, `vectors.hpp` Doxygen.

## Offline documentation

Cmd/Ctrl+Shift+D (View > Documentation) opens the documentation pane:

- The first time, it downloads the Python documentation for the version of the Python in Settings > Run, and cppreference for C and C++; after that, they are searched and read without a connection.
- With the interface in Chinese, both are downloaded in Chinese when there is a Chinese version, and in English otherwise. A set in another language than the interface's offers to swap itself for the interface's.
- cppreference opens at either of its two references: Open C++ and Open C.
- Names from installed Python packages, such as `numpy.linspace`, are looked up from their own docstrings, with nothing to download.
- With the cursor on a name in code, Documentation in the Python or C++ menu of the menu bar looks it up.
