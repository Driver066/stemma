# Stemma for physics students

[简体中文](../zh-CN/physics.md) · [Back to the README](../../README.md)

Start with two launches. Record the flights, explain the difference with a formula and check the result in code. Then use the same tools for measured data, units and mechanics.

- [Same range, different times](#same-range-different-times)
- [Units, checked](#units-checked)
- [Numbers worked out, units included](#numbers-worked-out-units-included)
- [Constants and the calculator](#constants-and-the-calculator)
- [Mechanics and Lagrangians](#mechanics-and-lagrangians)
- [Quantum mechanics and electrodynamics](#quantum-mechanics-and-electrodynamics)
- [Plots of motion and fields](#plots-of-motion-and-fields)
- [The formula library](#the-formula-library)
- [Labs and data](#labs-and-data)

See the [math guide](math.md) for equation numbering and symbolic work, or the [writing guide](writing.md) for preparing a report.

## Same range, different times

![A projectile experiment next to a report comparing 30° and 60° launches](../images/en/overview.png)

1. Choose **File > Open Sandbox**. In **C Chemistry and labs > 33 Motion, fields and waves**, open the Exercises and try the first problem.
2. Choose **Equal heights**. Set the speed to 8 m/s and the angle to 30°. For the catch shown above, put the basket at 5.65 m. Click **Fire**, wait for the landing and click **Record**.
3. Choose **Complement**, then fire and record again. Keep both trials in the same block. Use **Restore setup** on either row to revisit that shot.

| Angle | Range | Flight time |
| --- | ---: | ---: |
| 30° | 5.650 m | 0.815 s |
| 60° | 5.650 m | 1.412 s |

These are simulated readings for level ground, no air resistance and g = 9.81 m/s². The range depends on sin(2θ), which is the same at 30° and 60°. The time depends on sin(θ). The ball launched at 60° starts with more upward speed. [Check both results in Python](programming.md#run-code-next-to-your-notes).

**Insert Markdown table** makes a snapshot below the experiment. Edits to the table leave the original records intact. Each lab block can hold up to 100 records in the note. PDF and LaTeX exports include the recorded readings.

For another experiment, choose **Markdown > Virtual Lab**. Folders **31–33** under **C Chemistry and labs** in the sandbox cover 14 physics setups, from pendulums, collisions and RC circuits to induction, standing waves and the photoelectric effect. The [lab manual](../../manual/en/26-labs.md) gives the assumptions for each model.

## Units, checked

![A unit mismatch in an energy equation marked: things with different units are added, J and N](../images/en/units.png)

- Give the basic symbols units once, in the problem's givens: `[m] = \mathrm{kg}`, `[v] = [u] = \mathrm{m/s}`, `[F] = MLT^{-2}` in dimension letters, `[\theta] = 1`, or a value with its unit, `g = 9.8\,\mathrm{m/s^2}`.
- Symbols defined from them get their units on their own: after `p = mv`, $p$ is in kg·m/s.
- Marked are the two sides of an equation in different units, quantities in different units added together, a quantity with units inside sin, ln or an exponent, and a letter whose units change (most likely one letter used for two quantities).
- For [steps it recognizes](math.md#checking-a-derivation), Stemma can also try sample values. A missing factor of two changes the answer even when the units still agree.
- An unmarked equation may have too little information to check. Define the units of ambiguous symbols before relying on the result.

## Numbers worked out, units included

Write `$m = 2\,\mathrm{kg}$`, `$g = 9.8\,\mathrm{m/s^2}$` and `$h = 3\,\mathrm{m}$` anywhere earlier in the problem, then `$U = m g h =$`, and press **Work Out Result** (⇧⌘E, or Ctrl+Shift+E): the energy goes in after the equals sign, in joules.

- **Solve for a variable.** Given `M = 3\,\mathrm{kg}`, finish `8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v =` to get the speed `2.309\,\mathrm{m/s}`. The next line can use that value.
- **Functions with units:** after `V(x) = V_0\left[\left(\frac{x}{a}\right)^2 - 1\right]^2`, `V(x_0) =` is worked out in joules.
- Values can be given as definitions `k := 2a`, approximately `g \approx 9.8`, or as a chain `m = 2\,\mathrm{kg} = 2000\,\mathrm{g}`. Named units such as J and N keep their names.
- With the cursor at the end of a whole equation, it checks that the two sides agree, units and all.
- **Significant figures** can be turned on for a lab note, and **uncertainties** written with `\pm` are carried through (first order, in quadrature): see [Labs and data](#labs-and-data).
- The **Variables and Assumptions** panel lists what each symbol stands for at the cursor, with the value worked out and its unit.

## Constants and the calculator

![The Constants page of the sidebar beside a note in which Planck's constant and the speed of light were inserted and the energy of a photon worked out from them](../images/en/constants.png)

- **Constants** includes CODATA 2022 values, astronomical constants and standard reference values. Search by name, symbol (`hbar`, `k_B`) or alias (“light speed”). Check the units and uncertainty, then insert the value with three to six significant figures or full precision. Work Out Result uses it in later calculations.
- Open a constant to see it in other units: $k_B$ in eV/K, $m_e c^2$ in MeV.

![The calculator in the scratchpad works out the speed of a falling stone and the gravity at the Earth's surface from physical constants, and a result goes into the note](../images/en/calculator.gif)

- The **calculator** in the scratchpad knows the same constants by name (`G M_earth / R_earth^2`, `h c / 500e-9`), degrees and radians, and gives fractions and multiples of π exactly. The preview and history show typeset math. Click TeX to copy the whole equation as LaTeX, or insert it directly into a note. Rounded results use ≈.

## Mechanics and Lagrangians

![A pendulum's Lagrangian with its momentum, Hamiltonian, Hamilton's equations and equation of motion written below it, and the phase portrait of the pendulum](../images/en/lagrangian.png)

- **Dots are derivatives by time.** After `s = 3t^2`, `\dot s =` gives $6t$ and `\ddot s =` gives $6$. In math without $t$, as `x = r\cos\theta`, the letters coordinates are written with ($x, y, z, r, \rho, \theta, \phi, s, q$) change with time and the rest are constants, so `\dot x =` gives $\dot r\cos\theta - r\dot\theta\sin\theta$.
- With $x = r\cos\theta$, $y = r\sin\theta$ and $z = \alpha r$ written before, `v^2 = \dot x^2 + \dot y^2 + \dot z^2 =` gives the speed in cylindrical coordinates in one key.
- **Equations of Motion from L** turns a Lagrangian written with dots into Lagrange's equations, solved for the accelerations: $\ddot\theta = -\frac{g \sin\theta}{l}$.
- **Hamiltonian from L** writes the momenta $p_q$, the Hamiltonian $H$ and Hamilton's equations; a cyclic coordinate gets $\dot p = 0$.
- Lagrangian working is checked step by step: `\frac{\partial L}{\partial \dot\theta}` and `\frac{d}{dt}` are worked out first, with $\theta$ and $\dot\theta$ as separate variables under the partial derivative. Unit vectors $\hat r$, $\hat\theta$, $\hat\phi$ are taken at right angles.
- `\hbar`, `\sin^{-1}` and units written as words (`6.00\ \text{cm}`) are read too.

## Quantum mechanics and electrodynamics

- **Matrices** are worked out as written, conjugate transposes `A^\dagger` included; eigenvalues and eigenvectors, diagonalization and the matrix exponential $e^{tA}$ are one menu item away. A matrix named once, as `\sigma_x = \begin{pmatrix}…\end{pmatrix}`, can be used by name.
- **Complex numbers**: `(1+2i)(3-i) =` gives $5 + 5i$, and steps with $i$ are checked at complex points.
- **Series and limits** for approximations: Taylor series about any point, to the third term that is not zero, with $O(\dots)$.
- Formula packs for **quantum mechanics** (31 entries) and **electrodynamics** (46 entries, after Griffiths and Zangwill), with SI and Gaussian forms side by side.

## Plots of motion and fields

![A point dragged along a sine curve: the dashed tangent and the shaded area under the curve follow it](../images/en/plotting.gif)

A `` ```plot `` block draws what you write in it, as math:

- **Trajectories with sliders:** `y = x\tan\theta - \frac{g x^2}{2 v_0^2 \cos^2\theta}` with `v_0 = 20` and `\theta = 0.8` gets a slider for each, and the value you settle on is written back.
- **Against time:** `x(t) = A e^{-\gamma t}\cos(\omega t)` draws x against t.
- **Vector fields:** `\vec F = (-y, x)`.
- **Phase portraits:** `\ddot\theta = -\frac{g}{l}\sin\theta`, or `\dot x = v` with `\dot v = -x - \gamma v`, with paths from the points you give and driven systems over a time range.
- Polar and parametric curves, regions, areas under a curve with their value, and the exact points where curves meet.
- Plots go into PDFs, into LaTeX as TikZ, and to **Mathematica** as Wolfram Language.

## The formula library

![The projectile range formula found in the formula sidebar, filled in with v₀ = 20 and θ = 0.785, worked out to R = 40.77 m and written into the note](../images/en/formulas.gif)

- About 230 entries for physics: university physics (mechanics, heat, waves, electricity and magnetism), intermediate and theoretical mechanics, electrodynamics, quantum mechanics, mathematical methods and lab data analysis. Each has the meaning and unit of every symbol and its other forms.
- Fill in all symbols but one, with units if you like, and Stemma works out the last, pointing out units that do not fit, and writes the working into your note.
- Search by name or by the formula itself, in English, in Chinese or by pinyin initials. Your own `> [!formula]` callouts join the library.

## Labs and data

Select a column of repeated measurements in a Markdown table and click **Analyze**. For readings across a row, use **Analyze row**. A column headed `Period (s)` can include `2520 ms` and `2.49 s`. Stemma converts both to seconds before computing the mean. Incompatible units prevent a numerical summary.

With independent repeats, compare the sample standard deviation with the standard uncertainty of the mean, $s/\sqrt{n}$. Use readings taken under the same conditions. The two angles above answer different questions and should be compared separately.

- **Significant figures**, turned on for one note (Markdown > Math > Significant Figures in This Note): results are rounded as lab courses count them, logarithms included.
- **Uncertainty:** values written as `2.50 \pm 0.02\,\mathrm{g}` carry their uncertainty into every result, written as `(100.0 \pm 0.8)\,\mathrm{g/L}`.
- A `` ```calibration `` block fits points to a line and reads unknowns off it, with their uncertainties and a plot.
- **Python next to the note:** run a script or a code block with Cmd/Ctrl+Enter, or work in a Jupyter notebook with NumPy and Matplotlib; Chinese labels in Matplotlib plots work without setup. See [Stemma for programming](programming.md).
- Open a lab manual in a PDF tab, annotate it beside the note and [export your report](writing.md#handing-in-your-work) as PDF, Word or LaTeX.

More: the manual's chapters on [formulas and Work Out Result](../../manual/en/07-formulas.md), [checking](../../manual/en/08-checking.md), [symbolic math](../../manual/en/09-symbolic.md) and [plotting](../../manual/en/10-plotting.md).
