# Formula packs

The formula library in Stemma's sidebar is filled from the packs in this folder, one YAML file per subject, and from the `[!formula]` callouts in your own notes. Every entry here was written for Stemma; textbooks were used only to decide which formulas belong in a course.

| File | Subject |
| --- | --- |
| `calculus-1.yaml` | Calculus I: limits, derivatives, first integrals |
| `calculus-2.yaml` | Calculus II: integration techniques, series, parametric and polar curves |
| `calculus-3.yaml` | Calculus III: vectors, several variables, multiple integrals, vector calculus |
| `physics-1.yaml` | University Physics I: conservation laws, Newtonian mechanics, rotation, gravity, oscillations, special relativity, fluids |
| `physics-2.yaml` | University Physics II: heat, ideal gases, statistical mechanics, waves, interference, quantum physics, electricity, magnetism, circuits, optics |
| `intermediate-mechanics.yaml` | Intermediate mechanics: Lagrangian and Hamiltonian mechanics, central forces, rigid bodies, rotating frames, relativistic Doppler effect and force |
| `analysis-1.yaml` | Analysis I: completeness, limits, continuity, derivatives, the Riemann integral, series, uniform convergence |
| `analysis-2.yaml` | Analysis II: several-variable derivatives, inverse and implicit function theorems, multiple integrals, change of variables, differential forms, Green, Stokes and divergence theorems |
| `linear-algebra-ode.yaml` | Linear algebra and differential equations: vector spaces, duality, inner products, spectral theorem, Jordan form, linear systems, Green's functions, power series solutions |
| `complex-analysis.yaml` | Complex analysis: analytic functions, branches, contour integrals, Cauchy's theorem and formula, Laurent series, residues, the argument principle, conformal maps |
| `abstract-algebra.yaml` | Abstract algebra: groups, isomorphism theorems, group actions, Sylow theorems, rings and ideals, irreducibility, modules over a PID, field extensions, finite fields, Galois theory |
| `probability-statistics.yaml` | Probability and statistics, after STAT 4201 and 4202: probability rules, distributions and their MGFs, transformations, order statistics, t, χ² and F, limit theorems, estimation, confidence intervals, hypothesis tests, regression inference |
| `theoretical-mechanics.yaml` | Theoretical mechanics (5300): variational calculus, constraints, Noether's theorem, Poisson brackets, canonical transformations, Hamilton–Jacobi, small oscillations, rigid bodies |
| `electrodynamics.yaml` | Electrodynamics (5400H, 5401H): electrostatics, multipoles, magnetostatics, fields in matter, Maxwell's equations, potentials and gauges, dispersion, waveguides and transmission lines, radiation and scattering, relativistic electrodynamics, Gaussian units |
| `quantum-mechanics.yaml` | Quantum mechanics (5500H, 5501H): postulates, uncertainty, the oscillator and hydrogen, angular momentum and spin, identical particles, perturbation theory, scattering |
| `math-methods.yaml` | Mathematical methods of physics: Fourier analysis, special functions, curvilinear coordinates, Green's functions, index notation |
| `data-analysis.yaml` | Data analysis for the labs: reporting a measurement, propagating uncertainties, weighted means, straight-line fits, χ² |
| `general-chemistry-1.yaml` | General Chemistry I: the mole, solutions, gases, thermochemistry, atomic structure, bonding |
| `general-chemistry-2.yaml` | General Chemistry II: solutions, kinetics, equilibrium, acids and bases, solubility, thermodynamics, electrochemistry, nuclear chemistry |
| `analytical-chemistry.yaml` | Analytical chemistry: statistics, propagation of uncertainty, calibration, Beer's law, titration, activity, chromatography |
| `physical-chemistry.yaml` | Physical chemistry: thermodynamics, statistical thermodynamics, kinetics, quantum chemistry and spectroscopy |

## Writing a pack

```yaml
id: mechanics                          # the file is mechanics.yaml
name: { en: Mechanics, zh: 力学 }
formulas:
  - id: newton-second-law              # lower-case words joined by hyphens
    name: { en: Newton's second law, zh: 牛顿第二定律 }
    aliases: [F=ma, 牛二]               # more names to find it by, any language
    latex: \sum \vec{F} = m \vec{a}    # one way of writing it ...
    symbols:
      \vec{F}: force | 力 [N]
      m: mass | 质量 [kg]
      \vec{a}: acceleration | 加速度 [m/s^2]
    note:
      en: In an inertial frame.
      zh: 在惯性系中。

  - id: weight
    name: { en: Weight, zh: 重力 }
    forms:                             # ... or several, each with an optional label
      - latex: W = m g
      - latex: W = \frac{G M m}{R^{2}}
        label: { en: from gravitation, zh: 由万有引力 }
    symbols:
      W: weight | 重力 [N]
      m: mass | 质量 [kg]
      g: gravitational acceleration | 重力加速度 = 9.81 [m/s^2]
      G: gravitational constant | 引力常量 = 6.6743e-11 [N*m^2/kg^2]
      M: mass of the planet | 行星质量 [kg]
      R: radius of the planet | 行星半径 [m]
```

- **Text** in both languages is `{ en: ..., zh: ... }`; a plain string serves both.
- **Formulas** are LaTeX math without dollars, written with `\vec` for vectors. Stemma switches to `\mathbf` and `\boldsymbol` when the vector notation setting asks for bold.
- **Symbols** map the symbol, written as in the formula, to `meaning | 含义`, then `= value` for a constant, then the unit in brackets. Units use `*`, `/` and `^`, as `kg*m/s^2`, built from the SI base units and N, J, eV, W, Pa, Hz, C, V, F, Ohm, T, Wb, H and rad, and the units chemistry uses, such as g, L, atm, M and kJ; `[1]` marks a quantity without a unit. The calculator in the sidebar uses the units to show the unit of a result and to check that both sides of an equation agree. When a formula is inserted, each symbol becomes a stop that Tab visits and typing replaces, and every copy of a symbol changes together.
- **Theorems** and other statements in words take `kind` (`theorem`, `lemma`, `proposition`, `corollary` or `definition`) and a `statement` with math between dollars. A formula is optional for them:

  ```yaml
  - id: liouville
    name: { en: Liouville's theorem, zh: 刘维尔定理 }
    kind: theorem
    statement:
      en: 'A bounded entire function is constant.'
      zh: '有界的整函数是常数。'
  ```

  Clicking one in the library inserts it as a `> [!theorem]` callout; with the cursor inside math, its formula is inserted instead.
- **Quoting**: a formula that starts with `[`, `{`, `|` or `'` must be put in single quotes, as `'[T]_{\mathcal{B}} = P^{-1} A P'`. Inside single quotes, write `'` as `''`.

`npm test` checks every pack: that it reads, that each formula typesets with KaTeX in both vector notations, that each symbol appears in a formula, that units are written as above, and that both sides of every equation it can read have the same unit.

## Formulas in your notes

Mark a formula in any note of the open folder with a `formula` callout. Obsidian shows it like any other callout, and Stemma lists it in the library under "My notes":

```markdown
> [!formula] Newton's second law
> aliases: F=ma, 牛二
> $$\sum \vec{F} = m \vec{a}$$
> - $\vec{F}$: net force [N]
> - $m$: mass [kg]
> - $\vec{a}$: acceleration [m/s^2]
> In an inertial frame.
```

The title is the name. Each `$$...$$` is a way of writing it (when there is none, the math in the other lines is used). A list item that starts with math names a symbol, with an optional unit in brackets. Any other line is a note.

Theorems, lemmas, propositions, corollaries and definitions are listed the same way, from `[!theorem]`, `[!lemma]`, `[!proposition]`, `[!corollary]` and `[!definition]` callouts. The text of the callout is the statement, and its title is the name; with no title, or a bare one as "Theorem 2", the first line of the statement is.

```markdown
> [!theorem] Lagrange
> If $H$ is a subgroup of a finite group $G$, then $|H|$ divides $|G|$.
```
