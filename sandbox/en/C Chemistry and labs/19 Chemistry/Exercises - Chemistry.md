## Spot an unbalanced equation

Inside math, `\ce{…}` turns numbers into subscripts and `->` into an arrow. A yellow wavy line flags a mismatch in atom counts or total charge.

> [!exercise] Balance with a click %%re /C3H8 \+ 5 ?O2 -> 3 ?CO2 \+ 4 ?H2O/%%
> Hover over the wavy line below. Which elements have different counts on the two sides? Check the green coefficients in the preview, then click Balance.

Combustion: $\ce{C3H8 + O2 -> CO2 + H2O}$

> [!exercise] With a condition and a gas %%re /2 ?KClO3/%%
> Balance this one too.

Decomposition by heat: $\ce{KClO3 ->[\Delta] KCl + O2 ^}$

> [!exercise] Keep the charge %%re /Fe\^3\+ \+ e- -> Fe\^2\+/%%
> Both sides have one iron atom. Why is there still a warning? Add an electron on the left to balance the charge.
> > [!tip]- Hint
> > Add `+ e-` before the arrow. Stemma may skip checks for placeholders such as `R` or `n`, or for reactions with several steps.

$\ce{Fe^3+ -> Fe^2+}$

## Optional · Write a reaction and check molar masses

> [!exercise] An equation from a snippet %%re /\\ce\{2 ?H2 \+ O2 -> 2 ?H2O\}/%% %%optional%%
> On the empty line below, type `cee` for `$\ce{}$`, then type `2H2 + O2 -> 2H2O`.
> The H₂O button on the format bar also has arrows and symbols for gases and precipitates.

> [!exercise] Molar masses %%opened Chemistry sample.md%% %%optional%%
> Open [[Chemistry sample]] and point at $\ce{CuSO4*5H2O}$ to see its molar mass and the mass fraction of each element.
> Hover over a space in an equation to see the molar masses of all the substances.

## Optional · The periodic table

> [!exercise] Open the chemistry tab %%event panel:chemistry%% %%optional%%
> From the note, press `Ctrl+Shift+6` (`Ctrl+Cmd+6` on Mac) to start a search or click the flask in the right sidebar for Chemistry. Try searching for `iron`, `26` and `Fe`. Do all three find the same element?

> [!exercise] Insert the molar mass of iron %%re /55\.845/%% %%optional%%
> Put the cursor on the empty line below, search Chemistry for `Fe` and click Molar mass.

> [!exercise] Compare iron and copper %%event chem:compare%% %%optional%%
> Click Open the Full Table, select Fe, click Pin to Compare, then type `Cu`. Which element has just one electron in its outermost shell? Pick any other element in the table to compare it with iron.

> [!exercise] Explore electronegativity %%event chem:electronegativity%% %%optional%%
> End the comparison and switch to Electronegativity in the full table. How do the values change from lithium to fluorine? The dash for neon means no data.

> [!exercise] Insert the molar mass of copper sulfate pentahydrate %%re /249\.677/%% %%optional%%
> Put the cursor on the empty line below and search for `CuSO4*5H2O`. Click O in the composition to check the total oxygen count, then click Molar mass to insert the result for the whole hydrate.

## Optional · Structures

> [!exercise] Structures in a note %%opened Structures.md%% %%optional%%
> Open [[Structures]] and find the SN2 example drawn in ChemDraw. Count the lone pairs on oxygen and trace both arrows. Click Edit to check your answer against the drawing in the editor.
> > [!tip]- Follow a reaction mechanism
> > In [[SN2.ket]], toggle Lone pairs and click an atom with the δ+ tool. Draw a curved arrow from an oxygen lone pair to carbon. Move an atom. What happens to the arrow? The half-filled circle beside the cube switches the editor’s colors.

> [!exercise] Open a ChemDraw file %%opened Caffeine.cdxml%% %%optional%%
> Click [[Caffeine.cdxml]]: ChemDraw files open in the structure editor too, and are saved as ChemDraw files.
> Click the cube to rotate the molecule in 3D. Press Esc to return.
> > [!tip]- Compare file formats
> > Open [[Aspirin.mol]] and enable Lone pairs. A molfile cannot store the marks, so try saving a `.ket` copy. Pasting a structure from ChemDraw into a note saves it as a `.cdx` file.

> [!exercise] Change a structure in the editor %%opened Esterification.ket%% %%optional%%
> Open [[Esterification.ket]] and add an atom or a bond: it is saved as you draw. Then go back to [[Structures]] and follow “Compare two views” to inspect ethanol and the ring.

> [!exercise] Write SMILES %%re /^```smiles\n[^`]*c1ccccc1/m%% %%optional%%
> Write a smiles code block below with one line `c1ccccc1` (benzene): its picture is drawn under it.
> To draw in a note, choose Chemistry > Draw a Structure… on the format bar.
> > [!tip]- Try structure shortcuts and orbitals
> > In [[Hotkey practice.ket]], hover over the rightmost carbon and press `1`, `1`, `2`. With the p tool, click the carbon and oxygen of the C=O bond. Drag a lobe to turn it. Undo, then try `o` or `y` on an atom, or `a` on a bond to fuse a benzene ring. See Chemistry in F1 for the full list.

## Optional · Calculations

> [!exercise] Significant figures %%did toggle-sigfigs%% %%optional%%
> [[Calculations]] uses `sigfigs: true` in its properties. Press Cmd/Ctrl+Shift+E after an equals sign in the first section. Choose Markdown > Math > Significant Figures in This Note to turn it off and try the same calculation again. Compare decimal places, then turn it back on.
> > [!tip]- Check your results
> > With significant figures on, n is 0.494 mol and pH has two decimal places. The [[Chemistry lab template]] in A Note basics › 13 Organizing notes › Templates enables significant figures too.

> [!exercise] An ICE table %%re /^```ice/m%% %%optional%%
> Put the cursor on the empty line below and click the Chemistry button of the format bar > ICE Table for an empty ice code block.
> Change an initial amount in [[Calculations]] and watch x and pH in the ICE table.
> > [!tip]- From reagents to results
> > Change the mass of benzoic acid and watch the reagent table update. Read the unknown concentration and its uncertainty from the calibration curve. Change a distance on the TLC plate and check Rf.
