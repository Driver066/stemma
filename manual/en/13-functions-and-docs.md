# Functions and documentation

## The function list

The Functions view of the right sidebar lists functions (Python, Jupyter notebooks, C, C++):

- Look in This file or in All files.
- The search box searches names, signatures and documentation.
- Click a function to go to its definition; in a notebook, to its cell.
- Open a function for its usage card: parameters, return values, exceptions and examples apart, with `$...$` in the documentation typeset.

The documentation it reads: Python docstrings in the Google, NumPy and reStructuredText styles, and Doxygen or Javadoc style comments (`/** ... */`) in C and C++.

## Edit a Python docstring

In a Python file or a Jupyter code cell, right-click a function or class definition and choose **Edit Docstring…**. Write a description and fill in any parameters, return value, exceptions and examples you need. Parameter names come from the signature. Empty rows are left out. Switch between Google, NumPy and reStructuredText at the top right. The preview shows both the usage card and the Python source.

**Apply** adds the quotes and indentation, replacing an existing docstring in place. Cmd/Ctrl+Z undoes the whole edit. If the fields cannot preserve the original layout, the editor opens the docstring as text.

With math snippets on, type the dollars yourself in the dialog or in a docstring in code. Inside `$…$` or `$$…$$`, try `xsr` for `x^{2}`, or `//` for a fraction and Tab to reach the denominator. Both `mk` and `dm` stay literal. Use one backslash for LaTeX commands in the dialog. Stemma handles Python escaping when you apply the edit.

## Offline documentation

Cmd/Ctrl+Shift+D (View > Documentation) opens the documentation panel:

- The first time, it downloads the Python documentation (for the version of the Python under Settings > Run) and cppreference for C and C++; after that they can be searched and read without a connection. They can also be installed from a zip file you downloaded.
- With a Chinese interface the Chinese versions are downloaded when there are any. When the installed language is not the interface's, a button offers the other.
- cppreference has two ways in, Open C++ and Open C.
- Libraries installed in Python, such as `numpy.linspace`, are read from their own docstrings, with nothing to download.
- Right-click a name in code and choose Look Up, or put the cursor on it and use Documentation in the Python or C++ menu.

## This manual

This manual is Stemma's own guide, opened with Manual at the left of the status bar or Help > Stemma Manual. It comes with the app, with nothing to download.
