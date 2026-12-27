# Chemistry

To control a burette, watch an indicator change color and record pH in your notes, see [acid–base titration](26-labs.md#acidbase-titration).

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

- When Stemma finds a balance, the card previews the equation with the new coefficients in green. Click Balance to set the smallest whole counts that balance it: `H2 + O2 -> H2O` becomes `2H2 + O2 -> 2H2O`. Ionic redox equations balance too; write electrons as `e-`.
- Click Ignore to skip this equation. To check it again, click the gray mark in Live Preview and choose Resume checking.
- What it cannot read is left alone: formulas with placeholders such as `R` or `n`, and chains of steps like `A -> B -> C`.
- Organic steps, written with reagents over the arrow and a compound of two or more carbons, are usually not balanced, and are not checked.
- Settings > Checking > Check chemical equations turns it off.

## Molar mass

Rest the mouse on a formula in `\ce{}` to see its molar mass and each element's share of the mass. Over the rest of an equation, it lists the molar mass of every species and says whether the equation is balanced. On a balance check card, click **Molar masses** to expand or collapse the list. If the list doesn't fit, scroll inside the card.

The table uses IUPAC standard atomic weights, which have no units. For elements without a standard atomic weight, brackets show an isotope's mass number, such as `[98]` for technetium. Molar masses estimated from these numbers are marked ≈ and given in g/mol.

## Periodic table

Click the flask in the right sidebar to open Chemistry. Pick a common element or search for `Fe`, `26`, `iron` or `铁`. Try a pinyin initial such as `t`, use the arrow keys to pick a suggestion and press Enter. Capitalization matters. `Co` is cobalt and `CO` is carbon monoxide.

Click **Open the Full Table** to keep your search and selection in a larger tab.

- **Find an element.** Hover to preview its electron shells, period and group without changing what you insert. Click to see its configuration, ground term and common oxidation states.
- **Explore trends.** Click a category in the legend to highlight it. Click again to clear it. Select **Electronegativity** for values on the Pauling scale. A dash means no data.
- **Compare elements.** Click **Pin to Compare**, then type the symbol, name or atomic number of any other element, or click it in the table. For example, pin iron and type `Cu` to compare iron and copper. Click **Pin Cu instead** to swap columns. The insertion buttons use the element on the right.
- **Explore a formula.** Type `CuSO4*5H2O` to highlight copper, sulfur, oxygen and hydrogen. Click oxygen to see its properties alongside the atom counts, mass fractions and molar mass of the hydrate.
- **Use the keyboard.** Press `Ctrl+Shift+6` (`Ctrl+Cmd+6` on Mac) or choose **View > Chemistry** to focus search and select the current query. You can type `5/8` in a note as usual. In the full table, press Tab to enter the grid, use the arrow keys to move and press Tab again for the insertion buttons. Esc dismisses suggestions, clears the search or filter, then ends a comparison.

Place the cursor in a note, then click **Symbol**, **Molar mass** or **Configuration**. For a compound you can insert the formula or the full result, such as $M(\ce{CuSO4*5H2O}) = 249.677\,\mathrm{g/mol}$. The full table shows the destination file. Click its name to return to the note. When no editor is available, the buttons copy LaTeX.

## Structures

Structure files open in the structure editor, Ketcher: `.ket` (Ketcher's own), `.mol` and `.sdf` (molfiles), `.rxn` (reactions), and `.cdxml` and `.cdx` (ChemDraw). Click one in the file tree. The editor saves to the file as you draw, in the file's own format, so a ChemDraw file stays a ChemDraw file.

- The left toolbar has bonds (single, double, triple, wedges and hashes), chains, charges, reaction arrows and plus signs. Rings are in the bottom toolbar, and elements in the right one; its periodic table button has the rest.
- The arrow button of the left toolbar opens all the arrows: equilibrium, retrosynthesis and free curved ones. For mechanism arrows that stay on their atoms, see below. Radicals, isotopes and charges are in the properties of an atom: double-click it.
- Undo, redo and zoom are in the top toolbar. Its structure tools hold Layout, Clean Up, Aromatize and Calculate CIP, which marks stereocenters R or S. The cube shows the structure in 3D.

### Dark and light

While the app is dark, the structure editor is dark too: its white turns near black, bonds and carbon turn light, and each element keeps its colour, made light enough to read on the dark canvas (light elements such as chlorine, sulfur and fluorine do not go dark). The half-filled circle next to the cube in the top toolbar switches this one editor between light and dark, in the scratchpad's structure page as well; a change of the theme or of the setting puts every editor back as the setting says. To keep a white canvas in the dark theme, turn on "Light structure editor in the dark look" under Settings > Appearance. Structures drawn in notes and exported PDFs are not affected.

### Lone pairs, charges and curved arrows

The strip below the canvas holds the electron and arrow tools. Choose a tool to see a short hint on the left. Hover over its button for full instructions. In a narrow editor, its buttons wrap to leave the element picker clear. In a structure draft, click the diagonal arrows at the top right to draw across the editor.

- **Lone pairs** shows the lone pairs of every atom, counted from its valence electrons, its charge, its bonds and its hydrogens: two on the oxygen of an alcohol, three on a halide, none on most carbons. The button beside it draws each pair as two dots or as a bar.
- The lone pair tool adds a pair to the atom clicked, or takes away the pair clicked; the single electron tool adds one electron, for a radical or a Lewis symbol. Then the atom keeps the pairs as placed, and is no longer counted.
- ⊕ and ⊖ add a circled charge, and δ+ and δ− a partial charge, to the atom clicked; click again to take it away. A circled charge counts as the atom's charge when none is set on the atom itself.
- The s, p and sp³ tools draw an orbital on the atom clicked, for a picture of bonding: an s as a shaded sphere, a p as two lobes, an sp³ as one big lobe with its small back lobe. A p goes up first, and across if one is already up; an atom can have several p and sp³ orbitals. With no tool picked, drag the end of a lobe to turn it or make it longer, or the edge of an s to make it bigger.
- The curved arrow draws an arrow for a mechanism: drag from a lone pair, a bond or an atom to an atom or a bond. The fishhook arrow is the same for one electron. Each end stays on what it was dragged from and to, so the arrows follow the atoms when they move.
- With no tool picked, drag a pair, an electron or a charge to move it around its atom. Click an arrow to pick it and drag the dot in its middle to bend it. Delete takes away what is picked, the eraser what is clicked, and ⌘Z or Ctrl+Z takes back a change.

They are saved in `.ket` and `.cdxml` files, and drawn in the note's picture and its PDF. A `.mol`, `.rxn`, `.sdf` or `.cdx` file cannot keep them: the strip says so, with a button that saves a copy as `.ket` (or `.cdxml` for a `.cdx`).

A `.cdxml` file works both ways with ChemDraw. Lone pairs, electrons and charges drawn in ChemDraw, its curved arrows, its δ+ and δ− and its s, p and hybrid orbitals show up when the file opens here, ready to move or erase; Ketcher alone would leave them out. Saved here, they are written as ChemDraw's own symbols, arcs and captions, so ChemDraw shows them too; ChemDraw draws arcs of a quarter, a third, a half or three quarters of a turn only, so an arrow's bow may change a little there. Changed in ChemDraw and opened here again, the file shows what ChemDraw has.

A `.cdx` file cannot keep them. When one with ChemDraw's lone pairs or charges opens, the strip says so and nothing is saved until you choose: **Save a copy as .cdxml and edit that**, leaving the ChemDraw file as it was, or **Edit this file anyway**.

### ChemDraw's hotkeys

The structure editor takes ChemDraw's hotkeys: rest the pointer on an atom or a bond and press a key. After a key, the next one goes to the atom just drawn (ChemDraw's hotspot, shown highlighted) until the mouse moves, so keys can follow one another: over an atom, `1 1 1` draws a chain of three. The arrow keys move the hotspot along a bond. ⌘Z or Ctrl+Z takes back each key. Over nothing, keys are Ketcher's own.

Over an atom, a letter writes a label in its place:

| Key | Label | Key | Label | Key | Label |
| --- | --- | --- | --- | --- | --- |
| `o` or `q` | OH | `O` | OMe | `n` or `w` | NH₂ |
| `N` | NO₂ | `s` | SH | `S` | SiH₃ |
| `p` | PH₂ | `P` | Ph | `f` | F |
| `F` | CF₃ | `l` or `C` | Cl | `L` | Li |
| `b` | Br | `B` | BH₂ | `h` | H |
| `H` | Cbz | `y` | Boc | `Q` | Fmoc |
| `m` | Me | `M` | MgBr | `c` | CH₃ |
| `i` | I | `d` | D | `A` | Ac |
| `e` | Et | `E` | CO₂Me | `+` / `-` | charge up / down |

OMe, NO₂, Ph, CF₃, Cbz, Boc, Fmoc, Me, MgBr, Ac, Et and CO₂Me are drawn as abbreviations, which Ketcher can expand from the menu of a right-click.

A number or another letter over an atom grows from it, the atom staying as it is. From the end of a chain, what grows zigzags on from it; from inside one, it is added to the atom:

| Key | Grows | Key | Grows |
| --- | --- | --- | --- |
| `1` or `0` | a bond | `2` | C=O (and the chain on) |
| `3` or `a` | a phenyl | `4` / `5` | a wedged / hashed methyl (and the chain on) |
| `6` / `7` | a cyclohexyl / cyclopentyl | `v` / `u` | a cyclopropyl / cyclobutyl |
| `8` | a double bond | `9` | a methyl (and the chain on) |
| `z` | a triple bond | `Z` | an azide, N₃ |
| `k` | a sulfonyl, SO₂ | | |

The rings take the atom as one of their corners: a phenyl or a cycloalkyl on an end, a spiro ring inside a chain.

Over a bond:

| Key | Does | Key | Does |
| --- | --- | --- | --- |
| `1` / `2` / `3` | single / double / triple | `D` | aromatic |
| `w` | wedge (again: turned round) | `h`, `W` or `H` | hash |
| `y` | wavy | `a` | fuses a benzene |
| `z` | fuses a cyclopentadiene | `v`, `4`–`8` | fuses a ring of 3, 4 to 8 |

A fused ring goes on the side of the bond with fewer atoms, or else on the side the pointer is.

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

If the 3D calculation fails, the viewer tries to draw a flat diagram and labels it at the bottom. You can rotate it to inspect which atoms are connected. The diagram cannot tell you the actual bond angles or shape.

### From ChemDraw

Copy a drawing in ChemDraw and paste it into a note: it is saved as a `.cdx` file where pasted pictures go, embedded, and drawn. Edit opens it in the structure editor.

PDF export draws embedded structures and SMILES blocks as they are in the note.

## Significant figures

Markdown > Math > Significant Figures in This Note (also on a right-click on math) turns on counting significant figures for the note (it writes `sigfigs: true` in its front matter, so it stays on). Sig figs then shows in the status bar; click it to turn it off. It is off unless turned on, since physics and math courses do not count them.

With it on, Work Out Result rounds each result as chemistry courses do:

- A number with a decimal point, or with a unit after it, is measured: `2.50` has three figures, `0.0040` two, `25\,\mathrm{mL}` two. A whole number without a unit, such as the 2 of `2\pi r`, is exact, and so are constants.
- Products, quotients, powers and roots keep the fewest figures of what goes in; sums and differences keep the last decimal place they all have.
- A logarithm keeps as many decimal places as its argument has figures, so `-\log(1.8 \times 10^{-5})` gives `4.74`; `10^{-4.74}` gives two figures back.
- Zeros that only hold the place are not written as figures: 3000 to two figures is `3.0 \times 10^{3}`.

### Uncertainty

A value written with `\pm`, as `$m = 2.50 \pm 0.02\,\mathrm{g}$`, carries its uncertainty: results worked out from it get theirs by propagating the uncertainties (first order, added in quadrature), and are written as `(100.0 \pm 0.8)\,\mathrm{g/L}`, the uncertainty to one figure, or two when it starts with 1.

### Result units

A result is given in the units the note wrote its values in, where they fit: grams and liters stay grams and liters, rather than kilograms and cubic meters. Named units such as J and N keep their names.

## Formula packs

The formula library has four packs for chemistry: General Chemistry 1 (stoichiometry, gases, thermochemistry, atoms and bonding), General Chemistry 2 (solutions, kinetics, equilibrium, acids and bases, thermodynamics, electrochemistry, nuclear), Analytical Chemistry (statistics, calibration, titrations, activity, spectroscopy, chromatography) and Physical Chemistry (thermodynamics, kinetics, statistical mechanics, quantum chemistry).

## ICE tables

An `ice` code block sets up an equilibrium and solves it. Write the reaction, the starting amounts on a line beginning `I:`, and the constant:

````markdown
```ice
HA(aq) <=> H+(aq) + A-(aq)
I: 0.10, 0, 0
Ka = 1.8e-5
```
````

It shows the I, C and E rows, the constant written out in x, x itself, and the pH and pOH when H⁺, H₃O⁺ or OH⁻ is in the table. The equation is solved exactly, not by taking x as small; a line under the table says whether the 5 % rule would have held. Solids, liquids and water, marked `(s)` or `(l)`, are left out of the constant and need no starting amount. The constant can be K, Kc, Kp, Ka, Kb, Ksp or Kw, written `1.8e-5` or `1.8 \times 10^{-5}`. Results keep the fewest significant figures of what was given.

## Reagent tables

A `reagents` code block is the reagent table of a lab notebook: write a reagent on each line, its cells split by `|`, and the rest is worked out.

````markdown
```reagents
benzoic acid | C7H6O2 | 1.22 g | 1 equiv
methanol | CH3OH | 3 equiv | d 0.792
sulfuric acid | H2SO4 | 0.10 mL | d 1.84 | cat.
product: methyl benzoate | C8H8O2 | 1.05 g
```
````

- The first cell is the name; `product:` in front marks what is made.
- The other cells can come in any order: a formula (its molar mass is worked out) or a molar mass (`122.12 g/mol`, `MW 122.12`); a mass (`g`, `mg`); an amount (`mmol`, `mol`); a volume (`mL`, `µL`); equivalents (`1.5 equiv`, `1.5 eq`); a density (`d 0.792`, `0.792 g/mL`); a concentration (`2.0 M`); a purity (`98%`). Anything else, such as `cat.` or `solvent`, is kept as a note.
- The first reagent whose amount can be worked out sets the scale. The others get their mmol, mass and volume from their equivalents, or their equivalents from what was weighed out. Values worked out are shown in color.
- The product's theoretical yield is one equivalent (or as many as written), and when its mass is given, the yield in percent.

## Calibration curves

A `calibration` code block fits a straight line to standards by least squares and reads unknowns off it:

````markdown
```calibration
x: concentration (mg/L)
y: absorbance
0, 0.002
1.0, 0.101
2.0, 0.198
4.0, 0.405
unknown: 0.150, 0.153, 0.149
```
````

It shows the line with the uncertainties of its slope and intercept, R², the standard deviation about the line, a plot of the standards, the line and the unknowns, and each unknown's x with its standard uncertainty. Several measurements of one unknown on its line are averaged; name unknowns as `unknown A:`, `unknown B:`.

## TLC plates

A `tlc` code block draws a thin-layer chromatography plate and works out the Rf of each spot:

````markdown
```tlc
solvent: 3:1 hexanes/EtOAc
front: 5.0 cm
SM: 2.1
co: 2.1, 3.4
product: 3.4, 1.0 faint
stain: UV, then KMnO4
```
````

`front` is how far the solvent ran from the line the lanes were spotted on, and each lane how far its spots ran, in the same unit. Without a front, the numbers are taken as Rf. Spots with the same Rf in different lanes are drawn in the same color, as a co-spot shows them. Add `faint` to a spot for a pale one, or `streak` for one that tails. The Chemistry button of the format bar has TLC Plate.

## Units

Units in math know what chemistry writes: `g`, `L`, `mL`, `mol`, `mmol`, `M` (mol/L), `atm`, `Torr`, `mmHg`, `bar`, `kJ/mol`, `kcal`, `cm^{-1}`, `Da` and `u`, with the prefixes k, m, u (micro), n and others. So Work Out Result and the [unit check](08-checking.md#units) work for chemistry problems too. `pH` is not taken for a unit.

## Export

A note that uses `\ce` or `\pu` gets `\usepackage[version=4]{mhchem}` when it is exported to LaTeX.
