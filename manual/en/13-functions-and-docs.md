# Functions and documentation

## The function list

The Functions view of the right sidebar lists functions (Python, Java, Jupyter notebooks, C, C++):

- Choose This file to list only the functions and methods defined in the active file. The list updates when you switch files.
- Choose All files to browse the whole folder. With the search box empty, functions are grouped by file. When you search, each result shows its file name.
- Search by function name, signature, documentation or file path.
- Click a function name to open its usage card. It shows parameters, return values, exceptions and examples separately and typesets `$...$` in the documentation.
- Double-click a function name or click the arrow beside it to go to its definition. In a notebook, this takes you to the corresponding cell.

**Keep a function list beside your report.** Open a code file and click the pin at the top of Functions. Switch to your report. You can still search the file’s functions, read their cards and click an arrow to jump to a definition, even after closing the code tab.

If you’re already writing, click **Find a file to pin** beside the pin. Search by name or path and choose a code file or notebook without leaving the report. Click the pin again to restore the previous scope, or choose **This file** or **All files** to unpin.

The documentation it reads: Python docstrings in the Google, NumPy and reStructuredText styles, and Doxygen or Javadoc style comments (`/** ... */`) in C and C++.

Right-click an undocumented C or C++ function definition and choose **Insert Doxygen Comment**. Fill in the brief description, named parameters and return value. Undo removes the template in one step.

Separate search words with spaces to find functions that match all of them in any order. The list highlights matches in names, signatures, documentation and file paths. For a match deep in a description or example, the list shows the surrounding text.

## Java methods and overloads

Java methods, constructors and nested types are indexed locally, even without a language server. Right-click an undocumented method and choose **Insert Javadoc for Method**. The template lists type parameters, arguments, the return value and declared exceptions. Cards show `@param`, `@return`, `@throws`, inline code and math.

Use `[[Lengths.java#Lengths.twice(double)]]` for the double overload. For a unique method, the shorter `[[Lengths.java#Lengths.twice]]` works too.

For C++ overloads, include the parameter types, for example `[[Stats.cpp#twice(double)]]` or `[[Stats.cpp#math::twice(int)]]`. Omit parameter names and default values. If the name alone is ambiguous, use a signature or a line number.

## Edit a Python docstring

In a Python file or a Jupyter code cell, right-click a function or class definition and choose **Edit Docstring…**. Write a description and fill in any parameters, return value, exceptions and examples you need. Parameter names come from the signature. Empty rows are left out. Switch between Google, NumPy and reStructuredText at the top right. The preview shows both the usage card and the Python source.

**Apply** adds the quotes and indentation, replacing an existing docstring in place. Cmd/Ctrl+Z undoes the whole edit. If the fields cannot preserve the original layout, the editor opens the docstring as text.

With math snippets on, type the dollars yourself in the dialog or in a docstring in code. Inside `$…$` or `$$…$$`, try `xsr` for `x^{2}`, or `//` for a fraction and Tab to reach the denominator. Both `mk` and `dm` stay literal. Use one backslash for LaTeX commands in the dialog. Stemma handles Python escaping when you apply the edit.

## Offline documentation

Python keeps separate offline copies for each major and minor version of the selected interpreter. Compare the interpreter and book versions when importing a ZIP. Removing a copy affects only that interpreter series.

Open Documentation and choose **Build from JDK** under **Java API (Javadoc)**. Stemma uses the selected JDK’s `lib/src.zip` and `javadoc` to build the Java SE reference locally. This takes some time and disk space. If the JDK lacks sources, choose **From a zip file…** and import a Javadoc 11 or newer archive with search indexes. Stemma keeps a separate reference for each JDK major version.

Search for packages, types or overloads such as `java.util`, `ArrayList` or `ArrayList.add(int,E)`. Right-clicking `list.add` in a Java file uses simple variable declarations to narrow the search. If the type is unclear, the panel lists candidates for `add`.

Cmd/Ctrl+Shift+D (View > Documentation) opens the documentation panel:

- The first time, it downloads the Python documentation (for the version of the Python under Settings > Run) and cppreference for C and C++; after that they can be searched and read without a connection. They can also be installed from a zip file you downloaded.
- With a Chinese interface the Chinese versions are downloaded when there are any. When the installed language is not the interface's, a button offers the other.
- Find **C and C++ reference (cppreference)** at the bottom left of the documentation panel. Click **Download** once for both references. **Open C++** and **Open C** appear side by side below the version number.
- Libraries installed in Python, such as `numpy.linspace`, are read from their own docstrings, with nothing to download.

Right-click a name in code and choose Look Up. You can also look up the name at the cursor from the language menu.

- **Python > Documentation > Show Help for Name at Cursor (pydoc)**
- **C > Documentation > Look Up Name at Cursor (cppreference)**. Choose **C > Documentation > C Reference** to browse the full C reference.
- **C++ > Documentation > Look Up Name at Cursor (cppreference)**

## This manual

This manual is Stemma's own guide, opened with Manual at the left of the status bar or Help > Stemma Manual. It comes with the app, with nothing to download.
