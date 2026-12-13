# Notebooks

`.ipynb` files open as cells, run in a Jupyter kernel, and are saved in the format Jupyter writes.

> [!warning] Needs ipykernel
> The kernel runs, unless you choose another, in the Python chosen under Settings > Run, which needs `ipykernel` (`python3 -m pip install ipykernel`; where Linux refuses that, use a virtual environment or `sudo apt install python3-ipykernel`). Plots need `matplotlib`, and tables `pandas`.

## Running

- Shift+Enter runs the cell and moves to the next; Cmd/Ctrl+Enter runs it and stays; Opt/Alt+Enter runs it and adds a cell below.
- The toolbar has Run all, Interrupt, Restart and Clear outputs, and adds, moves and deletes cells. Restart forgets the kernel's variables.
- A cell that calls `input()` shows a box for the answer below it.
- Output can be text, pictures, tables, HTML and Markdown.
- Text keeps the terminal colors a program prints, as IPython's errors, pytest, rich or colorama write them, in shades that suit the light or dark theme. A carriage return goes back to the start of the line, so progress bars update in place.

## Chinese in plots

Matplotlib's own font has no Chinese, Japanese or Korean characters and draws boxes for them. A Python kernel here adds a font of the system for those characters once Matplotlib loads (PingFang or Hiragino Sans GB on macOS, Microsoft YaHei or SimHei on Windows, Noto Sans CJK or WenQuanYi on Linux), and the rest of the text keeps its usual font. Nothing changes if you already chose such a font in `matplotlibrc` or `rcParams`; setting `font.family` yourself after the import replaces the added font, so list one there too, for example `plt.rcParams["font.family"] = ["serif", "Songti SC"]`.

## Completion and errors

Code cells are read by pyright as one file, so a cell completes names that other cells define, along with libraries, and shows documentation, parameters, errors and definitions as a Python file does ([Running code](11-running-code.md)). Lines such as `%matplotlib inline` and `!pip install` are left out.

## Outline

The Outline view of the left sidebar lists the notebook's headings and code cells; click one to go to its cell, see [Outline](16-organizing.md#notebooks-and-pdfs).

## Kernels

Click the kernel's name in the toolbar to give this notebook another installed kernel (written into the notebook), or another Python (remembered only on this computer).

## Keys

As in Jupyter: Esc goes to command mode, Enter back to editing.

| In command mode | Does |
| --- | --- |
| `A` / `B` | Add a cell above / below |
| `M` / `Y` | Make it Markdown / code |
| `DD` | Delete the cell |
| `II` | Interrupt the kernel |
| `00` | Restart the kernel |
| Up and down arrows | To the cell above / below |

Markdown cells typeset math and callouts as notes do.
