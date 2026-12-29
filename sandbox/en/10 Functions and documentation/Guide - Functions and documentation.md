## The function index

The Functions page of the right sidebar lists the functions of the file in front or of the whole folder: Python, Java, Jupyter notebooks, C and C++.

Open [[Lengths.java]] and compare both overloads in the list.

Use `[[Lengths.java#Lengths.twice(double)]]` for the double overload. For a unique method, the shorter `[[Lengths.java#Lengths.twice]]` works too.

Compare [[Overloads.cpp#twice(int)]] with [[Overloads.cpp#twice(double)]]. Hover to preview each definition and click to open it.

> [!example] Try it
> 1. Open [[geometry.py]] and select Functions in the right sidebar. Clear the search box and choose This file. The list shows only functions and methods defined in `geometry.py`, including `circle_area` and `triangle_area`.
> 2. Switch to All files and leave the search box empty. Functions are now grouped by file. Find `dot` under `vectors.hpp`.
> 3. Search for `radius`. Each result shows its file name. You can find `circle_area` because `radius` appears in its signature and documentation.
> 4. Click `circle_area` to open its usage card. Look for the parameters, return value, exceptions, example and typeset formula.
> 5. Click the arrow next to the function name to go to its definition. Then search for `kinetic_energy` and click its arrow to jump to the cell in `energy.ipynb` that defines it.

> [!tip] Jump by line number
> Open [[geometry.py]] in a wide editor. Hover over the numbers on the right until you find `triangle_area`. Click it and check the function name above the code. Hide the navigation with the button at the top right. You can restore Code navigation in Settings > Appearance.

> [!tip] Look up functions while writing
> Open [[geometry.py]], clear the function search and click the pin at the top of Functions. Return to this guide. The list still shows the functions in `geometry.py`. Click **Find a file to pin** beside the pin and choose `vectors.hpp` to look up its C++ functions without leaving the guide. Click the pin again to restore the previous scope.

Docstrings in the Google, NumPy and reStructuredText styles are read, and Doxygen comments in C and C++. `geometry.py` uses the Google and NumPy styles, `vectors.hpp` Doxygen.

Open [[Describe.cpp]]. Right-click the function, insert a Doxygen comment and describe the units of both parameters. Read the result in the Functions panel.

> [!tip] See why a function matched
> In All files, search for `area` and look at the highlighted words in the three descriptions from `geometry.py`. Then search for `geometry.py negative`. The list highlights the file name and shows where the parameter description for `circle_area` says “negative”.

Right-click `circle_area` in `geometry.py` and choose **Edit Docstring…**. Switch from Google to NumPy and compare the usage card and source in the preview. Choose Cancel to leave the file as it was.

## Offline documentation

In Documentation, compare the selected Python version with the installed manual. If you switch between Python 3.10 and 3.12, each has its own copy. Switch back to find your original reference.

Open Documentation and choose **Build from JDK** under **Java API (Javadoc)**. Stemma uses the selected JDK’s `lib/src.zip` and `javadoc` to build the Java SE reference locally. This takes some time and disk space. If the JDK lacks sources, choose **From a zip file…** and import a Javadoc 11 or newer archive with search indexes. Stemma keeps a separate reference for each JDK major version.

Cmd/Ctrl+Shift+D (View > Documentation) opens the documentation pane:

- The first time, it downloads the Python documentation for the version of the Python in Settings > Run, and cppreference for C and C++; after that, they are searched and read without a connection.
- With the interface in Chinese, both are downloaded in Chinese when there is a Chinese version, and in English otherwise. A set in another language than the interface's offers to swap itself for the interface's.
- Find **C and C++ reference (cppreference)** at the bottom left of the documentation panel. Click **Download** once for both references. **Open C++** and **Open C** appear side by side below the version number.
- Names from installed Python packages, such as `numpy.linspace`, are looked up from their own docstrings, with nothing to download.

Use the language menu to look up the name at the cursor.

- **Python > Documentation > Show Help for Name at Cursor (pydoc)**
- **C++ > Documentation > Look Up Name at Cursor (cppreference)**
