# Chemistry

Chemical formulas and equations are written the way mhchem writes them: inside `\ce{…}` in math. Notes, exported PDFs and exported LaTeX all typeset them.

## Writing formulas and equations

| Write | Shows |
| --- | --- |
| `$\ce{H2O}$` | $\ce{H2O}$: digits become subscripts |
| `$\ce{SO4^2-}$`, `$\ce{Fe^{3+}}$`, `$\ce{OH-}$` | Charges of ions |
| `$\ce{CuSO4*5H2O}$` | The dot of a hydrate |
| `$\ce{2H2 + O2 -> 2H2O}$` | An equation; `+` needs a space on each side |
| `$\ce{N2 + 3H2 <=> 2NH3}$` | An equilibrium |
| `$\ce{CaCO3 ->[\Delta] CaO + CO2 ^}$` | Conditions over the arrow; `^` is a gas, `v` a precipitate |
| `$\ce{A ->[above][below] B}$` | Text over and under the arrow |
| `$\ce{H2O(l)}$`, `$\ce{NaCl(aq)}$` | States |
| `$\pu{25.0 mL}$`, `$\pu{-285.8 kJ/mol}$` | A number with its unit |

Type `cee` in math for `\ce{}` and `pu` for `\pu{}`; in the text of a note, `cee` gives `$\ce{}$`. Inside `\ce{}` and `\pu{}` the math snippets and automatic fractions stay out of the way, so `H2` does not become `H_{2}` and `->` does not become `\to`.

The format bar and the Markdown menu of the menu bar have a Chemistry group: arrows, equilibrium arrows, arrows with conditions, charges, states, precipitates and gases. With the cursor in a `\ce{}` they go in where it is; elsewhere they come in a `\ce{}` of their own.

## Balance check

An equation in `\ce{}` is checked for the number of each atom and the total charge on its two sides. If they differ, the equation gets a yellow wavy underline; rest the mouse on it to see which atoms differ, as "O is 2 on the left and 1 on the right".

- Click Balance to set the smallest whole counts that balance it: `H2 + O2 -> H2O` becomes `2H2 + O2 -> 2H2O`. Ionic redox equations balance too; write electrons as `e-`.
- Click Ignore to write `%%nocheck%%` after the math, so that it is not checked again.
- What it cannot read is left alone: formulas with placeholders such as `R` or `n`, and chains of steps like `A -> B -> C`.
- Organic steps, written with reagents over the arrow and a compound of two or more carbons, are usually not balanced, and are not checked.
- Settings > Formula library > Check chemical equations turns it off.

## Molar mass

Rest the mouse on a formula in `\ce{}` to see its molar mass and each element's share of the mass. Over the rest of an equation, it lists the molar mass of every species and says whether the equation is balanced.

Atomic weights are IUPAC's standard atomic weights. Elements with no stable isotope, such as Tc and Pu, use the mass number of their longest-lived isotope, and a molar mass with one of them is marked ≈.

## Periodic table

The flask icon at the top of the sidebar is Chemistry:

- At its top is the periodic table, colored by kind. Click an element to see its atomic weight, electronegativity, electron configuration, ground term, common oxidation states and place. In a wider sidebar the cells show numbers and weights too.
- Search by symbol (Fe), number (26), name (iron), or its Chinese name or pinyin initials.
- Type a formula, such as `CuSO4*5H2O`, to see its molar mass and composition, and insert $M(\ce{CuSO4*5H2O}) = 249.677\,\mathrm{g/mol}$.
- The buttons put an element's symbol, weight or configuration into the note being edited.
- Open the Full Table opens a large periodic table in a tab.

## Structures

Structure files open in the structure editor, Ketcher: `.ket` (Ketcher's own), `.mol` and `.sdf` (molfiles), `.rxn` (reactions), and `.cdxml` and `.cdx` (ChemDraw). Click one in the file tree. The editor saves to the file as you draw, in the file's own format, so a ChemDraw file stays a ChemDraw file.

- The left toolbar has bonds (single, double, triple, wedges and hashes), chains, charges, reaction arrows and plus signs. Rings are in the bottom toolbar, and elements in the right one; its periodic table button has the rest.
- The arrow button of the left toolbar opens all the arrows: equilibrium, retrosynthesis, and curved ones for mechanisms. Radicals, isotopes and charges are in the properties of an atom: double-click it.
- Undo, redo and zoom are in the top toolbar. Its structure tools hold Layout, Clean Up, Aromatize and Calculate CIP, which marks stereocenters R or S. The cube shows the structure in 3D.

### In a note

Embed a structure file as a picture: `![[aspirin.mol]]`, or `![[aspirin.mol|200]]` for a width of 200 pixels. Rest the mouse on the picture for its buttons: Edit opens the file in the editor beside the note, and 3D shows it in three dimensions. The picture follows changes to the file.

The Chemistry button of the format bar has Draw a Structure…, which makes a new `Structure <date>.ket` where pasted pictures go, embeds it at the cursor and opens it in the editor.

### SMILES

A `smiles` code block draws a structure for each line. A name after the SMILES goes under the picture; lines starting with `#` are left out; `>>` writes a reaction.

````markdown
```smiles
CCO ethanol
C[C@H](N)C(=O)O L-alanine
CC(=O)O.OCC>>CC(=O)OCC.O esterification
```
````

Click the pictures to edit the block. A line that cannot be read says so.

### 3D

The 3D button works out the molecule's shape, with its hydrogens: bond lengths and angles from crystal structures, then a force field (MMFF94). Drag to turn it, scroll to zoom, and choose Ball and stick, Sticks or Space-filling. Esc closes it. Reactions have no 3D.

### From ChemDraw

Copy a drawing in ChemDraw and paste it into a note: it is saved as a `.cdx` file where pasted pictures go, embedded, and drawn. Edit opens it in the structure editor.

PDF export draws embedded structures and SMILES blocks as they are in the note.

## Units

Units in math know what chemistry writes: `g`, `L`, `mL`, `mol`, `mmol`, `M` (mol/L), `atm`, `Torr`, `mmHg`, `bar`, `kJ/mol`, `kcal`, `cm^{-1}`, `Da` and `u`, with the prefixes k, m, u (micro), n and others. So Evaluate Math and the [unit check](08-checking.md#units) work for chemistry problems too. `pH` is not taken for a unit.

## Export

A note that uses `\ce` or `\pu` gets `\usepackage[version=4]{mhchem}` when it is exported to LaTeX.
