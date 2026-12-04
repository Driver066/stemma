# Stemma

**English** | [简体中文](README.zh-CN.md)

Stemma is a local-first editor for math, physics, and programming coursework. Its goal is to make everything you have already written, such as formulas, derivations, and functions, quick to find and reuse.

> **Status:** early development. There is nothing to install yet. This README describes what is planned.

## Why

Two things slow down STEM work again and again:

- While writing a problem set, you keep flipping back through earlier pages to find a derivation or a formula.
- While programming, you spend a long time hunting for a function you wrote weeks ago in a long notebook or project.

Stemma treats formulas and functions as things you can search, insert, and reuse, on top of the plain files you already have.

## Planned features

**Writing**

- Markdown as the main format, with math rendered in place as you type and a plain source mode when you want it
- Snippets in the style of Obsidian LaTeX Suite
- Configurable Markdown to LaTeX conversion, with export profiles you edit in a settings screen
- Side-by-side panes that you can split and arrange freely, for example Markdown on the left and the generated LaTeX or the compiled PDF on the right
- Full LaTeX editing and compilation for `.tex` files, with a choice of engine

**Formula library**

- A searchable sidebar of formulas, each with a name, aliases, several forms, and the meaning of every symbol
- Click to insert, then replace any symbol with another expression or with a value
- Tag a formula or a derivation in your own notes to add it to your personal library
- Numeric and dimensional checks

**Programming**

- An index of the functions in a file or a whole project, across Python, Jupyter notebooks, C, and C++
- Usage cards built from docstrings and your own notes
- Run Python and notebooks, compile and run C and C++
- An offline documentation pane

## Principles

- **Local first.** Everything runs on your machine.
- **Plain files.** Your work stays in `.md`, `.tex`, `.ipynb`, `.py`, and `.cpp` files that any other tool can open. The formula library and the function index are layers on top of those files.

## License

[MIT](LICENSE)
