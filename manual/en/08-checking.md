# Checking working

Stemma checks your working as you write it: steps whose two sides are not equal, and math whose units do not fit, are marked. It marks only what it understands and skips the rest, so an unmarked step is not proven right.

## Step by step

In a symbolic chain `a = b = c = d`, the first `=` states something and each `=` after it is a step. Stemma puts random values in for the symbols, positive and negative, and sees whether the two sides of each step agree. What was written earlier as `x = …` is put in, so later working can use earlier results. By default that is what the same section wrote (the same heading, the headings above it, and what comes before the first heading); Values to use under Settings > Math can make it the whole note.

For arithmetic with numbers alone, Stemma also checks the first `=`. It compares fractions, finite decimals and integer powers exactly, so it flags `7 + 5 = 13` and `0.1 + 0.2 = 0.4`. Use `\approx` for rounded answers such as `1/3 \approx 0.33`. It also checks conversions such as `1\mathrm{m} = 100\mathrm{cm}`. Calculations with units and notes with `sigfigs: true` still allow for rounding.

- Display math gets a bar on the left. Inline math gets a light tint and a wavy underline. Red means a mistake and orange means the step needs an extra condition.
- In Live Preview, hover over the marked formula to see why, including the values that made the two sides differ. If several steps in one formula are marked, the card lists them in order. Scroll inside the card to see any steps that don't fit.
- Click **Ignore** on the card to skip the formula. Stemma adds `%%nocheck%%`. The same card is available over the underlined source.
- For real $x$, the last step of $y = \sqrt{x^2} = x$ gets an orange mark. It holds for $x \ge 0$. Click Assume positive to add the stronger condition $x > 0$ to the problem’s givens.
- With SymPy installed, a step is checked exactly with SymPy before it is marked as unequal, and what SymPy proves equal is not marked.
- A value solved for after `\implies`, as $8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v = 2.309\,\mathrm{m/s}$, is put back into the equation before it to see whether it holds; with $v = \pm 4$, both signs must. A case supposed that leads to a contradiction, as $m = 2 \implies m = 3$, is not checked.
- A step whose sides both start with `\pm`, as $\pm \frac{\sqrt{6}}{2} \approx \pm 1.225$, is compared without it.
- After `f(x) = 2x + 3`, Stemma checks `f(5) = 11` and reports that the result should be `13`. It can do this when substituting the number leaves only arithmetic. It also checks functions at values with units. Given $V(x) = V_0 \left[ (x/a)^2 - 1 \right]^2$, $V_0$, $a$ and $x_0 = 2.00\,\mathrm{m}$, $V(x_0) = 1.00\,\mathrm{J}$ is marked. When the function has letters nothing gives values to, as $y(x) = \alpha \sin x + \beta \cos x$, $y(0) = y(1) = 0$ is a condition on $\alpha$ and $\beta$, and is not checked.
- So are its derivatives written with primes: given $V(r) = cr^4$, $c$ and $r_c$, $V''(r_c)$ is the derivative of the definition at $r_c$ ($12 c r_c^2$). Primes on a function nothing defines, as $y''$, are still not checked, and the hint names what they are on.

## Resume checking

When you move the cursor away, Live Preview shows **Ignored** to the left of display math or a small gray icon after inline math. Hover over the mark to see what it means. Click it and choose **Resume checking** to check the formula again.

In the source, `%%nocheck%%` appears on the line before display math or just after inline math. Resuming removes that marker and leaves the formula as written.

## Derivatives

Derivatives in a step are worked out before it is checked, so Lagrangian and Hamiltonian working can be checked too:

- `\frac{d}{dx}`, `\frac{d^2 y}{dt^2}` and partial derivatives `\frac{\partial L}{\partial \theta}`, taken of what the section wrote earlier, as `L = …`.
- Dots are time derivatives: `\dot x`, `\ddot x`. Under `\frac{\partial}{\partial \dot\theta}`, $\theta$ and $\dot\theta$ count as separate variables; under `\frac{d}{dt}`, the derivative of $\theta$ is $\dot\theta$.
- Coordinate unit vectors such as $\hat r$, $\hat\theta$, $\hat\phi$ are taken at right angles to each other.
- A derivative is skipped when the note does not say enough to work it out, such as a function nothing defines or a unit vector that turns.

Also read: `\hbar`, `\sin^{-1}` as arcsin, and units written as words, as `6.00\ \text{cm}`.

## Complex numbers

Working with complex numbers is checked by putting complex numbers in:

- A step is complex when it has the imaginary unit $i$, a conjugate $\bar z$ or $\overline{z}$, $\operatorname{Log}$, $\operatorname{Arg}$ or $\arg$, or $z$, $w$ or $\zeta$ after a Given that says $z \in \mathbb{C}$. Then $z$, $w$ and $\zeta$ are complex and other letters real.
- $i$ under a sum, in a subscript or in $i = 1$ is an index: such a step is skipped.
- $\operatorname{Log}$, $\operatorname{Arg}$ and $\sqrt{\ }$ are principal values, with the argument in $(-\pi, \pi]$, and are held to it: $\operatorname{Log}(zw) = \operatorname{Log} z + \operatorname{Log} w$ is marked.
- $\log$, $\arg$ and powers such as $z^{1/2}$ have many values. When the two sides differ only by a choice of branch, by $2\pi i k$ or a root of unity, the step gets a gray hint. Inline math gets a dotted gray underline with no tint.
- A Given can choose a branch: `0 < \arg z \le 2\pi`, or `\arg z \in (0, 2\pi]`. Then $\log$, $\arg$ and powers are worked out on it and held to it.


## Permutations and modular arithmetic

- Permutations in cycle notation, as $(1\,2\,3)(1\,2) = (1\,3)$, are checked as permutations, composed right to left; $\operatorname{sgn}$, $\operatorname{ord}$ and powers such as $(1\,2\,3)^{-1}$ are worked out too. A wrong step says what each side is.
- Math that works modulo n, with `\pmod`, `\bmod`, $\mathbb{Z}/n$, $\mathbb{Z}_n$ or $\mathbb{F}_p$ anywhere in it, is skipped, since $3 + 5 = 1$ there is right.

A step that numbers cannot be put into is skipped: one with derivatives Stemma cannot work out, sums, limits, a function it does not know, or two sides in different symbols that nothing earlier relates. Rest the mouse on such math to see why it was skipped.

## Givens and definitions

- Math in a `> [!given]` callout is what the problem gives, and is not checked.
- Math in an `[!exercise]` prompt is for display. Put conditions used in checks and calculations in a Given callout. See [Writing your own](23-exercises.md#writing-your-own).
- Exercises share the conditions before the first prompt in a section. If you add $x > 0$ in the first answer, the next exercise still tests negative values, even with Whole file selected.
- `:=` marks a definition, shown as ≔, and is not checked. An `x = …` that looks like a definition gets a faint hint; Make definition turns it into `:=`.
- After a range such as $x > 0$ or $0 < \theta < \pi/2$, only values in the range are tried.
- A number given as approximate, as $g \approx 9.8$, is used too; steps that use it only need to hold as closely as it is written.
- Which values and conditions are in play at the cursor: see the [Variables and assumptions](07-formulas.md#variables-and-assumptions) page of the right sidebar.

## Units

Give symbols units and Stemma checks the units too:

| Written | Means |
| --- | --- |
| `$[m] = \mathrm{kg}$` | m is in kg |
| `$[v] = [u] = \mathrm{m/s}$` | Several symbols at once |
| `$[F] = MLT^{-2}$` | In dimension letters |
| `$g = 9.8\,\mathrm{m/s^2}$` | A value with its unit |

Symbols defined from these get their units on their own: after `$p = mv$`, p is in kg·m/s.

Marked are:

- two sides of an equation in different units;
- quantities in different units added together;
- a quantity with units inside sin, ln or an exponent;
- a symbol whose units change (most likely one letter used for two quantities).

## The problems panel

A file icon means no file is open. A check mark means no problems were found. Click **ⓘ** beside Problems for the scope of the checks and how to jump to a result. If checks are off, the panel links to Settings.

The Problems tab of the right sidebar (a circle with an exclamation mark; Ctrl+Cmd+9, on Windows and Linux Ctrl+Shift+9) lists together what the checks find:

- the steps and units marked by the step check and the unit check;
- chemical equations that do not balance;
- English spelling and grammar (see the next section), in notebooks too, with the cell each is in;
- what the language servers of Python and C++ find, in code files and in a note's code blocks;
- the errors and warnings of the last LaTeX build.

To use it:

- Choose This file at the top for the file in front, or Open files for every open tab, grouped by file with the file in front first. Files that are not open are not checked and not listed.
- Each entry says what is wrong, which check found it, and its line and column. Click one to go there with it selected.
- Red is an error, orange a warning. Tick Notes to list the gray hints as well, such as "looks like a definition", and why a step was not checked.
- The number at the corner of the tab's icon counts the errors and warnings in the file in front; the status bar shows them too, and a click there opens the panel.
- When a note still has errors or warnings, Export to PDF says so at the top of its dialog, with how many and which checks found them. Show Problems closes the dialog and opens the panel; the note can also be exported as it is.

## English spelling and grammar

Stemma checks the spelling and grammar of English on your computer with Harper, without going online. A word that looks misspelled gets a red wavy line, a grammar mistake a blue one, and a suggestion that is only about style a blue dotted line; all of them are listed in the problems panel, from Spelling or Grammar.

What is checked:

- The paragraphs, headings and table cells of notes, and the text cells of notebooks: spelling and grammar.
- Stemma checks spelling alone in Python and C/C++ comments and Python docstrings. This applies to source files, notebook code cells and code blocks labeled with one of these languages in notes and notebook text cells.
- In `# Calculate the avergae using np.mean(x)`, only `avergae` is marked. Names used in the code (such as the words in `averge_of`) are accepted within the same file, cell or code block.

What is not:

- Chinese is never checked, and never taken for misspelled English. In mixed paragraphs, short English phrases get spelling checks. Complete English sentences starting with a capital and ending in punctuation also get grammar checks. Paired quotations, block quotes and entries under headings such as References and Works Cited are skipped.
- Ordinary strings, commented-out code such as `#np.mean(x)`, inline code and blocks with an unknown or missing language. Stemma also skips math, link addresses, wiki links, tags, front matter, HTML, words that look like code (`n_samples`, `fooBar`, `np.array`), acronyms in capitals (ODE), words with digits, web and e-mail addresses and file paths.
- A capitalized word Harper does not know in the middle of a sentence is taken for a name, as Sylow or Noether, and so is one among Chinese, unless Harper knows it with accents: Schrodinger is corrected to Schrödinger.
- About 1,700 words of math, physics, chemistry and programming come with the app: terms (adjoint, indicial, monic, enthalpy, enolate, nullptr, kwargs), the names theorems carry (Lipschitz, Sturm, Liouville, Frobenius), even at the start of a sentence, and short forms of notes (Thm, iff, WLOG, RREF). None of Harper's rules marks them, nor a word of My dictionary: "adjoint" is not split into "ad joint", "equalities" is not taken for a mass noun, and "det" is not taken for a slip. A slip in one of them, as "adjiont", is still marked.

Fixing:

- Hover over an underline. A red Spelling icon or blue Grammar icon identifies the check. The explanation follows the interface language both here and in the Problems panel. The original word and suggestions stay in English.
- A single suggestion shows the original and the proposed change. For several suggestions, compare them in context and click the row you want. The first three appear at once. Click **More suggestions** to see the fourth in place of the button. Scroll inside the card for any further suggestions.
- With the editor focused, use ↑ and ↓ to select a row, Enter to apply it or Esc to close the card. Spelling cards also offer **Add to dictionary** and grammar cards offer **Turn off this kind**.
- Right-click a marked word: its suggestions come first in the menu (up to six), then Add "…" to Dictionary or Turn Off Suggestions Like This.

## Turning it off

Under Settings > Math, Checking has a switch for steps and one for units, and Values to use, which the checks share with working out math and symbolic math.

English spelling and grammar has its own page, Settings > Spelling and grammar: Check spelling, Check grammar and Check comments in code each turn off by themselves; Spelling chooses American, British or another English (American by default, as color rather than colour); My dictionary holds your words, one per line, and can be edited there; and the kinds of grammar suggestion turned off with Turn off this kind are listed under Suggestions turned off, each with Turn back on. Read aloud, lower on the same page, sets the speed and the English voice; see [Reading aloud to proofread](02-editing.md#reading-aloud-to-proofread).
