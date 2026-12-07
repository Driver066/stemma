# Notebooks

`.ipynb` files open as cells, run in a Jupyter kernel, and are saved in the format Jupyter writes.

> [!warning] Needs ipykernel
> The kernel runs, unless you choose another, in the Python chosen under Settings > Run, which needs `ipykernel` (`python3 -m pip install ipykernel`; where Linux refuses that, use a virtual environment or `sudo apt install python3-ipykernel`). Plots need `matplotlib`, and tables `pandas`.

## Running

- Shift+Enter runs the cell and moves to the next; Cmd/Ctrl+Enter runs it and stays; Opt/Alt+Enter runs it and adds a cell below.
- The toolbar has Run all, Interrupt, Restart and Clear outputs, and adds, moves and deletes cells. Restart forgets the kernel's variables.
- A cell that calls `input()` shows a box for the answer below it.
- Output can be text, pictures, tables, HTML and Markdown.

## Completion and errors

Code cells are read by pyright as one file, so a cell completes names that other cells define, along with libraries, and shows documentation, parameters, errors and definitions as a Python file does ([Running code](11-running-code.md)). Lines such as `%matplotlib inline` and `!pip install` are left out.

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
