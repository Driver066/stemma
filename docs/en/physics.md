# Stemma for physics students

[简体中文](../zh-CN/physics.md) · [Back to the README](../../README.md)

If you study physics, this is what Stemma does for you: problem sets with the units checked as you write, numbers worked out with their units and significant figures, constants one search away, Lagrangians turned into equations of motion, and plots and Python next to the derivation.

- [Units, checked](#units-checked)
- [Numbers worked out, units included](#numbers-worked-out-units-included)
- [Constants and the calculator](#constants-and-the-calculator)
- [Mechanics: derivatives by time and Lagrangians](#mechanics-derivatives-by-time-and-lagrangians)
- [Quantum mechanics and electrodynamics](#quantum-mechanics-and-electrodynamics)
- [Plots of motion and fields](#plots-of-motion-and-fields)
- [The formula library](#the-formula-library)
- [Labs and data](#labs-and-data)

The math tools (snippets, step checks, symbolic math, numbered equations) are described in [Stemma for math students](math.md); everything else every note gets is in [Writing and the workspace](writing.md).

## Units, checked

![A unit mismatch in an energy equation marked: things with different units are added, J and N](../images/en/units.png)

- Give the basic symbols units once, in the problem's givens: `[m] = \mathrm{kg}`, `[v] = [u] = \mathrm{m/s}`, `[F] = MLT^{-2}` in dimension letters, `[\theta] = 1`, or a value with its unit, `g = 9.8\,\mathrm{m/s^2}`.
- Symbols defined from them get their units on their own: after `p = mv`, $p$ is in kg·m/s.
- Marked are the two sides of an equation in different units, quantities in different units added together, a quantity with units inside sin, ln or an exponent, and a letter whose units change (most likely one letter used for two quantities).
- Every `=` in a chain is also checked as a step, at random values, so a dropped factor is caught even where the units still agree.
- Rather miss than mislead: what Stemma cannot be sure of is left unmarked. Tried on a vault of over 500 real notes, it marked one line, and that line was wrong.

## Numbers worked out, units included

Write `$m = 2\,\mathrm{kg}$`, `$g = 9.8\,\mathrm{m/s^2}$` and `$h = 3\,\mathrm{m}$` anywhere earlier in the problem, then `$U = m g h =$`, and press **Work Out Result** (⇧⌘E, or Ctrl+Shift+E): the energy goes in after the equals sign, in joules.

- **Solving as you go:** after `8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v =`, the equation is solved for $v$ with the values the note gives, and only the value is written: `2.309\,\mathrm{m/s}`. The next line can use that $v$.
- **Functions with units:** after `V(x) = V_0\left[\left(\frac{x}{a}\right)^2 - 1\right]^2`, `V(x_0) =` is worked out in joules.
- Values can be given as definitions `k := 2a`, approximately `g \approx 9.8`, or as a chain `m = 2\,\mathrm{kg} = 2000\,\mathrm{g}`. Named units such as J and N keep their names.
- With the cursor at the end of a whole equation, it checks that the two sides agree, units and all.
- **Significant figures** can be turned on for a lab note, and **uncertainties** written with `\pm` are carried through (first order, in quadrature): see [Labs and data](#labs-and-data).
- The **Variables and Assumptions** panel lists what each symbol stands for at the cursor, with the value worked out and its unit.

## Constants and the calculator

![The Constants page of the sidebar beside a note in which Planck's constant and the speed of light were inserted and the energy of a photon worked out from them](../images/en/constants.png)

- The **Constants** page holds over fifty constants, the CODATA 2022 values with their units and uncertainties, in groups: universal, electromagnetic, atomic and nuclear, physico-chemical, standard and astronomical. Find one by name, by symbol (`hbar`, `k_B`) or by another word for it ("light speed"), and put it in with one click, with 3 to 6 significant figures or all of them. Work Out Result then takes it as a given value.
- Open a constant to see it in other units: $k_B$ in eV/K, $m_e c^2$ in MeV.

![The calculator in the scratchpad works out the speed of a falling stone and the gravity at the Earth's surface from physical constants, and a result goes into the note](../images/en/calculator.gif)

- The **calculator** in the scratchpad knows the same constants by name (`G M_earth / R_earth^2`, `h c / 500e-9`), degrees and radians, and gives fractions and multiples of π exactly. The preview and history show typeset math. Click TeX to copy the whole equation as LaTeX, or insert it directly into a note. Rounded results use ≈.

## Mechanics: derivatives by time and Lagrangians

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

- **Significant figures**, turned on for one note (Markdown > Math > Significant Figures in This Note): results are rounded as lab courses count them, logarithms included.
- **Uncertainty:** values written as `2.50 \pm 0.02\,\mathrm{g}` carry their uncertainty into every result, written as `(100.0 \pm 0.8)\,\mathrm{g/L}`.
- A `` ```calibration `` block fits points to a line and reads unknowns off it, with their uncertainties and a plot.
- **Python next to the note:** run a script or a code block with Cmd/Ctrl+Enter, or work in a Jupyter notebook with NumPy and Matplotlib; Chinese labels in Matplotlib plots work without setup. See [Stemma for programming](programming.md).
- Read lab manuals and papers as PDFs in a tab beside your notes, highlight and draw on them, and export your report to PDF or LaTeX.

More: the manual's chapters on [formulas and Work Out Result](../../manual/en/07-formulas.md), [checking](../../manual/en/08-checking.md), [symbolic math](../../manual/en/09-symbolic.md) and [plotting](../../manual/en/10-plotting.md).
