# Callouts

Callouts are written as in Obsidian: the first line of a quote is `> [!kind] Title`, and what goes in it follows on `>` lines.

```
> [!tip] A tip
> What it says, with math $E = mc^2$, lists, code and tables.
```

## Using them

- Typing `> [!` on an empty line offers every kind.
- `[!tip]-` starts folded and `[!tip]+` starts open. Click the arrow in Live Preview or anywhere on the title line in Reading View. Finding text inside a folded callout opens it.
- Callouts can hold callouts.
- Enter in a code block in a callout starts the new line with `>`.
- A blank line and then `---` in a callout draws a rule.

## Kinds

Besides Obsidian's own note, abstract, info, todo, tip, success, question, warning, failure, danger, bug, example and quote, Stemma has kinds for science notes:

| Kind | For |
| --- | --- |
| `theorem`, `lemma`, `proposition`, `corollary` | Theorems and the like |
| `definition`, `proof`, `remark` | Definitions, proofs and remarks |
| `exercise`, `problem`, `solution` | Problems and their solutions |
| `formula` | Formulas of your own, see [the formula library](07-formulas.md#your-own-formulas) |
| `given` | What a problem gives, see [Checking working](08-checking.md#givens-and-definitions) |

A `proof` callout ends with ∎ at the right of its last line, as in a LaTeX proof, unless it already ends with one (`$\blacksquare$`, `$\square$`, `\qed` or ∎).

Theorems, lemmas, propositions, corollaries and definitions also go into [the formula library](07-formulas.md#theorems-and-definitions), under My notes.

Under Callouts in Settings > Editor you can add kinds of your own, with a color and an icon; the settings of Obsidian's Callout Manager plugin are read too when the vault has them.

## Export

Exported to PDF, callouts are colored boxes. Exported to LaTeX, the environment each kind becomes is set in the export profile under Settings > LaTeX.
