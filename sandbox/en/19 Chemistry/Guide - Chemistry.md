Chemical formulas and equations go in `\ce{…}` in math, as mhchem writes them. In `\ce{}`, digits become subscripts by themselves, `->` is a reaction arrow, and the math snippets stay out of the way. The Chemistry chapter of the manual has it all.

## Try it

1. Open [[Chemistry sample]]. The unbalanced equations in the first section have a yellow wavy underline. Point at the second equation to see which atom counts differ. Click **Molar masses** to see the values for all three substances, then check the green coefficients in the preview and click **Balance**.
2. Rest the mouse on any formula, such as $\ce{CuSO4*5H2O}$, to see its molar mass and each element's share. Over the rest of an equation, it shows the molar mass of every species.
3. Type `cee` in an empty formula to get `\ce{}`, then type `Fe^3+ + e- -> Fe^2+`. In the text, `cee` gives `$\ce{}$` at once.
4. Click the Chemistry button of the format bar on the right (the one showing H₂O) and try arrows, charges, states and precipitates.
5. Place the cursor in the note and click the flask in the right sidebar for Chemistry. Pick Fe or search for `iron`, `26` or `铁`. Click Molar mass to insert the value with its units.
6. Click Open the Full Table, select Fe, click Pin to Compare and type `Cu`. Compare the electrons in each shell. You can also click any other element in the table to compare it with iron. End the comparison, switch to Electronegativity and follow period 2 from lithium to fluorine.
7. Press `Ctrl+Shift+6` (`Ctrl+Cmd+6` on Mac) and search for `CuSO4*5H2O`. Click the highlighted O to see what fraction of the mass comes from the nine oxygen atoms. Click Molar mass to insert the result for the whole hydrate.

## Structures

1. Open [[Structures]]. Aspirin, caffeine (a ChemDraw file) and a reaction are drawn in the note, and each line of the SMILES block has a picture.
2. Rest the mouse on aspirin and click Edit. The structure editor opens beside the note. Add an atom or a bond: the file is saved as you draw, and the picture in the note follows.
3. Click 3D, on a picture or in the editor's toolbar (the cube), to turn the molecule in three dimensions. Esc closes it.
4. Click [[Caffeine.cdxml]]: ChemDraw files open in the editor too, and are saved as ChemDraw files.
5. In a note, click the Chemistry button of the format bar, then Draw a Structure…: a new structure file is made, embedded where the cursor is and opened in the editor.
6. If you have ChemDraw, copy a drawing there and paste it into a note: it is saved as a .cdx file where pasted pictures go, and drawn.
7. Rest the mouse on the SN2 picture and click Edit. The strip at the bottom right of the editor has the electrons: turn Lone pairs off and on, add a δ+ with its tool, and drag a curved arrow from a lone pair of the oxygen to the carbon. Move the bromine: the arrows and the pairs go with it. Back in the note, the picture shows them too.
8. Open [[Aspirin.mol]] and turn Lone pairs on: a molfile cannot keep them, and the strip offers to save a copy as .ket.
9. Open [[Hotkey practice.ket]] for ChemDraw's hotkeys. Rest the pointer on the carbon at the right end and press `1`, `1`, `2`, `o`: the chain grows, then gets a C=O, then an OH, each key going on from the atom just drawn. Rest it on a bond and press `2` for a double bond or `a` to fuse a benzene, or on an atom and press `y` for a Boc. ⌘Z takes back each key. The Chemistry chapter of the manual has the whole table.
10. In the same file, pick the p tool on the strip and click the carbon and the oxygen of the C=O you drew: each gets an upright p orbital, the two halves of its π bond. Drag the end of a lobe to turn it. The s and sp³ tools draw the others, and ChemDraw shows them too in a `.cdxml` file.
11. Switch the theme to dark under Settings > Appearance and open [[SN2.ket]]: the editor turns dark too, and elements such as oxygen and chlorine keep readable colours. Click the half-filled circle next to the cube in the top toolbar to switch just this editor back to light, and again to go dark.

## Calculations

1. Open [[Calculations]]. It has `sigfigs: true` in its front matter, so Sig figs shows in the status bar and Work Out Result keeps significant figures there.
2. Put the cursor after each `=` of its first section and press Cmd/Ctrl+Shift+E: $n$ comes out as 0.494 mol, the pH with two decimal places, and $w/v$ with its uncertainty, in grams per liter.
3. Click Sig figs in the status bar to turn it off, and evaluate again to see all the digits. Markdown > Math > Significant Figures in This Note turns it back on.
4. The `ice` blocks are solved for equilibrium: the I, C and E rows, x, and the pH. Click one to change the starting amount or the constant, and watch the table follow.
5. The `reagents` block works out how much of each reagent to use, and the yield. Change the mass of benzoic acid and the rest follows.
6. The `calibration` block fits a line to the standards and reads the unknowns off it, with their uncertainties.
7. The `tlc` block draws the plate of a column's fractions and gives each spot's Rf; spots of the same compound share a color. Change a distance and the plate follows.
8. In the format bar's Chemistry button, ICE Table, Reagent Table, Calibration Curve and TLC Plate insert empty blocks to fill in. The formula library has packs for general, analytical and physical chemistry.
9. The template Chemistry lab template, in 13 Organizing notes/Templates, turns significant figures on for the notes made from it.

## What is not checked

- Organic steps, with reagents over the arrow and a compound of two or more carbons, are usually not balanced, so they are not checked.
- Formulas with placeholders such as `R` or `n`, and chains like `A -> B -> C`: what it cannot read, it does not mark.
- To leave one equation alone, click Ignore on its mark. To turn the check off: Settings > Checking > Check chemical equations.
