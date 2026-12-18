# Functions and documentation

## The function list

The Functions view of the right sidebar lists functions (Python, Jupyter notebooks, C, C++):

- Look in This file or in All files.
- The search box searches names, signatures and documentation.
- Click a function to go to its definition; in a notebook, to its cell.
- Open a function for its usage card: parameters, return values, exceptions and examples apart, with `$...$` in the documentation typeset.

The documentation it reads: Python docstrings in the Google, NumPy and reStructuredText styles, and Doxygen or Javadoc style comments (`/** ... */`) in C and C++.

Separate search words with spaces to find functions that match all of them in any order. The list highlights matches in names, signatures, documentation and file paths. For a match deep in a description or example, the list shows the surrounding text.

## Offline documentation

Cmd/Ctrl+Shift+D (View > Documentation) opens the documentation panel:

- The first time, it downloads the Python documentation (for the version of the Python under Settings > Run) and cppreference for C and C++; after that they can be searched and read without a connection. They can also be installed from a zip file you downloaded.
- With a Chinese interface the Chinese versions are downloaded when there are any. When the installed language is not the interface's, a button offers the other.
- cppreference has two ways in, Open C++ and Open C.
- Libraries installed in Python, such as `numpy.linspace`, are read from their own docstrings, with nothing to download.
- Right-click a name in code and choose Look Up, or put the cursor on it and use Documentation in the Python or C++ menu.

## This manual

This manual is Stemma's own guide, opened with Manual at the left of the status bar or Help > Stemma Manual. It comes with the app, with nothing to download.
