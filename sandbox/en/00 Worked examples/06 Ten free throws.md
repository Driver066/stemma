## Is making at least eight shots out of ten more likely than not?

Suppose each shot has a 70% chance of going in and the shots are independent. Let $X$ count the baskets in a set of ten.

$X \sim \operatorname{Bin}(10, 0.7)$

$E[X] = 7$

$P(X \ge 8) \approx 0.3828$

```plot
X \sim \operatorname{Bin}(10, 0.7)
P(X \ge 8)
```

**The chance is below half.** Over many sets of ten, the player averages seven baskets per set. Adding the chances of making eight, nine or ten gives about 38.28% of sets meeting the target.

---

## Build a probability note from scratch

Press Cmd/Ctrl+N, name the new note “Free throw practice”, and choose Live Preview on the tab bar.

### 1. Define a random variable and calculate two different numbers

```markdown
## Is making at least eight shots out of ten more likely than not?

Suppose each shot has a 70% chance of going in and the shots are independent. Let $X$ count the baskets in a set of ten.

$X \sim \operatorname{Bin}(10, 0.7)$

$E[X] =$

$P(X \ge 8) =$
```

Paste the box above. The symbol `\sim` introduces the distribution. After `Bin`, give the number of attempts and the chance of making each one, in that order. The symbol `\ge` includes the case of exactly eight.

Put the cursor between the equals sign after `E[X]` and the closing `$`. Press Cmd/Ctrl+Shift+E. Do the same on the probability line. The first result, `7`, is the average count. The second, `0.3828`, is the probability of meeting the target. Replace the second equals sign with `\approx` to show that the probability was rounded.

### 2. See which outcomes count

Leave a blank line below the equations and paste the plot block, including both lines of backticks.

````markdown
```plot
X \sim \operatorname{Bin}(10, 0.7)
P(X \ge 8)
```
````

Write the distribution again for the plot, this time without `$` signs. Move the cursor outside the block. You should see 8, 9 and 10 highlighted together. Compare the probability in the legend with the answer in your note.

### 3. Check the answer another way

Open Calculator in the right sidebar, type this line and press Enter.

```text
sf(Bin(10, 0.7), 7)
```

The `sf` function gives the chance of a count strictly above the cutoff. Counts are whole numbers, so more than seven means at least eight. Round the calculator result to four decimal places to get 0.3828 again. Write your conclusion under the plot.

```markdown
**The chance is below half.** Over many sets of ten, the player averages seven baskets per set. Adding the chances of making eight, nine or ten gives about 38.28% of sets meeting the target.
```

**Try a variation.** Raise the target to “more than eight”. Double-click the plot and replace `\ge` with `>`. Under the distribution in the note, enter `$P(X > 8) =$` on a new line and calculate again. Which outcome dropped out?

> [!tip]- Check the difference
> Only nine and ten count now, for a probability of about 0.1493. You lost the chance of making exactly eight. Calculate `$P(X = 8) =$` to check that the difference is about 0.2335.

[[Worked example index]] · [[Exercises - Probability and statistics]] · [[Exercises - Plotting]] · [[Exercises - Formula library and calculation]]
