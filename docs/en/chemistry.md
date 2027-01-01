# Stemma for chemistry students

[简体中文](../zh-CN/chemistry.md) · [Back to the README](../../README.md)

Balance the equation, draw the molecule and test a prediction in a virtual titration. Keep the reaction, simulated measurements and lab calculations in the same Markdown note.

- [Reactions and formulas](#reactions-and-formulas)
- [One drop apart](#one-drop-apart)
- [The periodic table and molar masses](#the-periodic-table-and-molar-masses)
- [Structures](#structures)
- [Lone pairs and mechanisms](#lone-pairs-and-mechanisms)
- [Homework and lab calculations](#homework-and-lab-calculations)
- [The formula library](#the-formula-library)

For units and uncertainties, see the [physics guide](physics.md#labs-and-data). For submission formats, see [Writing and the workspace](writing.md#handing-in-your-work).

## Reactions and formulas

![An unbalanced reaction for burning propane, marked with the count of each atom on each side and a Balance button, balanced with one click](../images/en/balance.gif)

- Write formulas, reactions and quantities as mhchem writes them: `\ce{2H2 + O2 -> 2H2O}`, `\ce{SO4^2-}`, `\ce{CuSO4*5H2O}`, `\ce{N2 + 3H2 <=> 2NH3}`, conditions over the arrow, states, gases and precipitates, and `\pu{-285.8 kJ/mol}`.
- Type `cee` for a `\ce{}` and `pu` for a `\pu{}`. Inside them the math snippets stay out of the way, so `H2` stays `H2`. The format bar's Chemistry group has the arrows, charges, states, precipitates and gases.
- **Balance check:** an equation whose atoms or charge do not add up is underlined, with the count of each side ("O is 2 on the left and 1 on the right") and a **Balance** button that sets the smallest whole numbers. Ionic redox equations balance too, with electrons written `e-`. Organic steps with reagents over the arrow are left alone.
- Notes with chemistry export to PDF as typeset, and to LaTeX with the mhchem package.

## One drop apart

How much does a single drop change the pH near equivalence? In **File > Open Sandbox**, open **Exercises** in **C Chemistry and labs > 31 Virtual lab** and find **One drop apart**.

1. Switch the flask from HCl to **CH₃COOH**. Use 25 mL of 0.1 M acetic acid, 0.1 M NaOH in the burette and phenolphthalein.
2. Turn on **Judge by color** to hide the graph and pH. Slow down to single drops near the first hint of pink. Click **Mark endpoint** to record your estimate and reveal the curve.
3. Compare your endpoint with the dashed line at **25.00 mL**. With the graph visible, record the values one drop before, at and one drop after equivalence. Each drop adds 0.05 mL. You can also step back a drop.

![The flask, titration curve and readings for three neighboring drops of NaOH](../images/en/titration.png)

| NaOH added | Simulated pH at 25 °C |
| ---: | ---: |
| 24.95 mL | 7.442 |
| 25.00 mL | 8.722 |
| 25.05 mL | 10.001 |

The indicator gives a visible **endpoint**. At **equivalence** the amounts of NaOH and acetic acid match mole for mole. Acetate makes the solution basic at that point. Repeat with HCl and compare the pH at the same volume. [Read the model assumptions](../../manual/en/26-labs.md#acidbase-titration).

## The periodic table and molar masses

![The full periodic table with iron pinned and the properties of iron and copper side by side](../images/en/chemistry.png)

- Point at a formula to see its **molar mass** and the share of the mass each element makes; point at the rest of an equation to see every species' molar mass. IUPAC's standard atomic weights.
- In the Chemistry sidebar, pick a common element or search by symbol, atomic number, English or Chinese name, or pinyin initials. The **full periodic table** keeps your selection. Highlight a category in the legend or color the table by electronegativity.
- Select iron, click **Pin to Compare** and pick copper to compare their electron shells, configurations, electronegativities and oxidation states. Insert the selected element's symbol, molar mass or configuration into your note.
- Enter `CuSO4*5H2O` in the sidebar to inspect its composition and insert the molar mass of copper(II) sulfate pentahydrate into your note.

## Structures

![A note on the synthesis of aspirin, with a reaction and structures drawn from SMILES and a molfile, and the structure editor open beside it](../images/en/structures.png)

- Structure files open in **Ketcher**, the structure editor, beside your notes: bonds, wedges and hashes, rings and chains, charges, radicals and isotopes, reaction and retrosynthesis arrows, and R/S labels from Calculate CIP.
- **ChemDraw's hotkeys** work: rest the pointer on an atom and press `o` for OH, `N` for NO₂, `b` for Br or `1 1 1` for a chain of three, as in ChemDraw.
- It opens and saves `.ket`, `.mol`, `.sdf`, `.rxn`, and **ChemDraw's `.cdxml` and `.cdx`**, each in its own format, so a ChemDraw file stays a ChemDraw file. Copy a drawing in ChemDraw and paste it into a note: it is saved as a `.cdx` file and embedded.
- Embed a file with `![[aspirin.mol]]` and drag a corner to resize it. For the molecule in the titration, put `CC(=O)O Acetic acid` in a `smiles` block. Use one structure per line or `>>` for a reaction. Both files and SMILES drawings appear in the exported PDF.
- Choose **3D** for a molecule and rotate the estimated geometry in ball-and-stick, stick or space-filling view. Reactions stay in 2D. If the calculation fails, the viewer labels the flat fallback diagram. Use it only to check connectivity.
- In the dark look the editor is dark too, with element colors kept readable; a button switches one editor back to light.
- The scratchpad has a **structure draft** for a molecule you only want to look at for a moment.

## Lone pairs and mechanisms

![An SN2 mechanism drawn in the structure editor, with lone pairs counted on hydroxide and bromine, partial charges and two curved arrows, and the same picture in the note beside it](../images/en/chemistry-electrons.png)

- Turn on **Lone pairs** and every atom shows the ones it has, counted from its valence electrons, charge, bonds and hydrogens. Add or take away pairs by hand, drag them where you like, and draw them as dots or bars.
- Add single electrons, circled charges ⊕ ⊖, partial charges δ+ δ−, and s, p and sp³ orbitals.
- **Curved arrows** for mechanisms go from a lone pair, a bond or an atom to an atom or a bond, full or fishhook. They stay on their atoms when the molecule moves, and bend where you drag them.
- Save electron annotations and curved arrows in `.ket` or `.cdxml`. Choose **.cdxml** to keep them editable in ChemDraw. If you start with a `.cdx` file, save a `.cdxml` copy before editing these annotations. They also appear in the note and its PDF.

## Homework and lab calculations

![A lab note with a reagent table filled in from equivalents, and an ICE table solved for the pH of acetic acid](../images/en/chemistry-calculations.png)

- **Significant figures**, turned on for one note: Work Out Result rounds as chemistry courses count, with logarithms and pH keeping decimal places for figures (`-\log(1.8 \times 10^{-5})` gives `4.74`). Results stay in grams and liters rather than kilograms and cubic meters.
- **Uncertainty:** values written as `2.50 \pm 0.02\,\mathrm{g}` carry their uncertainty into every result.
- Units of chemistry are understood: mol, M, atm, Torr, mmHg, bar, kJ/mol, kcal, cm⁻¹, Da, with prefixes, so the unit check works on stoichiometry and gas laws.
- An `ice` block solves for equilibrium, displays initial, change and equilibrium rows, and checks the 5% approximation. It can show pH and pOH and accepts K, Kc, Kp, Ka, Kb, Ksp and Kw.
- A `` ```reagents `` block is the **reagent table** of a lab notebook: give the formulas, one amount and the equivalents (or densities, concentrations and purities), and the molar masses, mmol, masses, volumes, theoretical yield and percent yield are worked out.
- A `` ```calibration `` block fits standards to a line by least squares, with the uncertainties of slope and intercept, R², a plot, and each unknown read off with its uncertainty.
- A `` ```tlc `` block draws a **TLC plate** with each spot's Rf, co-spots in matching colors, and faint or streaking spots.

## The formula library

- Four packs for chemistry: **General Chemistry 1** (stoichiometry, gases, thermochemistry, atoms and bonding), **General Chemistry 2** (solutions, kinetics, equilibrium, acids and bases, thermodynamics, electrochemistry, nuclear), **Analytical Chemistry** (statistics, calibration, titrations, activity, spectroscopy, chromatography) and **Physical Chemistry** (thermodynamics, kinetics, statistical mechanics, quantum chemistry).
- Fill in the values you know, with units, and Stemma works out the one you need and writes the working into the note.
- The Constants page has the physico-chemical constants ($R$ in L·atm/(mol·K) too, $N_A$, $F$, $k_B$).

See the [chemistry manual](../../manual/en/18-chemistry.md) for examples you can paste into a note.
